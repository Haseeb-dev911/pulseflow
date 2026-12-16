import mongoose, { type ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import { customStatusRepository } from "../custom-statuses/custom-status.repository.js";
import { folderRepository } from "../folders/folder.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { toListDto, type ListDto } from "./list.model.js";
import { listRepository } from "./list.repository.js";
import type { CreateListDto, UpdateListDto } from "./list.validation.js";

export class ListService {
  private async validateFolderInSpace(
    workspaceId: string,
    spaceId: string,
    folderId: string,
    session?: ClientSession
  ): Promise<void> {
    const folder = await folderRepository.findByIdInWorkspace(
      workspaceId,
      folderId,
      session
    );
    if (!folder || folder.spaceId.toString() !== spaceId) {
      throw AppError.badRequest(
        "Referenced folder does not exist in this workspace and space.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async validateStatusIdsInWorkspace(
    workspaceId: string,
    statusIds: readonly string[]
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(statusIds));
    if (uniqueIds.length === 0) return;

    const workspaceStatuses = await customStatusRepository.findAllInWorkspace(
      workspaceId
    );
    const validIds = new Set(workspaceStatuses.map((s) => s._id.toString()));
    for (const statusId of uniqueIds) {
      if (!validIds.has(statusId)) {
        throw AppError.badRequest(
          "One or more statusIds do not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }
  }

  private async cascadeDeleteListTasks(
    workspaceId: string,
    listId: string,
    session?: ClientSession
  ): Promise<void> {
    const taskModel = mongoose.models.Task;
    if (!taskModel) return;

    const opts = session ? { session } : undefined;
    const tasksQuery = taskModel.find({ workspaceId, listId }, { _id: 1 });
    if (session) tasksQuery.session(session);
    const tasks = (await tasksQuery.lean().exec()) as Array<{
      _id: mongoose.Types.ObjectId;
    }>;
    const taskIds = tasks.map((t) => t._id);

    if (taskIds.length > 0) {
      await Promise.all([
        mongoose.models.Subtask?.deleteMany(
          { workspaceId, taskId: { $in: taskIds } },
          opts
        ).exec(),
        mongoose.models.TaskDependency?.deleteMany(
          {
            workspaceId,
            $or: [
              { taskId: { $in: taskIds } },
              { dependsOnTaskId: { $in: taskIds } },
            ],
          },
          opts
        ).exec(),
        mongoose.models.Comment?.deleteMany(
          { workspaceId, taskId: { $in: taskIds } },
          opts
        ).exec(),
        mongoose.models.Attachment?.deleteMany(
          { workspaceId, taskId: { $in: taskIds } },
          opts
        ).exec(),
        mongoose.models.TimeEntry?.deleteMany(
          { workspaceId, taskId: { $in: taskIds } },
          opts
        ).exec(),
        taskModel.deleteMany({ workspaceId, _id: { $in: taskIds } }, opts).exec(),
      ]);
    }
  }

  async listLists(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    options: {
      spaceId?: string;
      folderId?: string | null;
      isArchived?: boolean;
    }
  ): Promise<ListDto[]> {
    let spaceIds: string[];

    if (options.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        options.spaceId,
        userId,
        canManageWorkspace
      );
      spaceIds = [options.spaceId];
    } else {
      spaceIds = await getVisibleSpaceIds(
        workspaceId,
        userId,
        canManageWorkspace
      );
    }

    const lists = await listRepository.findBySpaceIds(workspaceId, spaceIds, {
      folderId: options.folderId,
      isArchived: options.isArchived,
    });

    return lists.map((list) => toListDto(list));
  }

  async createList(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string,
    input: CreateListDto
  ): Promise<ListDto> {
    const space = await assertSpaceAccess(
      workspaceId,
      spaceId,
      actorId,
      canManageWorkspace
    );

    const resolvedFolderId = input.folderId ?? null;
    if (resolvedFolderId) {
      await this.validateFolderInSpace(workspaceId, spaceId, resolvedFolderId);
    }

    let resolvedStatusIds = input.statusIds
      ? Array.from(new Set(input.statusIds))
      : undefined;
    if (resolvedStatusIds) {
      await this.validateStatusIdsInWorkspace(workspaceId, resolvedStatusIds);
    } else if (space.statusIds.length > 0) {
      resolvedStatusIds = space.statusIds.map((id) => id.toString());
    } else {
      const statuses = await customStatusRepository.findAllInWorkspace(
        workspaceId
      );
      resolvedStatusIds = statuses.slice(0, 25).map((s) => s._id.toString());
    }

    const siblingCount = await listRepository.countSiblings(
      workspaceId,
      spaceId,
      resolvedFolderId
    );

    const created = await listRepository.create({
      workspaceId,
      spaceId,
      folderId: resolvedFolderId,
      name: input.name,
      description: input.description,
      color: input.color ?? space.color ?? "#6366F1",
      defaultView: input.defaultView ?? space.defaultView ?? "LIST",
      ...(input.enabledViews
        ? {
            enabledViews: Array.from(
              new Set([
                input.defaultView ?? space.defaultView ?? "LIST",
                ...input.enabledViews,
              ])
            ),
          }
        : {}),
      statusIds: resolvedStatusIds,
      order: input.order ?? siblingCount,
      createdById: actorId,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "LIST_CREATED",
      entityType: "LIST",
      entityId: created._id.toString(),
      summary: `Created list "${created.name}"`,
      metadata: {
        spaceId,
        ...(resolvedFolderId ? { folderId: resolvedFolderId } : {}),
      },
    });

    domainEventBus.publish({
      type: "list.created",
      eventId: `list.created:${created._id.toString()}`,
      workspaceId,
      actorId,
      occurredAt: new Date().toISOString(),
      payload: {
        listId: created._id.toString(),
        spaceId,
        folderId: resolvedFolderId,
        name: created.name,
      },
    });

    return toListDto(created);
  }

  async updateList(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    listId: string,
    input: UpdateListDto,
    scopedSpaceId?: string
  ): Promise<ListDto> {
    const existing = await listRepository.findByIdInWorkspace(
      workspaceId,
      listId
    );
    if (!existing) {
      throw AppError.notFound("List not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("List not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const nextSpaceId = input.spaceId ?? existing.spaceId.toString();
    if (input.spaceId && input.spaceId !== existing.spaceId.toString()) {
      await assertSpaceAccess(
        workspaceId,
        input.spaceId,
        actorId,
        canManageWorkspace
      );
    }

    let nextFolderId: string | null | undefined;
    if (input.folderId !== undefined) {
      nextFolderId = input.folderId;
      if (nextFolderId !== null) {
        await this.validateFolderInSpace(workspaceId, nextSpaceId, nextFolderId);
      }
    } else if (input.spaceId && input.spaceId !== existing.spaceId.toString()) {
      // Moving list across spaces without specifying a folder in target space places it at target space root
      nextFolderId = null;
    }

    if (input.statusIds !== undefined) {
      await this.validateStatusIdsInWorkspace(workspaceId, input.statusIds);
    }

    const updated = await withTransaction(async (session) => {
      const setFields: Record<string, unknown> = {};
      const unsetFields: Record<string, 1> = {};

      if (input.name !== undefined) setFields.name = input.name;
      if (input.defaultView !== undefined) setFields.defaultView = input.defaultView;
      if (input.enabledViews !== undefined) {
        const effectiveDefault = input.defaultView ?? existing.defaultView;
        setFields.enabledViews = Array.from(
          new Set([effectiveDefault, ...input.enabledViews])
        );
      }
      if (input.order !== undefined) setFields.order = input.order;
      if (input.statusIds !== undefined) {
        setFields.statusIds = Array.from(new Set(input.statusIds));
      }
      if (input.spaceId !== undefined) {
        setFields.spaceId = input.spaceId;
      }
      if (nextFolderId !== undefined) {
        setFields.folderId = nextFolderId;
      }

      if (input.description === null) {
        unsetFields.description = 1;
      } else if (input.description !== undefined) {
        setFields.description = input.description;
      }

      if (input.color === null) {
        unsetFields.color = 1;
      } else if (input.color !== undefined) {
        setFields.color = input.color;
      }

      const updatePayload: {
        $set?: Record<string, unknown>;
        $unset?: Record<string, 1>;
      } = {};
      if (Object.keys(setFields).length > 0) updatePayload.$set = setFields;
      if (Object.keys(unsetFields).length > 0) updatePayload.$unset = unsetFields;

      const doc = await listRepository.updateByIdInWorkspace(
        workspaceId,
        listId,
        updatePayload,
        session
      );
      if (!doc) {
        throw AppError.notFound("List not found.");
      }

      if (
        (input.spaceId !== undefined || nextFolderId !== undefined) &&
        mongoose.models.Task
      ) {
        const taskSet: Record<string, unknown> = {
          spaceId: nextSpaceId,
        };
        if (nextFolderId !== undefined) {
          taskSet.folderId = nextFolderId;
        }
        await mongoose.models.Task.updateMany(
          { workspaceId, listId },
          { $set: taskSet },
          session ? { session } : undefined
        ).exec();
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "LIST_UPDATED",
        entityType: "LIST",
        entityId: doc._id.toString(),
        summary: `Updated list "${doc.name}"`,
        session,
      });

      return doc;
    });

    await invalidateWorkspaceCache(workspaceId);
    return toListDto(updated);
  }

  async archiveList(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    listId: string,
    scopedSpaceId?: string
  ): Promise<ListDto> {
    const existing = await listRepository.findByIdInWorkspace(
      workspaceId,
      listId
    );
    if (!existing) {
      throw AppError.notFound("List not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("List not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const updated = await listRepository.updateByIdInWorkspace(
      workspaceId,
      listId,
      {
        $set: {
          isArchived: true,
          archivedAt: new Date(),
        },
      }
    );
    if (!updated) {
      throw AppError.notFound("List not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "LIST_ARCHIVED",
      entityType: "LIST",
      entityId: updated._id.toString(),
      summary: `Archived list "${updated.name}"`,
    });

    return toListDto(updated);
  }

  async restoreList(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    listId: string,
    scopedSpaceId?: string
  ): Promise<ListDto> {
    const existing = await listRepository.findByIdInWorkspace(
      workspaceId,
      listId
    );
    if (!existing) {
      throw AppError.notFound("List not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("List not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const updated = await listRepository.updateByIdInWorkspace(
      workspaceId,
      listId,
      {
        $set: { isArchived: false },
        $unset: { archivedAt: 1 },
      }
    );
    if (!updated) {
      throw AppError.notFound("List not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "LIST_RESTORED",
      entityType: "LIST",
      entityId: updated._id.toString(),
      summary: `Restored list "${updated.name}"`,
    });

    return toListDto(updated);
  }

  async deleteList(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    listId: string,
    scopedSpaceId?: string
  ): Promise<void> {
    const existing = await listRepository.findByIdInWorkspace(
      workspaceId,
      listId
    );
    if (!existing) {
      throw AppError.notFound("List not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("List not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    await withTransaction(async (session) => {
      const deleted = await listRepository.deleteByIdInWorkspace(
        workspaceId,
        listId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("List not found.");
      }

      await this.cascadeDeleteListTasks(workspaceId, listId, session);

      await recordActivity({
        workspaceId,
        actorId,
        action: "LIST_DELETED",
        entityType: "LIST",
        entityId: deleted._id.toString(),
        summary: `Deleted list "${deleted.name}"`,
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }
}

export const listService = new ListService();
