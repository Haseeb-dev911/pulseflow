import crypto from "node:crypto";
import mongoose from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import {
  emitToWorkspace,
  getSocketServer,
} from "../../infrastructure/socket/socket.server.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import { CustomStatusModel } from "../custom-statuses/custom-status.model.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { createNotification } from "../notifications/notification.service.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { TaskModel } from "../tasks/task.model.js";
import { TeamModel } from "../teams/team.model.js";
import { teamRepository } from "../teams/team.repository.js";
import {
  toGoalProgressHistoryDto,
  type GoalProgressHistoryDto,
} from "./goal-history.model.js";
import {
  toGoalDto,
  type GoalDocument,
  type GoalDto,
  type GoalStatus,
  type IGoalKeyResult,
} from "./goal.model.js";
import { goalRepository } from "./goal.repository.js";
import type {
  CreateGoalDto,
  GoalKeyResultInputDto,
  ListGoalsQueryDto,
  UpdateGoalDto,
  UpdateGoalTargetProgressDto,
} from "./goal.validation.js";

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function computeTargetCompletionPercent(kr: IGoalKeyResult): number {
  const targetType = kr.targetType ?? "NUMBER";
  if (targetType === "BOOLEAN") {
    return kr.currentValue >= 1 ? 100 : 0;
  }
  const start = kr.startValue ?? 0;
  const span = kr.targetValue - start;
  if (span === 0) {
    return kr.currentValue >= kr.targetValue ? 100 : 0;
  }
  return clampPercent(((kr.currentValue - start) / span) * 100);
}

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
        "Goal owner, assigned members, and key result owners must be active members of this workspace.",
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

  private async getUserTeamIds(
    workspaceId: string,
    userId: string
  ): Promise<string[]> {
    const teams = await TeamModel.find(
      {
        workspaceId,
        $or: [{ leadId: userId }, { memberIds: userId }],
      },
      { _id: 1 }
    )
      .lean()
      .exec();
    return teams.map((t) => t._id.toString());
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

    if (canManageWorkspace) return;

    const visibility = goal.visibility ?? "WORKSPACE";
    if (visibility === "WORKSPACE") return;

    const isOwner = goal.ownerId.toString() === userId;
    const isAssigned = (goal.memberIds ?? []).some(
      (id) => id.toString() === userId
    );
    if (isOwner || isAssigned) return;

    if (visibility === "TEAM" && goal.teamId) {
      const teamIds = await this.getUserTeamIds(workspaceId, userId);
      if (teamIds.includes(goal.teamId.toString())) return;
    }

    throw AppError.forbidden(
      "You do not have permission to access this goal."
    );
  }

  private buildKeyResults(
    items: readonly GoalKeyResultInputDto[],
    defaultOwnerId: string
  ): IGoalKeyResult[] {
    return items.map((kr) => {
      const targetType = kr.targetType ?? "NUMBER";
      const unit =
        kr.unit ??
        (targetType === "CURRENCY"
          ? kr.currencyCode ?? "USD"
          : targetType === "PERCENTAGE"
            ? "%"
            : targetType === "TASK"
              ? "tasks"
              : targetType === "BOOLEAN"
                ? "done"
                : "units");
      return {
        id: kr.id ?? `kr-${crypto.randomUUID()}`,
        title: kr.title,
        targetType,
        startValue: kr.startValue ?? 0,
        currentValue: kr.currentValue ?? 0,
        targetValue: targetType === "BOOLEAN" ? 1 : kr.targetValue,
        unit,
        ...(kr.currencyCode ? { currencyCode: kr.currencyCode } : {}),
        linkedTaskIds: (kr.linkedTaskIds ?? []).map(
          (id) => new mongoose.Types.ObjectId(id)
        ),
        ownerId: new mongoose.Types.ObjectId(kr.ownerId ?? defaultOwnerId),
      };
    });
  }

  /**
   * Synchronizes TASK-type key results from real PulseFlow task completion states
   * and returns the freshly computed overall goal progressPercent.
   */
  private async computeTaskSynchronizedMetrics(
    workspaceId: string,
    keyResults: IGoalKeyResult[],
    goalLinkedTaskIds: string[]
  ): Promise<{ keyResults: IGoalKeyResult[]; computedPercent: number | null }> {
    const taskTargetIds = keyResults
      .filter((kr) => kr.targetType === "TASK")
      .flatMap((kr) => kr.linkedTaskIds.map((id) => id.toString()));

    const allTaskIds = Array.from(
      new Set([...goalLinkedTaskIds, ...taskTargetIds])
    );

    const completedTaskIdSet = new Set<string>();
    const existingTaskIdSet = new Set<string>();

    if (allTaskIds.length > 0) {
      const doneStatuses = await CustomStatusModel.find(
        { workspaceId, category: { $in: ["DONE", "CLOSED"] } },
        { _id: 1 }
      )
        .lean()
        .exec();
      const doneStatusIdSet = new Set(
        doneStatuses.map((s) => s._id.toString())
      );

      const tasks = await TaskModel.find(
        { workspaceId, _id: { $in: allTaskIds } },
        { _id: 1, statusId: 1 }
      )
        .lean()
        .exec();

      for (const task of tasks) {
        const idStr = task._id.toString();
        existingTaskIdSet.add(idStr);
        if (doneStatusIdSet.has(task.statusId.toString())) {
          completedTaskIdSet.add(idStr);
        }
      }
    }

    const updatedKeyResults = keyResults.map((kr) => {
      const baseKr: IGoalKeyResult = {
        id: kr.id,
        title: kr.title,
        targetType: kr.targetType ?? "NUMBER",
        startValue: kr.startValue ?? 0,
        currentValue: kr.currentValue ?? 0,
        targetValue: kr.targetValue,
        unit: kr.unit ?? "%",
        ...(kr.currencyCode ? { currencyCode: kr.currencyCode } : {}),
        linkedTaskIds: kr.linkedTaskIds ?? [],
        ownerId: kr.ownerId,
      };
      if (baseKr.targetType !== "TASK") return baseKr;
      const activeIds = baseKr.linkedTaskIds
        .map((id) => id.toString())
        .filter((id) => existingTaskIdSet.has(id));
      const completedCount = activeIds.filter((id) =>
        completedTaskIdSet.has(id)
      ).length;
      return {
        ...baseKr,
        startValue: 0,
        currentValue: completedCount,
        targetValue: Math.max(1, activeIds.length),
      };
    });

    if (updatedKeyResults.length > 0) {
      const total = updatedKeyResults.reduce(
        (acc, kr) => acc + computeTargetCompletionPercent(kr),
        0
      );
      return {
        keyResults: updatedKeyResults,
        computedPercent: clampPercent(total / updatedKeyResults.length),
      };
    }

    if (goalLinkedTaskIds.length > 0) {
      const existingCount = goalLinkedTaskIds.filter((id) =>
        existingTaskIdSet.has(id)
      ).length;
      if (existingCount > 0) {
        const completedCount = goalLinkedTaskIds.filter((id) =>
          completedTaskIdSet.has(id)
        ).length;
        return {
          keyResults: updatedKeyResults,
          computedPercent: clampPercent((completedCount / existingCount) * 100),
        };
      }
    }

    return { keyResults: updatedKeyResults, computedPercent: null };
  }

  private emitGoalRealtime(
    goal: GoalDto,
    event: "goal:created" | "goal:updated" | "goal:deleted"
  ): void {
    const io = getSocketServer();
    if (!io) return;

    if (goal.visibility === "WORKSPACE" && !goal.spaceId) {
      emitToWorkspace(goal.workspaceId, event, { goal });
      return;
    }

    const targets = new Set<string>([goal.ownerId, ...goal.memberIds]);
    for (const targetId of targets) {
      io.to(`user:${targetId}`).emit(event, { goal });
    }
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

    const userTeamIds = await this.getUserTeamIds(workspaceId, userId);

    const goals = await goalRepository.findVisibleInWorkspace(
      workspaceId,
      userId,
      canManageWorkspace,
      visibleSpaceIds,
      userTeamIds,
      {
        spaceId: query.spaceId,
        status: query.status,
        visibility: query.visibility,
        ownerId: query.ownerId,
        teamId: query.teamId,
        isArchived: query.isArchived,
      }
    );

    return goals.map((goal) => toGoalDto(goal));
  }

  async getGoalById(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    goalId: string
  ): Promise<GoalDto> {
    const goal = await goalRepository.findByIdInWorkspace(workspaceId, goalId);
    if (!goal) {
      throw AppError.notFound("Goal not found.");
    }
    await this.assertGoalAccessible(
      workspaceId,
      goal,
      userId,
      canManageWorkspace
    );
    return toGoalDto(goal);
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
    const memberIds = Array.from(new Set(input.memberIds ?? []));

    await this.validateActiveWorkspaceUsers(workspaceId, [
      ownerId,
      ...memberIds,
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

    const krTaskIds = (input.keyResults ?? []).flatMap(
      (kr) => kr.linkedTaskIds ?? []
    );
    await this.validateLinkedTasks(
      workspaceId,
      [...(input.linkedTaskIds ?? []), ...krTaskIds],
      actorId,
      canManageWorkspace
    );

    const linkedTaskIds = Array.from(new Set(input.linkedTaskIds ?? []));
    const builtKeyResults = this.buildKeyResults(
      input.keyResults ?? [],
      ownerId
    );
    const metrics = await this.computeTaskSynchronizedMetrics(
      workspaceId,
      builtKeyResults,
      linkedTaskIds
    );

    const resolvedProgress =
      input.progressPercent !== undefined
        ? input.progressPercent
        : (metrics.computedPercent ?? 0);

    const resolvedStatus: GoalStatus =
      input.status ??
      (resolvedProgress >= 100 && builtKeyResults.length > 0
        ? "COMPLETED"
        : "ON_TRACK");

    const created = await goalRepository.create({
      workspaceId,
      spaceId: input.spaceId ?? null,
      title: input.title,
      description: input.description ?? "",
      status: resolvedStatus,
      progressPercent: resolvedProgress,
      visibility: input.visibility ?? "WORKSPACE",
      ownerId,
      memberIds,
      teamId: input.teamId ?? null,
      startDate: input.startDate ?? null,
      dueDate: input.dueDate,
      isArchived: false,
      keyResults: metrics.keyResults,
      linkedTaskIds,
    });

    await goalRepository.createHistory({
      workspaceId,
      goalId: created._id.toString(),
      actorId,
      progressPercent: created.progressPercent,
      status: created.status,
      note: "Goal created",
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

    const dto = toGoalDto(created);
    this.emitGoalRealtime(dto, "goal:created");
    return dto;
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
    if (input.ownerId !== undefined) userIdsToValidate.push(input.ownerId);
    if (input.memberIds !== undefined) {
      userIdsToValidate.push(...input.memberIds);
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

    if (input.linkedTaskIds !== undefined || input.keyResults !== undefined) {
      const nextKrTasks = (input.keyResults ?? []).flatMap(
        (kr) => kr.linkedTaskIds ?? []
      );
      await this.validateLinkedTasks(
        workspaceId,
        [...(input.linkedTaskIds ?? []), ...nextKrTasks],
        actorId,
        canManageWorkspace
      );
    }

    const nextLinkedTaskIds =
      input.linkedTaskIds !== undefined
        ? Array.from(new Set(input.linkedTaskIds))
        : existing.linkedTaskIds.map((id) => id.toString());

    const nextKeyResultsRaw =
      input.keyResults !== undefined
        ? this.buildKeyResults(input.keyResults, targetOwnerId)
        : existing.keyResults;

    const shouldRecomputeFromTasks =
      input.keyResults !== undefined || input.linkedTaskIds !== undefined;

    if (shouldRecomputeFromTasks) {
      const metrics = await this.computeTaskSynchronizedMetrics(
        workspaceId,
        nextKeyResultsRaw,
        nextLinkedTaskIds
      );
      setFields.keyResults = metrics.keyResults;
      if (input.linkedTaskIds !== undefined) {
        setFields.linkedTaskIds = nextLinkedTaskIds;
      }
      if (
        input.progressPercent === undefined &&
        metrics.computedPercent !== null
      ) {
        setFields.progressPercent = metrics.computedPercent;
        if (input.status === undefined && metrics.computedPercent >= 100) {
          setFields.status = "COMPLETED";
        }
      }
    }

    if (input.title !== undefined) setFields.title = input.title;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.status !== undefined) setFields.status = input.status;
    if (input.progressPercent !== undefined) {
      setFields.progressPercent = input.progressPercent;
    }
    if (input.visibility !== undefined) setFields.visibility = input.visibility;
    if (input.ownerId !== undefined) setFields.ownerId = input.ownerId;
    if (input.memberIds !== undefined) {
      setFields.memberIds = Array.from(new Set(input.memberIds));
    }
    if (input.startDate !== undefined) setFields.startDate = input.startDate;
    if (input.dueDate !== undefined) setFields.dueDate = input.dueDate;
    if (input.isArchived !== undefined) setFields.isArchived = input.isArchived;

    const updated = await goalRepository.updateByIdInWorkspace(
      workspaceId,
      goalId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Goal not found.");
    }

    const statusChanged = updated.status !== existing.status;
    const progressChanged = updated.progressPercent !== existing.progressPercent;

    if (statusChanged || progressChanged) {
      await goalRepository.createHistory({
        workspaceId,
        goalId,
        actorId,
        progressPercent: updated.progressPercent,
        status: updated.status,
        note:
          input.progressNote ??
          `Updated to ${updated.progressPercent}% (${updated.status.replace("_", " ")})`,
      });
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

    if (statusChanged) {
      domainEventBus.publish({
        type: "project.status_changed",
        eventId: `project.status_changed:${updated._id.toString()}:${Date.now()}`,
        workspaceId,
        actorId,
        occurredAt: new Date().toISOString(),
        payload: {
          goalId: updated._id.toString(),
          title: updated.title,
          previousStatus: existing.status,
          nextStatus: updated.status,
          progressPercent: updated.progressPercent,
        },
      });
      if (updated.status === "COMPLETED") {
        domainEventBus.publish({
          type: "milestone.completed",
          eventId: `milestone.completed:${updated._id.toString()}:${Date.now()}`,
          workspaceId,
          actorId,
          occurredAt: new Date().toISOString(),
          payload: {
            goalId: updated._id.toString(),
            title: updated.title,
            ownerId: updated.ownerId.toString(),
            linkedTaskIds: updated.linkedTaskIds.map((id) => id.toString()),
          },
        });
      }
    }

    await recordActivity({
      workspaceId,
      actorId,
      action: "GOAL_UPDATED",
      entityType: "GOAL",
      entityId: updated._id.toString(),
      summary: `Updated goal "${updated.title}"`,
    });

    const dto = toGoalDto(updated);
    this.emitGoalRealtime(dto, "goal:updated");
    return dto;
  }

  async updateTargetProgress(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canManageGoals: boolean,
    goalId: string,
    targetId: string,
    input: UpdateGoalTargetProgressDto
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

    const krIndex = existing.keyResults.findIndex((kr) => kr.id === targetId);
    if (krIndex === -1) {
      throw AppError.notFound("Goal target not found.");
    }

    const targetKr = existing.keyResults[krIndex];
    const isTargetOwner = targetKr.ownerId.toString() === actorId;
    const isGoalOwner = existing.ownerId.toString() === actorId;
    const isAssigned = (existing.memberIds ?? []).some(
      (id) => id.toString() === actorId
    );

    if (!canManageGoals && !isGoalOwner && !isTargetOwner && !isAssigned) {
      throw AppError.forbidden(
        "Only goal owners, assigned members, or managers can update target progress."
      );
    }

    if (targetKr.targetType === "TASK") {
      throw AppError.badRequest(
        "Task-based targets update automatically from linked tasks."
      );
    }

    const nextKrs: IGoalKeyResult[] = existing.keyResults.map((kr, idx) => ({
      id: kr.id,
      title: kr.title,
      targetType: kr.targetType ?? "NUMBER",
      startValue: kr.startValue ?? 0,
      currentValue:
        idx === krIndex
          ? (kr.targetType ?? "NUMBER") === "BOOLEAN"
            ? input.currentValue >= 1
              ? 1
              : 0
            : input.currentValue
          : (kr.currentValue ?? 0),
      targetValue: kr.targetValue,
      unit: kr.unit ?? "%",
      ...(kr.currencyCode ? { currencyCode: kr.currencyCode } : {}),
      linkedTaskIds: kr.linkedTaskIds ?? [],
      ownerId: kr.ownerId,
    }));

    const metrics = await this.computeTaskSynchronizedMetrics(
      workspaceId,
      nextKrs,
      existing.linkedTaskIds.map((id) => id.toString())
    );
    const nextProgress = metrics.computedPercent ?? existing.progressPercent;
    const nextStatus: GoalStatus =
      nextProgress >= 100
        ? "COMPLETED"
        : existing.status === "COMPLETED" && nextProgress < 100
          ? "ON_TRACK"
          : existing.status;

    const updated = await goalRepository.updateByIdInWorkspace(
      workspaceId,
      goalId,
      {
        $set: {
          keyResults: metrics.keyResults,
          progressPercent: nextProgress,
          status: nextStatus,
        },
      }
    );
    if (!updated) {
      throw AppError.notFound("Goal not found.");
    }

    await goalRepository.createHistory({
      workspaceId,
      goalId,
      actorId,
      progressPercent: updated.progressPercent,
      status: updated.status,
      note:
        input.note ??
        `Target "${targetKr.title}" updated to ${input.currentValue}`,
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toGoalDto(updated);
    this.emitGoalRealtime(dto, "goal:updated");
    return dto;
  }

  async listGoalHistory(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    goalId: string
  ): Promise<GoalProgressHistoryDto[]> {
    const goal = await goalRepository.findByIdInWorkspace(workspaceId, goalId);
    if (!goal) {
      throw AppError.notFound("Goal not found.");
    }
    await this.assertGoalAccessible(
      workspaceId,
      goal,
      userId,
      canManageWorkspace
    );
    const items = await goalRepository.listHistory(workspaceId, goalId);
    return items.map((item) => toGoalProgressHistoryDto(item));
  }

  /**
   * Called automatically when a PulseFlow task status or existence changes.
   * Recomputes all workspace goals referencing this task and broadcasts real-time updates.
   */
  async recalculateGoalsForTask(
    workspaceId: string,
    taskId: string,
    actorId: string
  ): Promise<void> {
    const affectedGoals = await goalRepository.findByLinkedTaskId(
      workspaceId,
      taskId
    );
    if (affectedGoals.length === 0) return;

    for (const goal of affectedGoals) {
      const metrics = await this.computeTaskSynchronizedMetrics(
        workspaceId,
        goal.keyResults,
        goal.linkedTaskIds.map((id) => id.toString())
      );

      if (metrics.computedPercent === null) continue;

      const nextProgress = metrics.computedPercent;
      const nextStatus: GoalStatus =
        nextProgress >= 100
          ? "COMPLETED"
          : goal.status === "COMPLETED" && nextProgress < 100
            ? "ON_TRACK"
            : goal.status;

      const updated = await goalRepository.updateByIdInWorkspace(
        workspaceId,
        goal._id.toString(),
        {
          $set: {
            keyResults: metrics.keyResults,
            progressPercent: nextProgress,
            status: nextStatus,
          },
        }
      );

      if (!updated) continue;

      if (
        updated.progressPercent !== goal.progressPercent ||
        updated.status !== goal.status
      ) {
        await goalRepository.createHistory({
          workspaceId,
          goalId: updated._id.toString(),
          actorId,
          progressPercent: updated.progressPercent,
          status: updated.status,
          note: "Auto-synced from linked task update",
        });

        if (updated.status !== goal.status) {
          domainEventBus.publish({
            type: "project.status_changed",
            eventId: `project.status_changed:${updated._id.toString()}:${Date.now()}`,
            workspaceId,
            actorId,
            occurredAt: new Date().toISOString(),
            payload: {
              goalId: updated._id.toString(),
              title: updated.title,
              previousStatus: goal.status,
              nextStatus: updated.status,
              progressPercent: updated.progressPercent,
            },
          });
          if (updated.status === "COMPLETED") {
            domainEventBus.publish({
              type: "milestone.completed",
              eventId: `milestone.completed:${updated._id.toString()}:${Date.now()}`,
              workspaceId,
              actorId,
              occurredAt: new Date().toISOString(),
              payload: {
                goalId: updated._id.toString(),
                title: updated.title,
                ownerId: updated.ownerId.toString(),
                linkedTaskIds: updated.linkedTaskIds.map((id) => id.toString()),
              },
            });
          }
        }
      }

      const dto = toGoalDto(updated);
      this.emitGoalRealtime(dto, "goal:updated");
    }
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

    this.emitGoalRealtime(toGoalDto(existing), "goal:deleted");
  }
}

export const goalService = new GoalService();
