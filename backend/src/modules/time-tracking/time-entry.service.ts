import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { emitToWorkspace } from "../../infrastructure/socket/socket.server.js";
import {
  hasPermission,
  type RbacSubject,
  type Role,
} from "../../shared/constants/rbac.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { CustomStatusModel } from "../custom-statuses/custom-status.model.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { assertSpaceAccess } from "../spaces/space.service.js";
import { TaskModel } from "../tasks/task.model.js";
import { taskRepository } from "../tasks/task.repository.js";
import { TeamModel } from "../teams/team.model.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import {
  TimeEntryModel,
  calculateDurationMinutes,
  toTimeEntryDto,
  type TimeEntryDto,
} from "./time-entry.model.js";
import { timeEntryRepository } from "./time-entry.repository.js";
import type {
  CreateManualTimeEntryDto,
  ListTimeEntriesQueryDto,
  StartTimerDto,
  UpdateTimeEntryDto,
} from "./time-entry.validation.js";

const FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;

function isMongoDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

function assertValidTimeRange(startedAt: Date, endedAt: Date): void {
  if (endedAt.getTime() <= startedAt.getTime()) {
    throw AppError.validation("Invalid time range.", [
      { field: "endedAt", message: "endedAt must be after startedAt." },
    ]);
  }
  const maxAllowed = Date.now() + FUTURE_CLOCK_SKEW_MS;
  if (startedAt.getTime() > maxAllowed || endedAt.getTime() > maxAllowed) {
    throw AppError.validation("Time entry timestamps cannot be in the future.", [
      { field: "endedAt", message: "Timestamps cannot be in the future." },
    ]);
  }
}

export class TimeEntryService {
  private async getLedTeamUserIds(
    workspaceId: string,
    leadId: string
  ): Promise<Set<string>> {
    const ledTeams = await TeamModel.find(
      { workspaceId, leadId },
      { leadId: 1, memberIds: 1 }
    )
      .lean()
      .exec();

    const allowed = new Set<string>([leadId]);
    for (const team of ledTeams) {
      allowed.add(team.leadId.toString());
      for (const memberId of team.memberIds) {
        allowed.add(memberId.toString());
      }
    }
    return allowed;
  }

  async listTimeEntries(
    workspaceId: string,
    callerId: string,
    callerSubject: RbacSubject,
    query: ListTimeEntriesQueryDto
  ): Promise<{ items: TimeEntryDto[]; meta: PaginationMeta }> {
    const canManageWorkspace = hasPermission(callerSubject, "workspace:manage");
    const canViewTeamTime = hasPermission(callerSubject, "time:view_all");

    let scopedUserId: string | undefined;
    let allowedUserIds: string[] | undefined;

    if (canManageWorkspace) {
      scopedUserId = query.userId;
    } else if (canViewTeamTime) {
      const ledMemberSet = await this.getLedTeamUserIds(workspaceId, callerId);
      if (query.userId) {
        if (!ledMemberSet.has(query.userId)) {
          throw AppError.forbidden(
            "You can only view time entries for yourself and members of teams you lead."
          );
        }
        scopedUserId = query.userId;
      } else {
        allowedUserIds = Array.from(ledMemberSet);
      }
    } else {
      if (query.userId && query.userId !== callerId) {
        throw AppError.forbidden(
          "You can only view your own time entries."
        );
      }
      scopedUserId = callerId;
    }

    const pagination = parsePagination(
      { page: query.page, limit: query.limit },
      20,
      100
    );

    const { items, total } = await timeEntryRepository.listPaginated(
      workspaceId,
      {
        userId: scopedUserId,
        allowedUserIds,
        taskId: query.taskId,
        from: query.from,
        to: query.to,
        billable: query.billable,
      },
      { skip: pagination.skip, limit: pagination.limit }
    );

    return {
      items: items.map((doc) => toTimeEntryDto(doc)),
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async getActiveTimer(
    workspaceId: string,
    userId: string
  ): Promise<TimeEntryDto | null> {
    const active = await timeEntryRepository.findActiveByUser(
      workspaceId,
      userId
    );
    return active ? toTimeEntryDto(active) : null;
  }

  async startTimer(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: StartTimerDto
  ): Promise<TimeEntryDto> {
    const task = await taskRepository.findByIdInWorkspace(
      workspaceId,
      input.taskId
    );
    if (!task) {
      throw AppError.badRequest(
        "Referenced task does not exist in this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const isAssignee = task.assigneeIds.some(
      (id) => id.toString() === actorId
    );
    if (task.assigneeIds.length > 0 && !isAssignee) {
      throw AppError.forbidden(
        "Only users assigned to this task can start its timer."
      );
    }

    if (!isAssignee) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    const existingActive = await timeEntryRepository.findActiveByUser(
      workspaceId,
      actorId
    );
    if (existingActive) {
      throw AppError.conflict(
        "You already have an active timer running in this workspace.",
        ErrorCode.ACTIVE_TIMER_EXISTS
      );
    }

    let created;
    try {
      created = await timeEntryRepository.create({
        workspaceId,
        taskId: input.taskId,
        userId: actorId,
        description: input.description ?? "",
        startedAt: new Date(),
        endedAt: null,
        durationMinutes: 0,
        billable: input.billable ?? true,
      });
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw AppError.conflict(
          "You already have an active timer running in this workspace.",
          ErrorCode.ACTIVE_TIMER_EXISTS
        );
      }
      throw err;
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "TIME_ENTRY_STARTED",
      entityType: "TIME_ENTRY",
      entityId: created._id.toString(),
      summary: `Started timer on ${task.key}: "${task.title}"`,
      metadata: { taskId: task._id.toString() },
    });

    const dto = toTimeEntryDto(created);
    emitToWorkspace(workspaceId, "timer:started", {
      workspaceId,
      timeEntry: dto,
    });
    return dto;
  }

  async stopTimer(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    entryId: string
  ): Promise<TimeEntryDto> {
    const existing = await timeEntryRepository.findByIdInWorkspace(
      workspaceId,
      entryId
    );
    if (!existing) {
      throw AppError.notFound("Time entry not found.");
    }

    if (existing.userId.toString() !== actorId && !canManageWorkspace) {
      throw AppError.forbidden(
        "You do not have permission to stop this timer."
      );
    }

    if (existing.endedAt !== null && existing.endedAt !== undefined) {
      throw AppError.badRequest("This timer has already been stopped.");
    }

    const endedAt = new Date();
    const durationMinutes = calculateDurationMinutes(
      existing.startedAt,
      endedAt
    );

    const updated = await withTransaction(async (session) => {
      const doc = await timeEntryRepository.updateByIdInWorkspace(
        workspaceId,
        entryId,
        {
          $set: {
            endedAt,
            durationMinutes,
          },
        },
        session
      );
      if (!doc) {
        throw AppError.notFound("Time entry not found.");
      }

      await timeEntryRepository.recomputeTaskLoggedMinutes(
        workspaceId,
        existing.taskId.toString(),
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "TIME_ENTRY_STOPPED",
        entityType: "TIME_ENTRY",
        entityId: doc._id.toString(),
        summary: `Stopped timer (${durationMinutes}m)`,
        metadata: {
          taskId: existing.taskId.toString(),
          durationMinutes,
        },
        session,
      });

      return doc;
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toTimeEntryDto(updated);
    const refreshedTask = await taskRepository.findByIdInWorkspace(
      workspaceId,
      existing.taskId.toString()
    );
    emitToWorkspace(workspaceId, "timer:stopped", {
      workspaceId,
      timeEntry: dto,
      taskLoggedMinutes: refreshedTask?.loggedMinutes,
    });
    return dto;
  }

  async createManualEntry(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateManualTimeEntryDto
  ): Promise<TimeEntryDto> {
    const task = await taskRepository.findByIdInWorkspace(
      workspaceId,
      input.taskId
    );
    if (!task) {
      throw AppError.badRequest(
        "Referenced task does not exist in this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const isAssignee = task.assigneeIds.some(
      (id) => id.toString() === actorId
    );
    if (task.assigneeIds.length > 0 && !isAssignee) {
      throw AppError.forbidden(
        "Only users assigned to this task can start its timer."
      );
    }

    if (!isAssignee) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    let startedAt: Date;
    let endedAt: Date;
    let durationMinutes: number;

    if (input.startedAt && input.endedAt) {
      startedAt = input.startedAt;
      endedAt = input.endedAt;
      assertValidTimeRange(startedAt, endedAt);
      durationMinutes = calculateDurationMinutes(startedAt, endedAt);
    } else if (input.durationMinutes !== undefined) {
      durationMinutes = input.durationMinutes;
      if (input.startedAt) {
        startedAt = input.startedAt;
        endedAt = new Date(startedAt.getTime() + durationMinutes * 60000);
      } else {
        endedAt = input.endedAt ?? new Date();
        startedAt = new Date(endedAt.getTime() - durationMinutes * 60000);
      }
      assertValidTimeRange(startedAt, endedAt);
    } else {
      throw AppError.validation("Validation failed.", [
        {
          field: "startedAt",
          message: "Provide both startedAt and endedAt, or durationMinutes.",
        },
      ]);
    }

    const created = await withTransaction(async (session) => {
      const doc = await timeEntryRepository.create(
        {
          workspaceId,
          taskId: input.taskId,
          userId: actorId,
          description: input.description ?? "",
          startedAt,
          endedAt,
          durationMinutes,
          billable: input.billable ?? true,
        },
        session
      );

      await timeEntryRepository.recomputeTaskLoggedMinutes(
        workspaceId,
        input.taskId,
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "TIME_ENTRY_CREATED",
        entityType: "TIME_ENTRY",
        entityId: doc._id.toString(),
        summary: `Logged ${durationMinutes}m on ${task.key}: "${task.title}"`,
        metadata: {
          taskId: task._id.toString(),
          durationMinutes,
        },
        session,
      });

      return doc;
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toTimeEntryDto(created);
    const refreshedTask = await taskRepository.findByIdInWorkspace(
      workspaceId,
      input.taskId
    );
    emitToWorkspace(workspaceId, "time_entry:created", {
      workspaceId,
      timeEntry: dto,
      taskLoggedMinutes: refreshedTask?.loggedMinutes,
    });
    return dto;
  }

  async updateTimeEntry(
    workspaceId: string,
    actorId: string,
    _canManageWorkspace: boolean,
    entryId: string,
    input: UpdateTimeEntryDto,
    isOwner = false
  ): Promise<TimeEntryDto> {
    const existing = await timeEntryRepository.findByIdInWorkspace(
      workspaceId,
      entryId
    );
    if (!existing) {
      throw AppError.notFound("Time entry not found.");
    }

    if (!isOwner) {
      throw AppError.forbidden(
        "Only the workspace owner can edit time entries."
      );
    }

    const setFields: Record<string, unknown> = {};
    if (input.description !== undefined) {
      setFields.description = input.description;
    }
    if (input.billable !== undefined) {
      setFields.billable = input.billable;
    }

    const isRunning =
      existing.endedAt === null || existing.endedAt === undefined;

    if (isRunning) {
      const nextStartedAt = input.startedAt ?? existing.startedAt;
      if (input.startedAt !== undefined) {
        if (nextStartedAt.getTime() > Date.now() + FUTURE_CLOCK_SKEW_MS) {
          throw AppError.validation("startedAt cannot be in the future.", [
            { field: "startedAt", message: "startedAt cannot be in the future." },
          ]);
        }
        setFields.startedAt = nextStartedAt;
      }

      if (input.endedAt !== undefined) {
        assertValidTimeRange(nextStartedAt, input.endedAt);
        setFields.endedAt = input.endedAt;
        setFields.durationMinutes = calculateDurationMinutes(
          nextStartedAt,
          input.endedAt
        );
      } else if (input.durationMinutes !== undefined) {
        const computedEndedAt = new Date(
          nextStartedAt.getTime() + input.durationMinutes * 60000
        );
        assertValidTimeRange(nextStartedAt, computedEndedAt);
        setFields.endedAt = computedEndedAt;
        setFields.durationMinutes = input.durationMinutes;
      }
    } else {
      const nextStartedAt = input.startedAt ?? existing.startedAt;
      const nextEndedAt = input.endedAt ?? existing.endedAt!;

      if (input.startedAt !== undefined || input.endedAt !== undefined) {
        assertValidTimeRange(nextStartedAt, nextEndedAt);
        setFields.startedAt = nextStartedAt;
        setFields.endedAt = nextEndedAt;
        setFields.durationMinutes = calculateDurationMinutes(
          nextStartedAt,
          nextEndedAt
        );
      } else if (input.durationMinutes !== undefined) {
        // Anchor completed entries to existing.endedAt so extending duration
        // slides startedAt backward rather than pushing endedAt into the future.
        const anchoredStartedAt = new Date(
          nextEndedAt.getTime() - input.durationMinutes * 60000
        );
        assertValidTimeRange(anchoredStartedAt, nextEndedAt);
        setFields.startedAt = anchoredStartedAt;
        setFields.endedAt = nextEndedAt;
        setFields.durationMinutes = input.durationMinutes;
      }
    }

    const updated = await withTransaction(async (session) => {
      const doc = await timeEntryRepository.updateByIdInWorkspace(
        workspaceId,
        entryId,
        { $set: setFields },
        session
      );
      if (!doc) {
        throw AppError.notFound("Time entry not found.");
      }

      await timeEntryRepository.recomputeTaskLoggedMinutes(
        workspaceId,
        existing.taskId.toString(),
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "TIME_ENTRY_UPDATED",
        entityType: "TIME_ENTRY",
        entityId: doc._id.toString(),
        summary: `Updated time entry (${doc.durationMinutes}m)`,
        metadata: { taskId: existing.taskId.toString() },
        session,
      });

      return doc;
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toTimeEntryDto(updated);
    const refreshedTask = await taskRepository.findByIdInWorkspace(
      workspaceId,
      existing.taskId.toString()
    );
    emitToWorkspace(workspaceId, "timer:stopped", {
      workspaceId,
      timeEntry: dto,
      taskLoggedMinutes: refreshedTask?.loggedMinutes,
    });
    return dto;
  }

  async deleteTimeEntry(
    workspaceId: string,
    actorId: string,
    _canManageWorkspace: boolean,
    entryId: string,
    isOwner = false
  ): Promise<void> {
    const existing = await timeEntryRepository.findByIdInWorkspace(
      workspaceId,
      entryId
    );
    if (!existing) {
      throw AppError.notFound("Time entry not found.");
    }

    if (!isOwner) {
      throw AppError.forbidden(
        "Only the workspace owner can delete time entries."
      );
    }

    await withTransaction(async (session) => {
      const deleted = await timeEntryRepository.deleteByIdInWorkspace(
        workspaceId,
        entryId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Time entry not found.");
      }

      await timeEntryRepository.recomputeTaskLoggedMinutes(
        workspaceId,
        existing.taskId.toString(),
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "TIME_ENTRY_DELETED",
        entityType: "TIME_ENTRY",
        entityId: deleted._id.toString(),
        summary: `Deleted time entry (${deleted.durationMinutes}m)`,
        metadata: { taskId: existing.taskId.toString() },
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
    const refreshedTask = await taskRepository.findByIdInWorkspace(
      workspaceId,
      existing.taskId.toString()
    );
    emitToWorkspace(workspaceId, "time_entry:deleted", {
      workspaceId,
      entryId,
      taskId: existing.taskId.toString(),
      taskLoggedMinutes: refreshedTask?.loggedMinutes,
    });
  }

  async getTeamWorkload(workspaceId: string): Promise<{
    members: Array<{
      userId: string;
      role: Role;
      user: UserSummaryDto | null;
      assignedTaskCount: number;
      openTaskCount: number;
      completedTaskCount: number;
      totalEstimatedMinutes: number;
      totalLoggedMinutes: number;
      billableMinutes: number;
      activeTimer: {
        entryId: string;
        taskId: string;
        taskKey: string;
        taskTitle: string;
        startedAt: string;
      } | null;
      tasks: Array<{
        id: string;
        key: string;
        title: string;
        priority: string;
        estimatedMinutes: number;
        loggedMinutes: number;
        isDone: boolean;
      }>;
    }>;
    summary: {
      totalMembers: number;
      totalOpenTasks: number;
      totalEstimatedMinutes: number;
      totalLoggedMinutes: number;
      activeTimersCount: number;
    };
  }> {
    const [memberships, activeTasks, statuses, entries] = await Promise.all([
      membershipRepository.findAllActiveInWorkspace(workspaceId),
      TaskModel.find({ workspaceId, isArchived: false })
        .select({
          key: 1,
          title: 1,
          priority: 1,
          statusId: 1,
          assigneeIds: 1,
          estimatedMinutes: 1,
          loggedMinutes: 1,
        })
        .lean()
        .exec(),
      CustomStatusModel.find({ workspaceId })
        .select({ _id: 1, category: 1 })
        .lean()
        .exec(),
      TimeEntryModel.find({ workspaceId })
        .select({
          _id: 1,
          userId: 1,
          taskId: 1,
          startedAt: 1,
          endedAt: 1,
          durationMinutes: 1,
          billable: 1,
        })
        .lean()
        .exec(),
    ]);

    const userIds = memberships.map((m) => m.userId.toString());
    const users = await userRepository.findByIds(userIds);
    const userMap = new Map<string, UserSummaryDto>();
    for (const u of users) {
      const summary = toUserSummary(u);
      userMap.set(summary.id, summary);
    }

    const closedStatusIds = new Set(
      statuses
        .filter((s) => s.category === "DONE" || s.category === "CLOSED")
        .map((s) => s._id.toString())
    );

    const taskById = new Map(
      activeTasks.map((t) => [t._id.toString(), t])
    );

    const loggedByUser = new Map<
      string,
      {
        totalMinutes: number;
        billableMinutes: number;
        activeEntry: (typeof entries)[number] | null;
      }
    >();

    for (const entry of entries) {
      const uid = entry.userId.toString();
      const bucket = loggedByUser.get(uid) ?? {
        totalMinutes: 0,
        billableMinutes: 0,
        activeEntry: null,
      };
      bucket.totalMinutes += entry.durationMinutes ?? 0;
      if (entry.billable) {
        bucket.billableMinutes += entry.durationMinutes ?? 0;
      }
      if (entry.endedAt === null || entry.endedAt === undefined) {
        bucket.activeEntry = entry;
      }
      loggedByUser.set(uid, bucket);
    }

    const tasksByUser = new Map<
      string,
      Array<{
        id: string;
        key: string;
        title: string;
        priority: string;
        estimatedMinutes: number;
        loggedMinutes: number;
        isDone: boolean;
      }>
    >();

    for (const task of activeTasks) {
      const isDone = closedStatusIds.has(task.statusId.toString());
      const item = {
        id: task._id.toString(),
        key: task.key,
        title: task.title,
        priority: task.priority,
        estimatedMinutes: task.estimatedMinutes ?? 0,
        loggedMinutes: task.loggedMinutes ?? 0,
        isDone,
      };
      for (const assigneeObjId of task.assigneeIds) {
        const uid = assigneeObjId.toString();
        const arr = tasksByUser.get(uid) ?? [];
        arr.push(item);
        tasksByUser.set(uid, arr);
      }
    }

    let totalOpenTasks = 0;
    let totalEstimatedMinutes = 0;
    let totalLoggedMinutes = 0;
    let activeTimersCount = 0;

    const memberRows = memberships.map((membership) => {
      const uid = membership.userId.toString();
      const memberTasks = tasksByUser.get(uid) ?? [];
      const openTaskCount = memberTasks.filter((t) => !t.isDone).length;
      const completedTaskCount = memberTasks.length - openTaskCount;
      const memberEstimated = memberTasks.reduce(
        (sum, t) => sum + t.estimatedMinutes,
        0
      );
      const timeStats = loggedByUser.get(uid) ?? {
        totalMinutes: 0,
        billableMinutes: 0,
        activeEntry: null,
      };

      const activeTask = timeStats.activeEntry
        ? taskById.get(timeStats.activeEntry.taskId.toString())
        : undefined;

      const activeTimer = timeStats.activeEntry
        ? {
            entryId: timeStats.activeEntry._id.toString(),
            taskId: timeStats.activeEntry.taskId.toString(),
            taskKey: activeTask?.key ?? "TASK",
            taskTitle: activeTask?.title ?? "Active task",
            startedAt: timeStats.activeEntry.startedAt.toISOString(),
          }
        : null;

      totalOpenTasks += openTaskCount;
      totalEstimatedMinutes += memberEstimated;
      totalLoggedMinutes += timeStats.totalMinutes;
      if (activeTimer) activeTimersCount += 1;

      return {
        userId: uid,
        role: membership.role,
        user: userMap.get(uid) ?? null,
        assignedTaskCount: memberTasks.length,
        openTaskCount,
        completedTaskCount,
        totalEstimatedMinutes: memberEstimated,
        totalLoggedMinutes: timeStats.totalMinutes,
        billableMinutes: timeStats.billableMinutes,
        activeTimer,
        tasks: memberTasks,
      };
    });

    return {
      members: memberRows,
      summary: {
        totalMembers: memberRows.length,
        totalOpenTasks,
        totalEstimatedMinutes,
        totalLoggedMinutes,
        activeTimersCount,
      },
    };
  }
}

export const timeEntryService = new TimeEntryService();
