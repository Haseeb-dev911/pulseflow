import mongoose, { type ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { toFolderDto, type FolderDto } from "./folder.model.js";
import { folderRepository } from "./folder.repository.js";
import type { CreateFolderDto, UpdateFolderDto } from "./folder.validation.js";

export class FolderService {
  private async cascadeDeleteFolderListsAndTasks(
    workspaceId: string,
    folderId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    const listModel = mongoose.models.List;
    const taskModel = mongoose.models.Task;

    if (listModel) {
      const listsQuery = listModel.find(
        { workspaceId, folderId },
        { _id: 1 }
      );
      if (session) listsQuery.session(session);
      const childLists = (await listsQuery.lean().exec()) as Array<{
        _id: mongoose.Types.ObjectId;
      }>;
      const listIds = childLists.map((l) => l._id);

      if (listIds.length > 0 && taskModel) {
        const tasksQuery = taskModel.find(
          { workspaceId, listId: { $in: listIds } },
          { _id: 1 }
        );
        if (session) tasksQuery.session(session);
        const childTasks = (await tasksQuery.lean().exec()) as Array<{
          _id: mongoose.Types.ObjectId;
        }>;
        const taskIds = childTasks.map((t) => t._id);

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

      if (listIds.length > 0) {
        await listModel.deleteMany({ workspaceId, _id: { $in: listIds } }, opts).exec();
      }
    }
  }

  async listFolders(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    options: { spaceId?: string; isArchived?: boolean }
  ): Promise<FolderDto[]> {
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

    const folders = await folderRepository.findBySpaceIds(workspaceId, spaceIds, {
      isArchived: options.isArchived,
    });

    return folders.map((folder) => toFolderDto(folder));
  }

  async createFolder(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string,
    input: CreateFolderDto
  ): Promise<FolderDto> {
    const space = await assertSpaceAccess(
      workspaceId,
      spaceId,
      actorId,
      canManageWorkspace
    );

    const existingCount = await folderRepository.countInSpace(
      workspaceId,
      spaceId
    );

    const created = await folderRepository.create({
      workspaceId,
      spaceId,
      name: input.name,
      description: input.description,
      color: input.color ?? space.color ?? "#6366F1",
      isCollapsed: input.isCollapsed ?? false,
      order: input.order ?? existingCount,
      createdById: actorId,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "FOLDER_CREATED",
      entityType: "FOLDER",
      entityId: created._id.toString(),
      summary: `Created folder "${created.name}"`,
      metadata: { spaceId },
    });

    domainEventBus.publish({
      type: "folder.created",
      eventId: `folder.created:${created._id.toString()}`,
      workspaceId,
      actorId,
      occurredAt: new Date().toISOString(),
      payload: {
        folderId: created._id.toString(),
        spaceId,
        name: created.name,
      },
    });

    return toFolderDto(created);
  }

  async updateFolder(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    folderId: string,
    input: UpdateFolderDto,
    scopedSpaceId?: string
  ): Promise<FolderDto> {
    const existing = await folderRepository.findByIdInWorkspace(
      workspaceId,
      folderId
    );
    if (!existing) {
      throw AppError.notFound("Folder not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("Folder not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.name !== undefined) setFields.name = input.name;
    if (input.color !== undefined) setFields.color = input.color;
    if (input.isCollapsed !== undefined) setFields.isCollapsed = input.isCollapsed;
    if (input.order !== undefined) setFields.order = input.order;

    if (input.description === null) {
      unsetFields.description = 1;
    } else if (input.description !== undefined) {
      setFields.description = input.description;
    }

    const updatePayload: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    } = {};
    if (Object.keys(setFields).length > 0) updatePayload.$set = setFields;
    if (Object.keys(unsetFields).length > 0) updatePayload.$unset = unsetFields;

    const updated = await folderRepository.updateByIdInWorkspace(
      workspaceId,
      folderId,
      updatePayload
    );
    if (!updated) {
      throw AppError.notFound("Folder not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "FOLDER_UPDATED",
      entityType: "FOLDER",
      entityId: updated._id.toString(),
      summary: `Updated folder "${updated.name}"`,
    });

    return toFolderDto(updated);
  }

  async archiveFolder(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    folderId: string,
    scopedSpaceId?: string
  ): Promise<FolderDto> {
    const existing = await folderRepository.findByIdInWorkspace(
      workspaceId,
      folderId
    );
    if (!existing) {
      throw AppError.notFound("Folder not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("Folder not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const updated = await folderRepository.updateByIdInWorkspace(
      workspaceId,
      folderId,
      {
        $set: {
          isArchived: true,
          archivedAt: new Date(),
        },
      }
    );
    if (!updated) {
      throw AppError.notFound("Folder not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "FOLDER_ARCHIVED",
      entityType: "FOLDER",
      entityId: updated._id.toString(),
      summary: `Archived folder "${updated.name}"`,
    });

    return toFolderDto(updated);
  }

  async restoreFolder(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    folderId: string,
    scopedSpaceId?: string
  ): Promise<FolderDto> {
    const existing = await folderRepository.findByIdInWorkspace(
      workspaceId,
      folderId
    );
    if (!existing) {
      throw AppError.notFound("Folder not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("Folder not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const updated = await folderRepository.updateByIdInWorkspace(
      workspaceId,
      folderId,
      {
        $set: { isArchived: false },
        $unset: { archivedAt: 1 },
      }
    );
    if (!updated) {
      throw AppError.notFound("Folder not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "FOLDER_RESTORED",
      entityType: "FOLDER",
      entityId: updated._id.toString(),
      summary: `Restored folder "${updated.name}"`,
    });

    return toFolderDto(updated);
  }

  async deleteFolder(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    folderId: string,
    deleteLists: boolean,
    scopedSpaceId?: string
  ): Promise<void> {
    const existing = await folderRepository.findByIdInWorkspace(
      workspaceId,
      folderId
    );
    if (!existing) {
      throw AppError.notFound("Folder not found.");
    }
    if (scopedSpaceId && existing.spaceId.toString() !== scopedSpaceId) {
      throw AppError.notFound("Folder not found in this space.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    await withTransaction(async (session) => {
      const deleted = await folderRepository.deleteByIdInWorkspace(
        workspaceId,
        folderId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Folder not found.");
      }

      if (deleteLists) {
        await this.cascadeDeleteFolderListsAndTasks(
          workspaceId,
          folderId,
          session
        );
      } else {
        const opts = session ? { session } : undefined;
        await Promise.all([
          mongoose.models.List?.updateMany(
            { workspaceId, folderId },
            { $set: { folderId: null } },
            opts
          ).exec(),
          mongoose.models.Task?.updateMany(
            { workspaceId, folderId },
            { $set: { folderId: null } },
            opts
          ).exec(),
        ]);
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "FOLDER_DELETED",
        entityType: "FOLDER",
        entityId: deleted._id.toString(),
        summary: `Deleted folder "${deleted.name}"`,
        metadata: { deleteLists },
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }
}

export const folderService = new FolderService();
