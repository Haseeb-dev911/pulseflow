import crypto from "node:crypto";
import mongoose from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { createNotification } from "../notifications/notification.service.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { TaskModel } from "../tasks/task.model.js";
import { teamRepository } from "../teams/team.repository.js";
import {
  toGoalDto,
  type GoalDocument,
  type GoalDto,
  type IGoalKeyResult,
} from "./goal.model.js";
import { goalRepository } from "./goal.repository.js";
import type {
  CreateGoalDto,
  GoalKeyResultInputDto,
  ListGoalsQueryDto,
  UpdateGoalDto,
} from "./goal.validation.js";

export class GoalService {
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
        "Goal owner and key result owners must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async validateTeamInWorkspace(
    workspaceId: string,
    teamId: string
  ): Promise<void> {
    const team = await teamRepository.findByIdInWorkspace(workspaceId, teamId);
    if (!team) {
      throw AppError.badRequest(
        "Referenced teamId does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async validateLinkedTasks(
    workspaceId: string,
    taskIds: readonly string[],
    actorId: string,
    canManageWorkspace: boolean
  ): Promise<string[]> {
    const uniqueIds = Array.from(new Set(taskIds));
    if (uniqueIds.length === 0) return [];

    const tasks = await TaskModel.find(
      { _id: { $in: uniqueIds }, workspaceId },
      { _id: 1, spaceId: 1 }
    )
      .lean()
      .exec();

    if (tasks.length !== uniqueIds.length) {
      throw AppError.badRequest(
        "One or more linkedTaskIds do not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const spaceIds = Array.from(new Set(tasks.map((t) => t.spaceId.toString())));
    for (const spaceId of spaceIds) {
      await assertSpaceAccess(workspaceId, spaceId, actorId, canManageWorkspace);
    }

    return uniqueIds;
  }

  private async assertGoalAccessible(
    workspaceId: string,
    goal: GoalDocument,
    userId: string,
    canManageWorkspace: boolean
  ): Promise<void> {
    if (goal.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        goal.spaceId.toString(),
        userId,
        canManageWorkspace
      );
    }
  }

  private buildKeyResults(
    items: readonly GoalKeyResultInputDto[],
    defaultOwnerId: string
  ): IGoalKeyResult[] {
    return items.map((kr) => ({
      id: kr.id ?? `kr-${crypto.randomUUID()}`,
      title: kr.title,
      currentValue: kr.currentValue ?? 0,
      targetValue: kr.targetValue,
      unit: kr.unit ?? "%",
      ownerId: new mongoose.Types.ObjectId(kr.ownerId ?? defaultOwnerId),
    }));
  }

  async listGoals(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: ListGoalsQueryDto
  ): Promise<GoalDto[]> {
    let visibleSpaceIds: string[];

    if (query.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        query.spaceId,
        userId,
        canManageWorkspace
      );
      visibleSpaceIds = [query.spaceId];
    } else {
      visibleSpaceIds = await getVisibleSpaceIds(
        workspaceId,
        userId,
        canManageWorkspace
      );
    }

    const goals = await goalRepository.findVisibleInWorkspace(
      workspaceId,
      visibleSpaceIds,
      {
        spaceId: query.spaceId,
        status: query.status,
        ownerId: query.ownerId,
        teamId: query.teamId,
      }
    );

    return goals.map((goal) => toGoalDto(goal));
  }

  async createGoal(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateGoalDto
  ): Promise<GoalDto> {
    const ownerId = input.ownerId ?? actorId;
    const krOwnerIds = (input.keyResults ?? [])
      .map((kr) => kr.ownerId)
      .filter((id): id is string => Boolean(id));

    await this.validateActiveWorkspaceUsers(workspaceId, [
      ownerId,
      ...krOwnerIds,
    ]);

    if (input.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        input.spaceId,
        actorId,
        canManageWorkspace
      );
    }

    if (input.teamId) {
      await this.validateTeamInWorkspace(workspaceId, input.teamId);
    }

    const linkedTaskIds = await this.validateLinkedTasks(
      workspaceId,
      input.linkedTaskIds ?? [],
      actorId,
      canManageWorkspace
    );

    const keyResults = this.buildKeyResults(input.keyResults ?? [], ownerId);

    const created = await goalRepository.create({
      workspaceId,
      spaceId: input.spaceId ?? null,
      title: input.title,
      description: input.description ?? "",
      status: input.status ?? "ON_TRACK",
      progressPercent: input.progressPercent ?? 0,
      ownerId,
      teamId: input.teamId ?? null,
      dueDate: input.dueDate,
      keyResults,
      linkedTaskIds,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "GOAL_CREATED",
      entityType: "GOAL",
      entityId: created._id.toString(),
      summary: `Created goal "${created.title}"`,
    });

    return toGoalDto(created);
  }

  async updateGoal(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    goalId: string,
    input: UpdateGoalDto
  ): Promise<GoalDto> {
    const existing = await goalRepository.findByIdInWorkspace(
      workspaceId,
      goalId
    );
    if (!existing) {
      throw AppError.notFound("Goal not found.");
    }

    await this.assertGoalAccessible(
      workspaceId,
      existing,
      actorId,
      canManageWorkspace
    );

    const targetOwnerId = input.ownerId ?? existing.ownerId.toString();
    const userIdsToValidate: string[] = [];
    if (input.ownerId !== undefined) {
      userIdsToValidate.push(input.ownerId);
    }
    if (input.keyResults !== undefined) {
      for (const kr of input.keyResults) {
        if (kr.ownerId) userIdsToValidate.push(kr.ownerId);
      }
    }
    await this.validateActiveWorkspaceUsers(workspaceId, userIdsToValidate);

    const setFields: Record<string, unknown> = {};

    if (input.spaceId !== undefined) {
      if (input.spaceId === null) {
        setFields.spaceId = null;
      } else {
        await assertSpaceAccess(
          workspaceId,
          input.spaceId,
          actorId,
          canManageWorkspace
        );
        setFields.spaceId = input.spaceId;
      }
    }

    if (input.teamId !== undefined) {
      if (input.teamId === null) {
        setFields.teamId = null;
      } else {
        await this.validateTeamInWorkspace(workspaceId, input.teamId);
        setFields.teamId = input.teamId;
      }
    }

    if (input.linkedTaskIds !== undefined) {
      setFields.linkedTaskIds = await this.validateLinkedTasks(
        workspaceId,
        input.linkedTaskIds,
        actorId,
        canManageWorkspace
      );
    }

    if (input.keyResults !== undefined) {
      setFields.keyResults = this.buildKeyResults(
        input.keyResults,
        targetOwnerId
      );
    }

    if (input.title !== undefined) setFields.title = input.title;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.status !== undefined) setFields.status = input.status;
    if (input.progressPercent !== undefined) {
      setFields.progressPercent = input.progressPercent;
    }
    if (input.ownerId !== undefined) setFields.ownerId = input.ownerId;
    if (input.dueDate !== undefined) setFields.dueDate = input.dueDate;

    const statusChanged =
      input.status !== undefined && input.status !== existing.status;
    const progressChanged =
      input.progressPercent !== undefined &&
      input.progressPercent !== existing.progressPercent;

    const updated = await goalRepository.updateByIdInWorkspace(
      workspaceId,
      goalId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Goal not found.");
    }

    const notifyOwnerId = updated.ownerId.toString();
    if ((statusChanged || progressChanged) && notifyOwnerId !== actorId) {
      await createNotification({
        workspaceId,
        recipientId: notifyOwnerId,
        actorId,
        type: "GOAL_UPDATE",
        title: "Goal progress updated",
        message: `Goal "${updated.title}" is now ${updated.status} (${updated.progressPercent}%).`,
        entityType: "GOAL",
        entityId: updated._id.toString(),
        metadata: {
          status: updated.status,
          progressPercent: updated.progressPercent,
        },
      });
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "GOAL_UPDATED",
      entityType: "GOAL",
      entityId: updated._id.toString(),
      summary: `Updated goal "${updated.title}"`,
    });

    return toGoalDto(updated);
  }

  async deleteGoal(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    goalId: string
  ): Promise<void> {
    const existing = await goalRepository.findByIdInWorkspace(
      workspaceId,
      goalId
    );
    if (!existing) {
      throw AppError.notFound("Goal not found.");
    }

    await this.assertGoalAccessible(
      workspaceId,
      existing,
      actorId,
      canManageWorkspace
    );

    const deleted = await goalRepository.deleteByIdInWorkspace(
      workspaceId,
      goalId
    );
    if (!deleted) {
      throw AppError.notFound("Goal not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "GOAL_DELETED",
      entityType: "GOAL",
      entityId: deleted._id.toString(),
      summary: `Deleted goal "${deleted.title}"`,
    });
  }
}

export const goalService = new GoalService();
