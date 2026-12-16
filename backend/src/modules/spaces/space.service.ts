import mongoose, { type ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import { customStatusRepository } from "../custom-statuses/custom-status.repository.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import type { CleanupMemberFromSpacesInput } from "../workspaces/workspace-hooks.port.js";
import { workspaceRepository } from "../workspaces/workspace.repository.js";
import { toSpaceDto, type SpaceDocument, type SpaceDto } from "./space.model.js";
import { spaceRepository } from "./space.repository.js";
import type { CreateSpaceDto, UpdateSpaceDto } from "./space.validation.js";

export interface SpaceAccessTarget {
  isPrivate: boolean;
  memberIds: Array<string | mongoose.Types.ObjectId>;
}

export function canAccessSpace(
  space: SpaceAccessTarget,
  userId: string,
  canManageWorkspace: boolean
): boolean {
  if (!space.isPrivate || canManageWorkspace) {
    return true;
  }
  return space.memberIds.some((id) => id.toString() === userId);
}

export async function assertSpaceAccess(
  workspaceId: string,
  spaceId: string,
  userId: string,
  canManageWorkspace: boolean,
  session?: ClientSession
): Promise<SpaceDocument> {
  const space = await spaceRepository.findByIdInWorkspace(
    workspaceId,
    spaceId,
    session
  );
  if (!space) {
    throw AppError.notFound("Space not found.");
  }

  if (!canAccessSpace(space, userId, canManageWorkspace)) {
    throw AppError.forbidden("You do not have access to this private space.");
  }

  return space;
}

export async function getVisibleSpaceIds(
  workspaceId: string,
  userId: string,
  canManageWorkspace: boolean,
  options?: { isArchived?: boolean }
): Promise<string[]> {
  const spaces = await spaceRepository.findAllInWorkspace(workspaceId, {
    isArchived: options?.isArchived,
  });

  return spaces
    .filter((space) => canAccessSpace(space, userId, canManageWorkspace))
    .map((space) => space._id.toString());
}

export async function cleanupMemberFromSpaces(
  input: CleanupMemberFromSpacesInput
): Promise<void> {
  await spaceRepository.removeMemberFromAllInWorkspace(
    input.workspaceId,
    input.userId,
    input.session
  );
  if (!input.session) {
    await invalidateWorkspaceCache(input.workspaceId);
  }
}

export class SpaceService {
  private async validateActiveWorkspaceUsers(
    workspaceId: string,
    userIds: readonly string[]
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds));
    if (uniqueIds.length === 0) return;

    const activeCount = await membershipRepository.countActiveByUserIds(
      workspaceId,
      uniqueIds
    );
    if (activeCount !== uniqueIds.length) {
      throw AppError.badRequest(
        "All space members must be active members of this workspace.",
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

  private async cascadeDeleteSpaceChildren(
    workspaceId: string,
    spaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;

    if (mongoose.models.Task) {
      const tasksQuery = mongoose.models.Task.find(
        { workspaceId, spaceId },
        { _id: 1 }
      );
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
          mongoose.models.Task.deleteMany(
            { workspaceId, spaceId },
            opts
          ).exec(),
        ]);
      }
    }

    const folderModel = mongoose.models.Folder;
    const listModel = mongoose.models.List;
    const docModel = mongoose.models.Document;
    const goalModel = mongoose.models.Goal;
    const formModel = mongoose.models.Form;

    await Promise.all([
      folderModel?.deleteMany({ workspaceId, spaceId }, opts).exec(),
      listModel?.deleteMany({ workspaceId, spaceId }, opts).exec(),
      mongoose.models.CustomStatus?.deleteMany(
        { workspaceId, spaceId },
        opts
      ).exec(),
      mongoose.models.CustomField?.deleteMany(
        { workspaceId, spaceId },
        opts
      ).exec(),
      docModel?.deleteMany({ workspaceId, spaceId }, opts).exec(),
      goalModel?.deleteMany({ workspaceId, spaceId }, opts).exec(),
      formModel?.deleteMany({ workspaceId, spaceId }, opts).exec(),
    ]);
  }

  async listSpaces(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    isArchived?: boolean
  ): Promise<SpaceDto[]> {
    const spaces = await spaceRepository.findAllInWorkspace(workspaceId, {
      isArchived,
    });

    return spaces
      .filter((space) => canAccessSpace(space, userId, canManageWorkspace))
      .map((space) => toSpaceDto(space));
  }

  async createSpace(
    workspaceId: string,
    actorId: string,
    input: CreateSpaceDto
  ): Promise<SpaceDto> {
    const baseMembers = input.memberIds ?? [];
    const memberIds = input.isPrivate
      ? Array.from(new Set([actorId, ...baseMembers]))
      : Array.from(new Set(baseMembers));

    if (memberIds.length > 500) {
      throw AppError.validation("A space cannot exceed 500 members.", [
        { field: "memberIds", message: "Maximum 500 members allowed." },
      ]);
    }

    await this.validateActiveWorkspaceUsers(workspaceId, memberIds);

    let resolvedStatusIds = input.statusIds
      ? Array.from(new Set(input.statusIds))
      : undefined;

    if (resolvedStatusIds) {
      await this.validateStatusIdsInWorkspace(workspaceId, resolvedStatusIds);
    } else {
      const workspace = await workspaceRepository.findActiveById(workspaceId);
      if (workspace && workspace.defaultStatusIds.length > 0) {
        resolvedStatusIds = workspace.defaultStatusIds.map((id) =>
          id.toString()
        );
      } else {
        const statuses = await customStatusRepository.findAllInWorkspace(
          workspaceId
        );
        resolvedStatusIds = statuses.slice(0, 25).map((s) => s._id.toString());
      }
    }

    const existingCount = await spaceRepository.countInWorkspace(workspaceId);

    const created = await spaceRepository.create({
      workspaceId,
      name: input.name,
      description: input.description ?? "",
      color: input.color ?? "#6366F1",
      icon: input.icon ?? "Layers",
      isPrivate: input.isPrivate ?? false,
      memberIds,
      defaultView: input.defaultView ?? "LIST",
      ...(input.enabledViews
        ? {
            enabledViews: Array.from(
              new Set([input.defaultView ?? "LIST", ...input.enabledViews])
            ),
          }
        : {}),
      statusIds: resolvedStatusIds,
      order: input.order ?? existingCount,
      createdById: actorId,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SPACE_CREATED",
      entityType: "SPACE",
      entityId: created._id.toString(),
      summary: `Created space "${created.name}"`,
    });

    domainEventBus.publish({
      type: "space.created",
      eventId: `space.created:${created._id.toString()}`,
      workspaceId,
      actorId,
      occurredAt: new Date().toISOString(),
      payload: {
        spaceId: created._id.toString(),
        name: created.name,
        isPrivate: created.isPrivate,
      },
    });

    return toSpaceDto(created);
  }

  async updateSpace(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string,
    input: UpdateSpaceDto
  ): Promise<SpaceDto> {
    const existing = await assertSpaceAccess(
      workspaceId,
      spaceId,
      actorId,
      canManageWorkspace
    );

    const setFields: Record<string, unknown> = {};
    if (input.name !== undefined) setFields.name = input.name;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.color !== undefined) setFields.color = input.color;
    if (input.icon !== undefined) setFields.icon = input.icon;
    if (input.defaultView !== undefined) setFields.defaultView = input.defaultView;
    if (input.enabledViews !== undefined) {
      const effectiveDefault = input.defaultView ?? existing.defaultView;
      setFields.enabledViews = Array.from(
        new Set([effectiveDefault, ...input.enabledViews])
      );
    }
    if (input.order !== undefined) setFields.order = input.order;

    if (input.statusIds !== undefined) {
      const uniqueStatusIds = Array.from(new Set(input.statusIds));
      await this.validateStatusIdsInWorkspace(workspaceId, uniqueStatusIds);
      setFields.statusIds = uniqueStatusIds;
    }

    const nextIsPrivate = input.isPrivate ?? existing.isPrivate;
    if (input.isPrivate !== undefined) {
      setFields.isPrivate = input.isPrivate;
    }

    if (input.memberIds !== undefined) {
      const uniqueMemberIds = Array.from(
        new Set(
          nextIsPrivate ? [actorId, ...input.memberIds] : input.memberIds
        )
      );
      if (uniqueMemberIds.length > 500) {
        throw AppError.validation("A space cannot exceed 500 members.", [
          { field: "memberIds", message: "Maximum 500 members allowed." },
        ]);
      }
      await this.validateActiveWorkspaceUsers(workspaceId, uniqueMemberIds);
      setFields.memberIds = uniqueMemberIds;
    } else if (input.isPrivate === true) {
      const currentMembers = existing.memberIds.map((id) => id.toString());
      if (!currentMembers.includes(actorId)) {
        setFields.memberIds = [...currentMembers, actorId];
      }
    }

    const updated = await spaceRepository.updateByIdInWorkspace(
      workspaceId,
      spaceId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Space not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SPACE_UPDATED",
      entityType: "SPACE",
      entityId: updated._id.toString(),
      summary: `Updated space "${updated.name}"`,
    });

    return toSpaceDto(updated);
  }

  async archiveSpace(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string
  ): Promise<SpaceDto> {
    await assertSpaceAccess(workspaceId, spaceId, actorId, canManageWorkspace);

    const updated = await spaceRepository.updateByIdInWorkspace(
      workspaceId,
      spaceId,
      {
        $set: {
          isArchived: true,
          archivedAt: new Date(),
        },
      }
    );
    if (!updated) {
      throw AppError.notFound("Space not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SPACE_ARCHIVED",
      entityType: "SPACE",
      entityId: updated._id.toString(),
      summary: `Archived space "${updated.name}"`,
    });

    return toSpaceDto(updated);
  }

  async restoreSpace(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string
  ): Promise<SpaceDto> {
    await assertSpaceAccess(workspaceId, spaceId, actorId, canManageWorkspace);

    const updated = await spaceRepository.updateByIdInWorkspace(
      workspaceId,
      spaceId,
      {
        $set: { isArchived: false },
        $unset: { archivedAt: 1 },
      }
    );
    if (!updated) {
      throw AppError.notFound("Space not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SPACE_RESTORED",
      entityType: "SPACE",
      entityId: updated._id.toString(),
      summary: `Restored space "${updated.name}"`,
    });

    return toSpaceDto(updated);
  }

  async deleteSpace(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string
  ): Promise<void> {
    await assertSpaceAccess(workspaceId, spaceId, actorId, canManageWorkspace);

    await withTransaction(async (session) => {
      const deleted = await spaceRepository.deleteByIdInWorkspace(
        workspaceId,
        spaceId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Space not found.");
      }

      await this.cascadeDeleteSpaceChildren(workspaceId, spaceId, session);

      await recordActivity({
        workspaceId,
        actorId,
        action: "SPACE_DELETED",
        entityType: "SPACE",
        entityId: deleted._id.toString(),
        summary: `Deleted space "${deleted.name}"`,
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }

  async addSpaceMember(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string,
    targetUserId: string
  ): Promise<SpaceDto> {
    const existing = await assertSpaceAccess(
      workspaceId,
      spaceId,
      actorId,
      canManageWorkspace
    );

    await this.validateActiveWorkspaceUsers(workspaceId, [targetUserId]);

    if (existing.memberIds.length >= 500 && !existing.memberIds.some((m) => m.toString() === targetUserId)) {
      throw AppError.validation("A space cannot exceed 500 members.", [
        { field: "userId", message: "Maximum 500 members allowed." },
      ]);
    }

    const updated = await spaceRepository.updateByIdInWorkspace(
      workspaceId,
      spaceId,
      { $addToSet: { memberIds: targetUserId } }
    );
    if (!updated) {
      throw AppError.notFound("Space not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SPACE_MEMBER_ADDED",
      entityType: "SPACE",
      entityId: updated._id.toString(),
      summary: `Added member to space "${updated.name}"`,
      metadata: { targetUserId },
    });

    return toSpaceDto(updated);
  }

  async removeSpaceMember(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string,
    targetUserId: string
  ): Promise<SpaceDto> {
    const existing = await assertSpaceAccess(
      workspaceId,
      spaceId,
      actorId,
      canManageWorkspace
    );

    if (
      existing.isPrivate &&
      existing.memberIds.length <= 1 &&
      existing.memberIds.some((id) => id.toString() === targetUserId)
    ) {
      throw AppError.badRequest(
        "A private space must retain at least one member."
      );
    }

    const updated = await spaceRepository.updateByIdInWorkspace(
      workspaceId,
      spaceId,
      { $pull: { memberIds: targetUserId } }
    );
    if (!updated) {
      throw AppError.notFound("Space not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SPACE_MEMBER_REMOVED",
      entityType: "SPACE",
      entityId: updated._id.toString(),
      summary: `Removed member from space "${updated.name}"`,
      metadata: { targetUserId },
    });

    return toSpaceDto(updated);
  }
}

export const spaceService = new SpaceService();
