import crypto from "node:crypto";
import mongoose, { type ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { logger } from "../../infrastructure/logging/logger.js";
import {
  emitToUser,
  emitToWorkspace,
} from "../../infrastructure/socket/socket.server.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { customFieldRepository } from "../custom-fields/custom-field.repository.js";
import { customStatusRepository } from "../custom-statuses/custom-status.repository.js";
import { listRepository } from "../lists/list.repository.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { createNotification } from "../notifications/notification.service.js";
import { spaceRepository } from "../spaces/space.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import {
  SubtaskModel,
  toSubtaskDto,
  type SubtaskDto,
} from "../subtasks/subtask.model.js";
import {
  TaskModel,
  toTaskDto,
  type ITaskCustomFieldValue,
  type TaskDocument,
  type TaskDto,
  type TaskPriority,
} from "../tasks/task.model.js";
import { taskRepository } from "../tasks/task.repository.js";
import { UserModel } from "../users/user.model.js";
import {
  addDaysInTimezone,
  computeNextOccurrenceDueDate,
  computeTriggerAtForOccurrence,
  getLocalDateParts,
  hasExceededEndCondition,
  previewUpcomingOccurrenceDates,
  zonedLocalToUtc,
  type RecurrenceGenerationConfig,
  type RecurrenceScheduleConfig,
} from "./recurrence-schedule.util.js";
import {
  toRecurringTaskSeriesDto,
  type ISubtaskTemplate,
  type RecurringTaskSeriesDocument,
  type RecurringTaskSeriesDto,
} from "./recurring-series.model.js";
import { recurringSeriesRepository } from "./recurring-series.repository.js";
import type {
  CalendarPreviewQueryDto,
  CreateRecurringSeriesDto,
  ListRecurringSeriesQueryDto,
  RecurrenceEditScope,
  UpdateRecurringSeriesDto,
} from "./recurring-series.validation.js";

const MAX_CATCHUP_PER_SERIES_PER_TICK = 25;

export interface RecurringCalendarPreviewItem {
  seriesId: string;
  title: string;
  priority: TaskPriority;
  spaceId: string;
  listId: string;
  occurrenceNumber: number;
  dueDate: string;
  startDate?: string;
  assigneeIds: string[];
  strategy: RecurringTaskSeriesDto["generation"]["strategy"];
}

export interface RecurringSeriesDetailDto {
  series: RecurringTaskSeriesDto;
  occurrences: TaskDto[];
  upcomingDates: Array<{
    occurrenceNumber: number;
    dueDate: string;
    triggerAt?: string;
  }>;
}

function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: number; message?: string };
  return e.code === 11000 || (typeof e.message === "string" && e.message.includes("E11000"));
}

function toScheduleConfig(
  schedule: RecurringTaskSeriesDocument["schedule"]
): RecurrenceScheduleConfig {
  return {
    frequency: schedule.frequency,
    customUnit: schedule.customUnit ?? null,
    interval: schedule.interval,
    weekdays: schedule.weekdays ?? [],
    monthlyMode: schedule.monthlyMode,
    daysOfMonth: schedule.daysOfMonth ?? [],
    yearlyMonth: schedule.yearlyMonth ?? null,
    yearlyDay: schedule.yearlyDay ?? null,
    startDate: schedule.startDate,
    timezone: schedule.timezone,
    endType: schedule.endType,
    endDate: schedule.endDate ?? null,
    maxOccurrences: schedule.maxOccurrences ?? null,
  };
}

function toGenerationConfig(
  generation: RecurringTaskSeriesDocument["generation"]
): RecurrenceGenerationConfig {
  return {
    strategy: generation.strategy,
    daysBeforeDue: generation.daysBeforeDue ?? null,
  };
}

export class RecurringTasksService {
  private async emitSpaceAwareRealtime(
    workspaceId: string,
    spaceId: string,
    recipientsHint: { createdById?: string; assigneeIds?: readonly string[] },
    event: string,
    payload: unknown
  ): Promise<void> {
    const space = await spaceRepository.findByIdInWorkspace(workspaceId, spaceId);
    if (!space?.isPrivate) {
      emitToWorkspace(workspaceId, event, payload);
      return;
    }

    const recipients = new Set<string>(
      space.memberIds.map((id) => id.toString())
    );
    if (recipientsHint.createdById) recipients.add(recipientsHint.createdById);
    for (const assigneeId of recipientsHint.assigneeIds ?? []) {
      recipients.add(assigneeId);
    }

    const activeMembers =
      await membershipRepository.findAllActiveInWorkspace(workspaceId);
    for (const m of activeMembers) {
      if (hasPermission(m, "workspace:manage")) {
        recipients.add(m.userId.toString());
      }
    }

    for (const uid of recipients) {
      emitToUser(uid, event, payload);
    }
  }

  private async hydrateTasksDirectly(
    workspaceId: string,
    tasks: readonly TaskDocument[]
  ): Promise<TaskDto[]> {
    if (tasks.length === 0) return [];
    const taskIds = tasks.map((t) => t._id.toString());
    const [subtaskDocs, depDocs] = await Promise.all([
      SubtaskModel.find({ workspaceId, taskId: { $in: taskIds } })
        .sort({ order: 1, createdAt: 1 })
        .exec(),
      taskRepository.findDependenciesByTaskIds(workspaceId, taskIds),
    ]);

    const subtasksByTask = new Map<string, SubtaskDto[]>();
    for (const st of subtaskDocs) {
      const tid = st.taskId.toString();
      const arr = subtasksByTask.get(tid) ?? [];
      arr.push(toSubtaskDto(st));
      subtasksByTask.set(tid, arr);
    }

    const depsByTask = new Map<string, string[]>();
    for (const dep of depDocs) {
      const tid = dep.taskId.toString();
      const arr = depsByTask.get(tid) ?? [];
      arr.push(dep.dependsOnTaskId.toString());
      depsByTask.set(tid, arr);
    }

    return tasks.map((t) => {
      const id = t._id.toString();
      return toTaskDto(t, {
        subtasks: subtasksByTask.get(id) ?? [],
        dependencyTaskIds: depsByTask.get(id) ?? [],
      });
    });
  }

  private async validateActiveWorkspaceUsers(
    workspaceId: string,
    userIds: readonly string[],
    session?: ClientSession
  ): Promise<void> {
    const unique = Array.from(new Set(userIds));
    if (unique.length === 0) return;
    const activeCount = await membershipRepository.countActiveByUserIds(
      workspaceId,
      unique,
      session
    );
    if (activeCount !== unique.length) {
      throw AppError.badRequest(
        "All assignees and watchers must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async validateCustomFieldValues(
    workspaceId: string,
    values: ReadonlyArray<{
      fieldId: string;
      value: string | number | boolean | null;
    }>
  ): Promise<ITaskCustomFieldValue[]> {
    if (values.length === 0) return [];
    const fields = await customFieldRepository.findAllInWorkspace(workspaceId);
    const validIds = new Set(fields.map((f) => f._id.toString()));
    const deduped = new Map<string, ITaskCustomFieldValue>();
    for (const item of values) {
      if (!validIds.has(item.fieldId)) {
        throw AppError.badRequest(
          "One or more custom field IDs do not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      deduped.set(item.fieldId, {
        fieldId: new mongoose.Types.ObjectId(item.fieldId),
        value: item.value,
      });
    }
    return Array.from(deduped.values());
  }

  private async resolveStatusId(
    workspaceId: string,
    listStatusIds: readonly mongoose.Types.ObjectId[],
    requestedStatusId?: string
  ): Promise<string> {
    if (requestedStatusId) {
      const s = await customStatusRepository.findByIdInWorkspace(
        workspaceId,
        requestedStatusId
      );
      if (!s) {
        throw AppError.badRequest(
          "Referenced statusId does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      return s._id.toString();
    }
    if (listStatusIds.length > 0) {
      return listStatusIds[0].toString();
    }
    const all = await customStatusRepository.findAllInWorkspace(workspaceId);
    if (all.length === 0) {
      throw AppError.badRequest("No custom statuses configured in this workspace.");
    }
    const def = all.find((s) => s.isDefault) ?? all[0];
    return def._id.toString();
  }

  async listSeries(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: ListRecurringSeriesQueryDto
  ): Promise<RecurringTaskSeriesDto[]> {
    let visibleSpaceIds: string[];
    if (query.spaceId) {
      await assertSpaceAccess(workspaceId, query.spaceId, userId, canManageWorkspace);
      visibleSpaceIds = [query.spaceId];
    } else {
      visibleSpaceIds = await getVisibleSpaceIds(
        workspaceId,
        userId,
        canManageWorkspace
      );
    }

    const docs = await recurringSeriesRepository.listVisibleInWorkspace(
      workspaceId,
      visibleSpaceIds,
      userId,
      canManageWorkspace,
      {
        spaceId: query.spaceId,
        listId: query.listId,
        status: query.status,
        includeArchived: query.includeArchived,
      }
    );

    return docs.map((d) => toRecurringTaskSeriesDto(d));
  }

  async getSeriesDetail(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    seriesId: string
  ): Promise<RecurringSeriesDetailDto> {
    const series = await recurringSeriesRepository.findByIdInWorkspace(
      workspaceId,
      seriesId
    );
    if (!series || series.isArchived) {
      throw AppError.notFound("Recurring task series not found.");
    }

    const isAssigneeOrCreator =
      series.createdById.toString() === userId ||
      series.template.assigneeIds.some((id) => id.toString() === userId);
    if (!isAssigneeOrCreator) {
      await assertSpaceAccess(
        workspaceId,
        series.spaceId.toString(),
        userId,
        canManageWorkspace
      );
    }

    const occurrenceDocs = await TaskModel.find({
      workspaceId,
      recurrenceSeriesId: series._id,
      isArchived: { $ne: true },
    })
      .sort({ recurrenceOccurrenceNumber: -1, createdAt: -1 })
      .limit(100)
      .exec();

    const occurrences = await this.hydrateTasksDirectly(workspaceId, occurrenceDocs);

    const scheduleCfg = toScheduleConfig(series.schedule);
    const generationCfg = toGenerationConfig(series.generation);
    const upcoming =
      series.status === "ACTIVE" && series.nextDueDate
        ? previewUpcomingOccurrenceDates({
            schedule: scheduleCfg,
            generation: generationCfg,
            startingOccurrenceNumber: series.generatedCount + 1,
            initialNextDueDate: series.nextDueDate,
            count: 8,
          })
        : [];

    return {
      series: toRecurringTaskSeriesDto(series),
      occurrences,
      upcomingDates: upcoming.map((u) => ({
        occurrenceNumber: u.occurrenceNumber,
        dueDate: u.dueDate.toISOString(),
        ...(u.triggerAt ? { triggerAt: u.triggerAt.toISOString() } : {}),
      })),
    };
  }

  async listCalendarPreviews(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: CalendarPreviewQueryDto
  ): Promise<RecurringCalendarPreviewItem[]> {
    let visibleSpaceIds: string[];
    if (query.spaceId) {
      await assertSpaceAccess(workspaceId, query.spaceId, userId, canManageWorkspace);
      visibleSpaceIds = [query.spaceId];
    } else {
      visibleSpaceIds = await getVisibleSpaceIds(
        workspaceId,
        userId,
        canManageWorkspace
      );
    }

    const activeSeries = await recurringSeriesRepository.listVisibleInWorkspace(
      workspaceId,
      visibleSpaceIds,
      userId,
      canManageWorkspace,
      {
        spaceId: query.spaceId,
        listId: query.listId,
        status: "ACTIVE",
        includeArchived: false,
      }
    );

    const fromMs = query.from.getTime();
    const toMs = query.to.getTime();
    const previews: RecurringCalendarPreviewItem[] = [];

    for (const series of activeSeries) {
      if (!series.nextDueDate) continue;
      const scheduleCfg = toScheduleConfig(series.schedule);
      const generationCfg = toGenerationConfig(series.generation);
      const dates = previewUpcomingOccurrenceDates({
        schedule: scheduleCfg,
        generation: generationCfg,
        startingOccurrenceNumber: series.generatedCount + 1,
        initialNextDueDate: series.nextDueDate,
        count: 60,
      });

      for (const item of dates) {
        const dueMs = item.dueDate.getTime();
        if (dueMs > toMs) break;
        if (dueMs < fromMs) continue;

        const durationDays = series.template.durationDays ?? null;
        const startDate =
          durationDays !== null && durationDays > 0
            ? addDaysInTimezone(item.dueDate, -durationDays, series.schedule.timezone)
            : undefined;

        previews.push({
          seriesId: series._id.toString(),
          title: series.template.title,
          priority: series.template.priority,
          spaceId: series.spaceId.toString(),
          listId: series.listId.toString(),
          occurrenceNumber: item.occurrenceNumber,
          dueDate: item.dueDate.toISOString(),
          ...(startDate ? { startDate: startDate.toISOString() } : {}),
          assigneeIds: series.template.assigneeIds.map((id) => id.toString()),
          strategy: series.generation.strategy,
        });
      }
    }

    return previews.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  async createSeries(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canAssignTask: boolean,
    input: CreateRecurringSeriesDto
  ): Promise<{ series: RecurringTaskSeriesDto; initialTask?: TaskDto }> {
    const list = await listRepository.findByIdInWorkspace(workspaceId, input.listId);
    if (!list) {
      throw AppError.badRequest(
        "Referenced list does not exist in this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const derivedSpaceId = list.spaceId.toString();
    const derivedFolderId = list.folderId ? list.folderId.toString() : null;

    if (input.spaceId && input.spaceId !== derivedSpaceId) {
      throw AppError.badRequest(
        "Provided spaceId does not match the target list's space.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
    if (input.folderId !== undefined && input.folderId !== derivedFolderId) {
      throw AppError.badRequest(
        "Provided folderId does not match the target list's folder.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    await assertSpaceAccess(workspaceId, derivedSpaceId, actorId, canManageWorkspace);

    const assigneeIds = Array.from(new Set(input.template.assigneeIds ?? []));
    if (assigneeIds.length > 0 && !canAssignTask) {
      throw AppError.forbidden("You do not have permission to assign tasks.");
    }
    await this.validateActiveWorkspaceUsers(workspaceId, assigneeIds);

    const watcherIds = Array.from(new Set(input.template.watcherIds ?? []));
    await this.validateActiveWorkspaceUsers(workspaceId, watcherIds);

    const statusId = await this.resolveStatusId(
      workspaceId,
      list.statusIds,
      input.template.statusId
    );
    const customFieldValues = await this.validateCustomFieldValues(
      workspaceId,
      input.template.customFieldValues ?? []
    );

    const actorUser = await UserModel.findById(actorId, { timezone: 1 })
      .lean()
      .exec();
    const timezone = input.schedule.timezone || actorUser?.timezone || "UTC";

    let sourceTask: TaskDocument | null = null;
    let derivedSubtaskTemplates: ISubtaskTemplate[] = (
      input.template.subtaskTemplates ?? []
    ).map((st, idx) => ({
      title: st.title,
      assigneeId: st.assigneeId ? new mongoose.Types.ObjectId(st.assigneeId) : null,
      order: st.order ?? idx,
    }));

    if (input.sourceTaskId) {
      sourceTask = await taskRepository.findByIdInWorkspace(
        workspaceId,
        input.sourceTaskId
      );
      if (!sourceTask || sourceTask.isArchived) {
        throw AppError.notFound("Source task not found.");
      }
      if (sourceTask.recurrenceSeriesId) {
        throw AppError.conflict(
          "This task already belongs to a recurring task series."
        );
      }
      if (
        derivedSubtaskTemplates.length === 0 &&
        input.template.copySubtasks !== false
      ) {
        const existingSubtasks = await SubtaskModel.find({
          workspaceId,
          taskId: sourceTask._id,
        })
          .sort({ order: 1, createdAt: 1 })
          .exec();
        derivedSubtaskTemplates = existingSubtasks.map((st, idx) => ({
          title: st.title,
          assigneeId: st.assigneeId ?? null,
          order: st.order ?? idx,
        }));
      }
    }

    const scheduleCfg: RecurrenceScheduleConfig = {
      frequency: input.schedule.frequency,
      customUnit: input.schedule.customUnit ?? null,
      interval: input.schedule.interval,
      weekdays: Array.from(new Set(input.schedule.weekdays ?? [])).sort(),
      monthlyMode: input.schedule.monthlyMode,
      daysOfMonth: Array.from(new Set(input.schedule.daysOfMonth ?? [])).sort(
        (a, b) => a - b
      ),
      yearlyMonth: input.schedule.yearlyMonth ?? null,
      yearlyDay: input.schedule.yearlyDay ?? null,
      startDate: input.schedule.startDate,
      timezone,
      endType: input.schedule.endType,
      endDate: input.schedule.endDate ?? null,
      maxOccurrences: input.schedule.maxOccurrences ?? null,
    };

    const generationCfg: RecurrenceGenerationConfig = {
      strategy: input.generation.strategy,
      daysBeforeDue:
        input.generation.strategy === "BEFORE_DUE_DATE"
          ? input.generation.daysBeforeDue ?? 1
          : null,
    };

    const firstDueDate = computeNextOccurrenceDueDate(
      scheduleCfg,
      scheduleCfg.startDate,
      true
    );
    if (
      !firstDueDate ||
      hasExceededEndCondition(firstDueDate, 1, scheduleCfg)
    ) {
      throw AppError.validation(
        "Recurrence configuration produces zero valid occurrences before its end condition."
      );
    }

    const tags = Array.from(
      new Set((input.template.tags ?? []).map((t) => t.trim()).filter(Boolean))
    );

    const shouldCreateOcc1Now =
      Boolean(sourceTask) || input.createInitialOccurrence !== false;

    const result = await withTransaction(async (session) => {
      let generatedCount = 0;
      let nextDueDate: Date | null = firstDueDate;
      let seriesStatus: "ACTIVE" | "COMPLETED" = "ACTIVE";
      let latestTaskId: mongoose.Types.ObjectId | null = null;
      let initialTaskDoc: TaskDocument | null = null;

      if (shouldCreateOcc1Now) {
        generatedCount = 1;
        const secondDue = computeNextOccurrenceDueDate(
          scheduleCfg,
          firstDueDate,
          false
        );
        if (!secondDue || hasExceededEndCondition(secondDue, 2, scheduleCfg)) {
          nextDueDate = null;
          seriesStatus = "COMPLETED";
        } else {
          nextDueDate = secondDue;
        }
      }

      const nextTriggerAt =
        seriesStatus === "ACTIVE"
          ? computeTriggerAtForOccurrence(nextDueDate, generationCfg, timezone)
          : null;

      const createdSeries = await recurringSeriesRepository.create(
        {
          workspaceId: new mongoose.Types.ObjectId(workspaceId),
          spaceId: new mongoose.Types.ObjectId(derivedSpaceId),
          folderId: derivedFolderId
            ? new mongoose.Types.ObjectId(derivedFolderId)
            : null,
          listId: list._id,
          createdById: new mongoose.Types.ObjectId(actorId),
          latestTaskId: null,
          status: seriesStatus,
          template: {
            title: input.template.title,
            description: input.template.description ?? "",
            statusId: new mongoose.Types.ObjectId(statusId),
            priority: input.template.priority ?? "NORMAL",
            assigneeIds: assigneeIds.map((id) => new mongoose.Types.ObjectId(id)),
            watcherIds: watcherIds.map((id) => new mongoose.Types.ObjectId(id)),
            tags,
            estimatedMinutes: input.template.estimatedMinutes ?? null,
            storyPoints: input.template.storyPoints ?? null,
            durationDays: input.template.durationDays ?? null,
            customFieldValues,
            copySubtasks: input.template.copySubtasks ?? true,
            subtaskTemplates: derivedSubtaskTemplates,
          },
          schedule: {
            frequency: scheduleCfg.frequency,
            customUnit: scheduleCfg.customUnit ?? null,
            interval: scheduleCfg.interval,
            weekdays: scheduleCfg.weekdays ?? [],
            monthlyMode: scheduleCfg.monthlyMode ?? "DAY_OF_MONTH",
            daysOfMonth: scheduleCfg.daysOfMonth ?? [],
            yearlyMonth: scheduleCfg.yearlyMonth ?? null,
            yearlyDay: scheduleCfg.yearlyDay ?? null,
            startDate: scheduleCfg.startDate,
            timezone,
            endType: scheduleCfg.endType,
            endDate: scheduleCfg.endDate ?? null,
            maxOccurrences: scheduleCfg.maxOccurrences ?? null,
          },
          generation: {
            strategy: generationCfg.strategy,
            daysBeforeDue: generationCfg.daysBeforeDue ?? null,
          },
          generatedCount,
          nextDueDate,
          nextTriggerAt,
          lastGeneratedAt: shouldCreateOcc1Now ? new Date() : null,
          upcomingNotifiedOccurrence: 0,
          seriesVersion: 1,
          processingLockUntil: null,
          processingLockId: null,
          isArchived: false,
        },
        session
      );

      if (sourceTask) {
        initialTaskDoc = await taskRepository.updateByIdInWorkspace(
          workspaceId,
          sourceTask._id.toString(),
          {
            $set: {
              recurrenceSeriesId: createdSeries._id,
              recurrenceOccurrenceNumber: 1,
              recurrenceScheduledFor: firstDueDate,
              isRecurrenceDetached: false,
              ...(sourceTask.dueDate ? {} : { dueDate: firstDueDate }),
            },
          },
          session
        );
        latestTaskId = sourceTask._id;
      } else if (shouldCreateOcc1Now) {
        initialTaskDoc = await this.insertOccurrenceTaskInSession({
          workspaceId,
          series: createdSeries,
          occurrenceNumber: 1,
          dueDate: firstDueDate,
          actorId,
          notifyAsScheduled: false,
          session,
        });
        latestTaskId = initialTaskDoc._id;
      }

      if (latestTaskId) {
        await recurringSeriesRepository.updateByIdInWorkspace(
          workspaceId,
          createdSeries._id.toString(),
          { $set: { latestTaskId } },
          session
        );
        createdSeries.latestTaskId = latestTaskId;
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "RECURRING_SERIES_CREATED",
        entityType: "RECURRING_TASK",
        entityId: createdSeries._id.toString(),
        summary: `Configured recurring task "${createdSeries.template.title}" (${createdSeries.schedule.frequency})`,
        metadata: {
          frequency: createdSeries.schedule.frequency,
          strategy: createdSeries.generation.strategy,
          sourceTaskId: sourceTask?._id.toString(),
        },
        session,
      });

      return { series: createdSeries, initialTaskDoc };
    });

    await invalidateWorkspaceCache(workspaceId);

    const seriesDto = toRecurringTaskSeriesDto(result.series);
    let initialTaskDto: TaskDto | undefined;
    if (result.initialTaskDoc) {
      const [hydrated] = await this.hydrateTasksDirectly(workspaceId, [
        result.initialTaskDoc,
      ]);
      initialTaskDto = hydrated;
      await this.emitSpaceAwareRealtime(
        workspaceId,
        hydrated.spaceId,
        { createdById: hydrated.reporterId, assigneeIds: hydrated.assigneeIds },
        sourceTask ? "task:updated" : "task:created",
        { workspaceId, task: hydrated }
      );
    }

    await this.emitSpaceAwareRealtime(
      workspaceId,
      seriesDto.spaceId,
      {
        createdById: seriesDto.createdById,
        assigneeIds: seriesDto.template.assigneeIds,
      },
      "recurrence:created",
      { workspaceId, series: seriesDto }
    );

    return { series: seriesDto, initialTask: initialTaskDto };
  }

  private async insertOccurrenceTaskInSession(params: {
    workspaceId: string;
    series: RecurringTaskSeriesDocument;
    occurrenceNumber: number;
    dueDate: Date;
    actorId: string;
    notifyAsScheduled: boolean;
    session?: ClientSession;
  }): Promise<TaskDocument> {
    const { workspaceId, series, occurrenceNumber, dueDate, actorId, session } =
      params;

    const workspace = await taskRepository.incrementWorkspaceTaskSeq(
      workspaceId,
      session
    );
    if (!workspace) {
      throw AppError.notFound("Workspace not found.");
    }

    const rawPrefix = (
      workspace.logoInitials || generateInitials(workspace.name, 2)
    )
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase();
    const key = `${rawPrefix || "PF"}-${workspace.taskSeq}`;

    const listId = series.listId.toString();
    const order = await taskRepository.countInList(workspaceId, listId, session);

    const durationDays = series.template.durationDays ?? null;
    const startDate =
      durationDays !== null && durationDays > 0
        ? addDaysInTimezone(dueDate, -durationDays, series.schedule.timezone)
        : undefined;

    const task = await taskRepository.create(
      {
        key,
        workspaceId,
        spaceId: series.spaceId.toString(),
        folderId: series.folderId ? series.folderId.toString() : null,
        listId,
        title: series.template.title,
        description: series.template.description ?? "",
        statusId: series.template.statusId.toString(),
        priority: series.template.priority,
        assigneeIds: series.template.assigneeIds.map((id) => id.toString()),
        watcherIds: series.template.watcherIds.map((id) => id.toString()),
        reporterId: actorId,
        tags: series.template.tags ?? [],
        dueDate,
        ...(startDate ? { startDate } : {}),
        ...(series.template.estimatedMinutes !== null &&
        series.template.estimatedMinutes !== undefined
          ? { estimatedMinutes: series.template.estimatedMinutes }
          : {}),
        ...(series.template.storyPoints !== null &&
        series.template.storyPoints !== undefined
          ? { storyPoints: series.template.storyPoints }
          : {}),
        customFieldValues: series.template.customFieldValues ?? [],
        order,
        recurrenceSeriesId: series._id.toString(),
        recurrenceOccurrenceNumber: occurrenceNumber,
        recurrenceScheduledFor: dueDate,
        isRecurrenceDetached: false,
      },
      session
    );

    await taskRepository.incrementListTaskCount(workspaceId, listId, 1, session);

    if (series.template.copySubtasks && series.template.subtaskTemplates.length > 0) {
      await SubtaskModel.insertMany(
        series.template.subtaskTemplates.map((st, idx) => ({
          workspaceId: series.workspaceId,
          taskId: task._id,
          title: st.title,
          completed: false,
          assigneeId: st.assigneeId ?? null,
          dueDate: null,
          order: st.order ?? idx,
        })),
        session ? { session } : {}
      );
    }

    const recipients = new Set<string>(
      series.template.assigneeIds.map((id) => id.toString())
    );
    if (params.notifyAsScheduled) {
      recipients.add(series.createdById.toString());
      for (const w of series.template.watcherIds) {
        recipients.add(w.toString());
      }
    } else {
      recipients.delete(actorId);
    }

    for (const recipientId of recipients) {
      await createNotification({
        workspaceId,
        recipientId,
        actorId,
        type: params.notifyAsScheduled
          ? "TASK_RECURRING_GENERATED"
          : "TASK_ASSIGNED",
        title: params.notifyAsScheduled
          ? "Recurring task generated"
          : "Recurring task assigned to you",
        message: params.notifyAsScheduled
          ? `New recurring occurrence ${task.key}: "${task.title}" (#${occurrenceNumber})`
          : `You were assigned to recurring task ${task.key}: "${task.title}"`,
        entityType: "TASK",
        entityId: task._id.toString(),
        metadata: {
          seriesId: series._id.toString(),
          occurrenceNumber,
        },
        session,
      });
    }

    await recordActivity({
      workspaceId,
      actorId,
      action: "RECURRING_OCCURRENCE_GENERATED",
      entityType: "TASK",
      entityId: task._id.toString(),
      summary: `Generated recurring task ${task.key}: "${task.title}" (occurrence #${occurrenceNumber})`,
      metadata: {
        seriesId: series._id.toString(),
        occurrenceNumber,
        dueDate: dueDate.toISOString(),
      },
      session,
    });

    return task;
  }

  /**
   * Idempotently & concurrency-safely generates the next pending occurrence for a series.
   */
  async generateNextOccurrenceForSeries(
    workspaceId: string,
    seriesId: string,
    options: {
      actorId?: string;
      overrideDueDate?: Date;
      notifyAsScheduled?: boolean;
      now?: Date;
    } = {}
  ): Promise<{ task: TaskDto | null; series: RecurringTaskSeriesDto; created: boolean }> {
    const now = options.now ?? new Date();
    const lockId = crypto.randomUUID();
    const claimed = await recurringSeriesRepository.claimProcessingLease(
      seriesId,
      lockId,
      now
    );
    if (!claimed) {
      const existing = await recurringSeriesRepository.findByIdInWorkspace(
        workspaceId,
        seriesId
      );
      if (!existing) {
        throw AppError.notFound("Recurring task series not found.");
      }
      return {
        task: null,
        series: toRecurringTaskSeriesDto(existing),
        created: false,
      };
    }

    try {
      const scheduleCfg = toScheduleConfig(claimed.schedule);
      const generationCfg = toGenerationConfig(claimed.generation);
      const targetOccurrenceNumber = claimed.generatedCount + 1;
      const targetDueDate =
        options.overrideDueDate ??
        claimed.nextDueDate ??
        computeNextOccurrenceDueDate(scheduleCfg, scheduleCfg.startDate, true);

      if (
        !targetDueDate ||
        hasExceededEndCondition(targetDueDate, targetOccurrenceNumber, scheduleCfg)
      ) {
        const completedSeries = await this.completeSeriesAndNotify(
          workspaceId,
          claimed,
          options.actorId ?? claimed.createdById.toString()
        );
        return {
          task: null,
          series: toRecurringTaskSeriesDto(completedSeries),
          created: false,
        };
      }

      const actorId = options.actorId ?? claimed.createdById.toString();
      let createdTaskDoc: TaskDocument | null = null;
      let wasNewlyCreated = false;
      let updatedSeries: RecurringTaskSeriesDocument = claimed;

      try {
        const txResult = await withTransaction(async (session) => {
          const existingTask = await TaskModel.findOne({
            workspaceId,
            recurrenceSeriesId: claimed._id,
            recurrenceOccurrenceNumber: targetOccurrenceNumber,
          })
            .session(session ?? null)
            .exec();

          const followingDue = computeNextOccurrenceDueDate(
            scheduleCfg,
            targetDueDate,
            false
          );
          const nextNum = targetOccurrenceNumber + 1;
          const reachedEnd =
            !followingDue ||
            hasExceededEndCondition(followingDue, nextNum, scheduleCfg);
          const nextDue = reachedEnd ? null : followingDue;
          const nextStatus = reachedEnd ? "COMPLETED" : "ACTIVE";
          const nextTrigger =
            nextStatus === "ACTIVE"
              ? computeTriggerAtForOccurrence(
                  nextDue,
                  generationCfg,
                  claimed.schedule.timezone
                )
              : null;

          const taskDoc =
            existingTask ??
            (await this.insertOccurrenceTaskInSession({
              workspaceId,
              series: claimed,
              occurrenceNumber: targetOccurrenceNumber,
              dueDate: targetDueDate,
              actorId,
              notifyAsScheduled: options.notifyAsScheduled ?? true,
              session,
            }));

          const savedSeries = await recurringSeriesRepository.updateByIdInWorkspace(
            workspaceId,
            seriesId,
            {
              $set: {
                latestTaskId: taskDoc._id,
                generatedCount: targetOccurrenceNumber,
                nextDueDate: nextDue,
                nextTriggerAt: nextTrigger,
                lastGeneratedAt: now,
                status: nextStatus,
              },
              $inc: { seriesVersion: 1 },
            },
            session
          );

          if (reachedEnd) {
            await this.notifySeriesEnded(workspaceId, claimed, actorId, session);
          }

          return {
            taskDoc,
            wasCreated: !existingTask,
            savedSeries: savedSeries ?? claimed,
          };
        });

        createdTaskDoc = txResult.taskDoc;
        wasNewlyCreated = txResult.wasCreated;
        updatedSeries = txResult.savedSeries;
      } catch (err) {
        if (!isDuplicateKeyError(err)) {
          throw err;
        }
        // Duplicate key race safely resolved: load existing occurrence
        createdTaskDoc = await TaskModel.findOne({
          workspaceId,
          recurrenceSeriesId: claimed._id,
          recurrenceOccurrenceNumber: targetOccurrenceNumber,
        }).exec();
        const reloaded = await recurringSeriesRepository.findByIdInWorkspace(
          workspaceId,
          seriesId
        );
        if (reloaded) updatedSeries = reloaded;
      }

      await invalidateWorkspaceCache(workspaceId);

      let taskDto: TaskDto | null = null;
      if (createdTaskDoc) {
        const [hydrated] = await this.hydrateTasksDirectly(workspaceId, [
          createdTaskDoc,
        ]);
        taskDto = hydrated;
        if (wasNewlyCreated) {
          await this.emitSpaceAwareRealtime(
            workspaceId,
            hydrated.spaceId,
            {
              createdById: hydrated.reporterId,
              assigneeIds: hydrated.assigneeIds,
            },
            "task:created",
            { workspaceId, task: hydrated }
          );
        }
      }

      const seriesDto = toRecurringTaskSeriesDto(updatedSeries);
      await this.emitSpaceAwareRealtime(
        workspaceId,
        seriesDto.spaceId,
        {
          createdById: seriesDto.createdById,
          assigneeIds: seriesDto.template.assigneeIds,
        },
        "recurrence:updated",
        { workspaceId, series: seriesDto }
      );

      return { task: taskDto, series: seriesDto, created: wasNewlyCreated };
    } finally {
      await recurringSeriesRepository.releaseProcessingLease(seriesId, lockId);
    }
  }

  private async completeSeriesAndNotify(
    workspaceId: string,
    series: RecurringTaskSeriesDocument,
    actorId: string
  ): Promise<RecurringTaskSeriesDocument> {
    const updated = await withTransaction(async (session) => {
      const s = await recurringSeriesRepository.updateByIdInWorkspace(
        workspaceId,
        series._id.toString(),
        {
          $set: {
            status: "COMPLETED",
            nextDueDate: null,
            nextTriggerAt: null,
          },
          $inc: { seriesVersion: 1 },
        },
        session
      );
      await this.notifySeriesEnded(workspaceId, series, actorId, session);
      await recordActivity({
        workspaceId,
        actorId,
        action: "RECURRING_SERIES_COMPLETED",
        entityType: "RECURRING_TASK",
        entityId: series._id.toString(),
        summary: `Recurring task "${series.template.title}" reached its end condition`,
        session,
      });
      return s ?? series;
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toRecurringTaskSeriesDto(updated);
    await this.emitSpaceAwareRealtime(
      workspaceId,
      dto.spaceId,
      { createdById: dto.createdById, assigneeIds: dto.template.assigneeIds },
      "recurrence:updated",
      { workspaceId, series: dto }
    );
    return updated;
  }

  private async notifySeriesEnded(
    workspaceId: string,
    series: RecurringTaskSeriesDocument,
    actorId: string,
    session?: ClientSession
  ): Promise<void> {
    const recipients = new Set<string>([
      series.createdById.toString(),
      ...series.template.assigneeIds.map((id) => id.toString()),
    ]);

    for (const recipientId of recipients) {
      await createNotification({
        workspaceId,
        recipientId,
        actorId,
        type: "TASK_RECURRING_ENDED",
        title: "Recurring series ended",
        message: `Recurring task "${series.template.title}" has completed all scheduled occurrences.`,
        entityType: "RECURRING_TASK",
        entityId: series._id.toString(),
        metadata: { seriesId: series._id.toString() },
        session,
      });
    }
  }

  async handleTaskCompleted(
    workspaceId: string,
    taskId: string,
    actorId: string,
    nowOverride?: Date
  ): Promise<TaskDto | null> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task || !task.recurrenceSeriesId) return null;

    const series = await recurringSeriesRepository.findByIdInWorkspace(
      workspaceId,
      task.recurrenceSeriesId.toString()
    );
    if (
      !series ||
      series.isArchived ||
      series.status !== "ACTIVE" ||
      series.generation.strategy !== "WHEN_COMPLETED"
    ) {
      return null;
    }

    // Only generate the next occurrence when the latest generated occurrence completes
    if (
      typeof task.recurrenceOccurrenceNumber === "number" &&
      task.recurrenceOccurrenceNumber < series.generatedCount
    ) {
      return null;
    }

    const now = nowOverride ?? new Date();
    const scheduleCfg = toScheduleConfig(series.schedule);
    const tz = scheduleCfg.timezone;
    const anchorTimeParts = getLocalDateParts(scheduleCfg.startDate, tz);

    let nextDueDate: Date | null;
    const effectiveMode =
      scheduleCfg.frequency === "CUSTOM" ? scheduleCfg.customUnit : scheduleCfg.frequency;

    if (effectiveMode === "DAILY" || effectiveMode === "DAYS") {
      // In ClickUp "When completed", daily custom intervals shift from completion date
      const completionLocal = getLocalDateParts(now, tz);
      const completionAnchor = zonedLocalToUtc(
        {
          year: completionLocal.year,
          month: completionLocal.month,
          day: completionLocal.day,
          hour: anchorTimeParts.hour,
          minute: anchorTimeParts.minute,
          second: anchorTimeParts.second,
        },
        tz
      );
      nextDueDate = addDaysInTimezone(completionAnchor, scheduleCfg.interval, tz);
    } else {
      const ref = new Date(
        Math.max(now.getTime(), (task.recurrenceScheduledFor ?? now).getTime())
      );
      nextDueDate = computeNextOccurrenceDueDate(scheduleCfg, ref, false);
    }

    const res = await this.generateNextOccurrenceForSeries(
      workspaceId,
      series._id.toString(),
      {
        actorId,
        overrideDueDate: nextDueDate ?? undefined,
        notifyAsScheduled: true,
        now,
      }
    );
    return res.task;
  }

  async processDueSchedules(nowOverride?: Date): Promise<{
    processedSeriesCount: number;
    generatedOccurrencesCount: number;
    upcomingNotifiedCount: number;
  }> {
    const now = nowOverride ?? new Date();
    let processedSeriesCount = 0;
    let generatedOccurrencesCount = 0;
    let upcomingNotifiedCount = 0;

    const dueSeriesList = await recurringSeriesRepository.listDueForGeneration(now);
    for (const series of dueSeriesList) {
      processedSeriesCount += 1;
      const workspaceId = series.workspaceId.toString();
      const seriesId = series._id.toString();

      for (let i = 0; i < MAX_CATCHUP_PER_SERIES_PER_TICK; i += 1) {
        const latest = await recurringSeriesRepository.findByIdInWorkspace(
          workspaceId,
          seriesId
        );
        if (
          !latest ||
          latest.isArchived ||
          latest.status !== "ACTIVE" ||
          !latest.nextTriggerAt ||
          latest.nextTriggerAt.getTime() > now.getTime()
        ) {
          break;
        }

        const res = await this.generateNextOccurrenceForSeries(
          workspaceId,
          seriesId,
          {
            actorId: latest.createdById.toString(),
            notifyAsScheduled: true,
            now,
          }
        );
        if (res.created) {
          generatedOccurrencesCount += 1;
        } else {
          break;
        }
      }
    }

    // Upcoming recurrence reminders (next 24h) sent once per occurrence number
    const windowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const upcomingCandidates =
      await recurringSeriesRepository.listUpcomingNotificationCandidates(
        now,
        windowEnd
      );
    for (const series of upcomingCandidates) {
      const targetOcc = series.generatedCount + 1;
      const marked = await recurringSeriesRepository.markUpcomingNotified(
        series._id.toString(),
        targetOcc
      );
      if (!marked || !series.nextDueDate) continue;

      const recipients = new Set<string>([
        series.createdById.toString(),
        ...series.template.assigneeIds.map((id) => id.toString()),
      ]);
      for (const recipientId of recipients) {
        await createNotification({
          workspaceId: series.workspaceId.toString(),
          recipientId,
          actorId: series.createdById.toString(),
          type: "TASK_RECURRING_UPCOMING",
          title: "Upcoming recurring task",
          message: `"${series.template.title}" is scheduled next for ${series.nextDueDate.toISOString().slice(0, 10)}.`,
          entityType: "RECURRING_TASK",
          entityId: series._id.toString(),
          metadata: {
            seriesId: series._id.toString(),
            occurrenceNumber: targetOcc,
            nextDueDate: series.nextDueDate.toISOString(),
          },
        });
      }
      upcomingNotifiedCount += 1;
    }

    if (generatedOccurrencesCount > 0 || upcomingNotifiedCount > 0) {
      logger.info(
        { processedSeriesCount, generatedOccurrencesCount, upcomingNotifiedCount },
        "Recurrence scheduler tick completed"
      );
    }

    return {
      processedSeriesCount,
      generatedOccurrencesCount,
      upcomingNotifiedCount,
    };
  }

  private assertCanModifySeries(
    series: RecurringTaskSeriesDocument,
    actorId: string,
    isOwner: boolean
  ): void {
    const isCreator = series.createdById.toString() === actorId;
    if (!isCreator && !isOwner) {
      throw AppError.forbidden(
        "Only the recurring series creator or workspace owner can modify this series."
      );
    }
  }

  async updateSeries(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canAssignTask: boolean,
    isOwner: boolean,
    seriesId: string,
    input: UpdateRecurringSeriesDto
  ): Promise<{ series: RecurringTaskSeriesDto; updatedTaskCount: number }> {
    const existing = await recurringSeriesRepository.findByIdInWorkspace(
      workspaceId,
      seriesId
    );
    if (!existing || existing.isArchived) {
      throw AppError.notFound("Recurring task series not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );
    this.assertCanModifySeries(existing, actorId, isOwner);

    const editScope: RecurrenceEditScope = input.editScope ?? "ENTIRE_SERIES";
    if (editScope === "THIS_ONLY") {
      if (!input.targetTaskId) {
        throw AppError.validation(
          "targetTaskId is required when editing only a single occurrence."
        );
      }
      const targetTask = await taskRepository.findByIdInWorkspace(
        workspaceId,
        input.targetTaskId
      );
      if (
        !targetTask ||
        targetTask.recurrenceSeriesId?.toString() !== seriesId
      ) {
        throw AppError.notFound("Occurrence task not found in this series.");
      }

      const setFields: Record<string, unknown> = {
        isRecurrenceDetached: true,
      };
      if (input.template?.title !== undefined) setFields.title = input.template.title;
      if (input.template?.description !== undefined) {
        setFields.description = input.template.description;
      }
      if (input.template?.priority !== undefined) {
        setFields.priority = input.template.priority;
      }
      if (input.template?.estimatedMinutes !== undefined) {
        setFields.estimatedMinutes = input.template.estimatedMinutes;
      }
      if (input.template?.storyPoints !== undefined) {
        setFields.storyPoints = input.template.storyPoints;
      }
      if (input.template?.tags !== undefined) {
        setFields.tags = Array.from(
          new Set(input.template.tags.map((t) => t.trim()).filter(Boolean))
        );
      }
      if (input.template?.assigneeIds !== undefined) {
        if (!canAssignTask || !isOwner) {
          throw AppError.forbidden(
            "Only the workspace owner can reassign recurring tasks."
          );
        }
        await this.validateActiveWorkspaceUsers(
          workspaceId,
          input.template.assigneeIds
        );
        setFields.assigneeIds = input.template.assigneeIds;
      }
      if (input.template?.watcherIds !== undefined) {
        await this.validateActiveWorkspaceUsers(
          workspaceId,
          input.template.watcherIds
        );
        setFields.watcherIds = input.template.watcherIds;
      }

      const updatedTask = await taskRepository.updateByIdInWorkspace(
        workspaceId,
        input.targetTaskId,
        { $set: setFields }
      );
      await invalidateWorkspaceCache(workspaceId);
      if (updatedTask) {
        const [hydrated] = await this.hydrateTasksDirectly(workspaceId, [
          updatedTask,
        ]);
        await this.emitSpaceAwareRealtime(
          workspaceId,
          hydrated.spaceId,
          { createdById: hydrated.reporterId, assigneeIds: hydrated.assigneeIds },
          "task:updated",
          { workspaceId, task: hydrated }
        );
      }

      return {
        series: toRecurringTaskSeriesDto(existing),
        updatedTaskCount: 1,
      };
    }

    // Validate template / assignee / customField changes for THIS_AND_FUTURE or ENTIRE_SERIES
    const templatePatch = input.template ?? {};
    const nextAssigneeIds =
      templatePatch.assigneeIds !== undefined
        ? Array.from(new Set(templatePatch.assigneeIds))
        : undefined;
    if (nextAssigneeIds !== undefined) {
      const prevIds = existing.template.assigneeIds.map((id) => id.toString());
      const changed =
        nextAssigneeIds.length !== prevIds.length ||
        nextAssigneeIds.some((id, idx) => prevIds[idx] !== id);
      if (changed && (!canAssignTask || !isOwner)) {
        throw AppError.forbidden(
          "Only the workspace owner can reassign recurring tasks."
        );
      }
      await this.validateActiveWorkspaceUsers(workspaceId, nextAssigneeIds);
    }

    const nextWatcherIds =
      templatePatch.watcherIds !== undefined
        ? Array.from(new Set(templatePatch.watcherIds))
        : undefined;
    if (nextWatcherIds !== undefined) {
      await this.validateActiveWorkspaceUsers(workspaceId, nextWatcherIds);
    }

    let nextStatusId: string | undefined;
    if (templatePatch.statusId !== undefined) {
      const status = await customStatusRepository.findByIdInWorkspace(
        workspaceId,
        templatePatch.statusId
      );
      if (!status) {
        throw AppError.badRequest(
          "Referenced statusId does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      nextStatusId = status._id.toString();
    }

    const nextCustomFields =
      templatePatch.customFieldValues !== undefined
        ? await this.validateCustomFieldValues(
            workspaceId,
            templatePatch.customFieldValues
          )
        : undefined;

    let minOccurrenceNum = 1;
    if (editScope === "THIS_AND_FUTURE" && input.targetTaskId) {
      const targetTask = await taskRepository.findByIdInWorkspace(
        workspaceId,
        input.targetTaskId
      );
      if (
        !targetTask ||
        targetTask.recurrenceSeriesId?.toString() !== seriesId
      ) {
        throw AppError.notFound("Target occurrence task not found in series.");
      }
      minOccurrenceNum = targetTask.recurrenceOccurrenceNumber ?? 1;
    }

    const nextSchedule: RecurrenceScheduleConfig = input.schedule
      ? {
          frequency: input.schedule.frequency,
          customUnit: input.schedule.customUnit ?? null,
          interval: input.schedule.interval,
          weekdays: Array.from(new Set(input.schedule.weekdays ?? [])).sort(),
          monthlyMode: input.schedule.monthlyMode,
          daysOfMonth: Array.from(
            new Set(input.schedule.daysOfMonth ?? [])
          ).sort((a, b) => a - b),
          yearlyMonth: input.schedule.yearlyMonth ?? null,
          yearlyDay: input.schedule.yearlyDay ?? null,
          startDate: input.schedule.startDate,
          timezone: input.schedule.timezone,
          endType: input.schedule.endType,
          endDate: input.schedule.endDate ?? null,
          maxOccurrences: input.schedule.maxOccurrences ?? null,
        }
      : toScheduleConfig(existing.schedule);

    const nextGeneration: RecurrenceGenerationConfig = input.generation
      ? {
          strategy: input.generation.strategy,
          daysBeforeDue:
            input.generation.strategy === "BEFORE_DUE_DATE"
              ? input.generation.daysBeforeDue ?? 1
              : null,
        }
      : toGenerationConfig(existing.generation);

    // Recompute nextDueDate/nextTriggerAt whenever schedule or generation changes
    let recomputedNextDue = existing.nextDueDate ?? null;
    let recomputedNextTrigger = existing.nextTriggerAt ?? null;
    let nextSeriesStatus = existing.status;

    if (input.schedule || input.generation) {
      const anchorRef = existing.lastGeneratedAt
        ? new Date(
            Math.max(
              nextSchedule.startDate.getTime(),
              existing.lastGeneratedAt.getTime()
            )
          )
        : nextSchedule.startDate;
      const candidateDue = computeNextOccurrenceDueDate(
        nextSchedule,
        anchorRef,
        existing.generatedCount === 0
      );
      const nextOccNum = existing.generatedCount + 1;
      if (
        !candidateDue ||
        hasExceededEndCondition(candidateDue, nextOccNum, nextSchedule)
      ) {
        recomputedNextDue = null;
        recomputedNextTrigger = null;
        if (existing.status === "ACTIVE") {
          nextSeriesStatus = "COMPLETED";
        }
      } else {
        recomputedNextDue = candidateDue;
        recomputedNextTrigger = computeTriggerAtForOccurrence(
          candidateDue,
          nextGeneration,
          nextSchedule.timezone
        );
        if (existing.status === "COMPLETED") {
          nextSeriesStatus = "ACTIVE";
        }
      }
    }

    const closedStatuses = await customStatusRepository.findAllInWorkspace(
      workspaceId
    );
    const closedIds = closedStatuses
      .filter((s) => s.category === "DONE" || s.category === "CLOSED")
      .map((s) => s._id);

    const txOut = await withTransaction(async (session) => {
      const seriesSet: Record<string, unknown> = {
        status: nextSeriesStatus,
        nextDueDate: recomputedNextDue,
        nextTriggerAt: recomputedNextTrigger,
      };
      if (templatePatch.title !== undefined) {
        seriesSet["template.title"] = templatePatch.title;
      }
      if (templatePatch.description !== undefined) {
        seriesSet["template.description"] = templatePatch.description;
      }
      if (nextStatusId !== undefined) {
        seriesSet["template.statusId"] = new mongoose.Types.ObjectId(nextStatusId);
      }
      if (templatePatch.priority !== undefined) {
        seriesSet["template.priority"] = templatePatch.priority;
      }
      if (nextAssigneeIds !== undefined) {
        seriesSet["template.assigneeIds"] = nextAssigneeIds.map(
          (id) => new mongoose.Types.ObjectId(id)
        );
      }
      if (nextWatcherIds !== undefined) {
        seriesSet["template.watcherIds"] = nextWatcherIds.map(
          (id) => new mongoose.Types.ObjectId(id)
        );
      }
      if (templatePatch.tags !== undefined) {
        seriesSet["template.tags"] = Array.from(
          new Set(templatePatch.tags.map((t) => t.trim()).filter(Boolean))
        );
      }
      if (templatePatch.estimatedMinutes !== undefined) {
        seriesSet["template.estimatedMinutes"] = templatePatch.estimatedMinutes;
      }
      if (templatePatch.storyPoints !== undefined) {
        seriesSet["template.storyPoints"] = templatePatch.storyPoints;
      }
      if (templatePatch.durationDays !== undefined) {
        seriesSet["template.durationDays"] = templatePatch.durationDays;
      }
      if (nextCustomFields !== undefined) {
        seriesSet["template.customFieldValues"] = nextCustomFields;
      }
      if (templatePatch.copySubtasks !== undefined) {
        seriesSet["template.copySubtasks"] = templatePatch.copySubtasks;
      }
      if (templatePatch.subtaskTemplates !== undefined) {
        seriesSet["template.subtaskTemplates"] = templatePatch.subtaskTemplates.map(
          (st, idx) => ({
            title: st.title,
            assigneeId: st.assigneeId
              ? new mongoose.Types.ObjectId(st.assigneeId)
              : null,
            order: st.order ?? idx,
          })
        );
      }
      if (input.schedule) {
        seriesSet.schedule = {
          frequency: nextSchedule.frequency,
          customUnit: nextSchedule.customUnit ?? null,
          interval: nextSchedule.interval,
          weekdays: nextSchedule.weekdays ?? [],
          monthlyMode: nextSchedule.monthlyMode ?? "DAY_OF_MONTH",
          daysOfMonth: nextSchedule.daysOfMonth ?? [],
          yearlyMonth: nextSchedule.yearlyMonth ?? null,
          yearlyDay: nextSchedule.yearlyDay ?? null,
          startDate: nextSchedule.startDate,
          timezone: nextSchedule.timezone,
          endType: nextSchedule.endType,
          endDate: nextSchedule.endDate ?? null,
          maxOccurrences: nextSchedule.maxOccurrences ?? null,
        };
      }
      if (input.generation) {
        seriesSet.generation = {
          strategy: nextGeneration.strategy,
          daysBeforeDue: nextGeneration.daysBeforeDue ?? null,
        };
      }

      const updatedSeries = await recurringSeriesRepository.updateByIdInWorkspace(
        workspaceId,
        seriesId,
        {
          $set: seriesSet,
          $inc: { seriesVersion: 1 },
        },
        session
      );
      if (!updatedSeries) {
        throw AppError.notFound("Recurring task series not found.");
      }

      // Propagate template fields to open non-detached occurrences
      const taskPatch: Record<string, unknown> = {};
      if (templatePatch.title !== undefined) taskPatch.title = templatePatch.title;
      if (templatePatch.description !== undefined) {
        taskPatch.description = templatePatch.description;
      }
      if (templatePatch.priority !== undefined) {
        taskPatch.priority = templatePatch.priority;
      }
      if (nextAssigneeIds !== undefined) taskPatch.assigneeIds = nextAssigneeIds;
      if (nextWatcherIds !== undefined) taskPatch.watcherIds = nextWatcherIds;
      if (templatePatch.tags !== undefined) {
        taskPatch.tags = Array.from(
          new Set(templatePatch.tags.map((t) => t.trim()).filter(Boolean))
        );
      }
      if (templatePatch.estimatedMinutes !== undefined) {
        taskPatch.estimatedMinutes = templatePatch.estimatedMinutes;
      }
      if (templatePatch.storyPoints !== undefined) {
        taskPatch.storyPoints = templatePatch.storyPoints;
      }
      if (nextCustomFields !== undefined) {
        taskPatch.customFieldValues = nextCustomFields;
      }

      let updatedTaskCount = 0;
      if (Object.keys(taskPatch).length > 0) {
        const occFilter: Record<string, unknown> = {
          workspaceId,
          recurrenceSeriesId: updatedSeries._id,
          isArchived: { $ne: true },
          isRecurrenceDetached: { $ne: true },
          ...(closedIds.length > 0 ? { statusId: { $nin: closedIds } } : {}),
          ...(editScope === "THIS_AND_FUTURE"
            ? { recurrenceOccurrenceNumber: { $gte: minOccurrenceNum } }
            : {}),
        };

        const res = await TaskModel.updateMany(
          occFilter,
          { $set: taskPatch },
          session ? { session } : {}
        ).exec();
        updatedTaskCount = res.modifiedCount ?? 0;
      }

      const finalAssignees = updatedSeries.template.assigneeIds.map((id) =>
        id.toString()
      );
      const notifySet = new Set<string>([
        updatedSeries.createdById.toString(),
        ...finalAssignees,
      ]);
      notifySet.delete(actorId);
      for (const recipientId of notifySet) {
        await createNotification({
          workspaceId,
          recipientId,
          actorId,
          type: "TASK_RECURRING_UPDATED",
          title: "Recurring schedule updated",
          message: `Updated recurring series "${updatedSeries.template.title}" (${editScope.toLowerCase().replaceAll("_", " ")})`,
          entityType: "RECURRING_TASK",
          entityId: seriesId,
          metadata: { seriesId, editScope },
          session,
        });
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "RECURRING_SERIES_UPDATED",
        entityType: "RECURRING_TASK",
        entityId: seriesId,
        summary: `Updated recurring series "${updatedSeries.template.title}" (${editScope})`,
        metadata: { editScope, updatedTaskCount },
        session,
      });

      return { updatedSeries, updatedTaskCount };
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toRecurringTaskSeriesDto(txOut.updatedSeries);
    await this.emitSpaceAwareRealtime(
      workspaceId,
      dto.spaceId,
      { createdById: dto.createdById, assigneeIds: dto.template.assigneeIds },
      "recurrence:updated",
      { workspaceId, series: dto }
    );

    if (txOut.updatedTaskCount > 0) {
      const affectedDocs = await TaskModel.find({
        workspaceId,
        recurrenceSeriesId: txOut.updatedSeries._id,
        isArchived: { $ne: true },
        isRecurrenceDetached: { $ne: true },
      }).exec();
      const hydratedList = await this.hydrateTasksDirectly(
        workspaceId,
        affectedDocs
      );
      for (const t of hydratedList) {
        await this.emitSpaceAwareRealtime(
          workspaceId,
          t.spaceId,
          { createdById: t.reporterId, assigneeIds: t.assigneeIds },
          "task:updated",
          { workspaceId, task: t }
        );
      }
    }

    return { series: dto, updatedTaskCount: txOut.updatedTaskCount };
  }

  /**
   * Called from TaskService.updateTask when user picks THIS_AND_FUTURE or ENTIRE_SERIES
   * while editing an occurrence task directly inside TaskDetailDialog or Calendar.
   */
  async syncSeriesFromTaskEdit(params: {
    workspaceId: string;
    actorId: string;
    canManageWorkspace: boolean;
    canAssignTask: boolean;
    isOwner: boolean;
    taskId: string;
    scope: Exclude<RecurrenceEditScope, "THIS_ONLY">;
    taskChanges: {
      title?: string;
      description?: string;
      priority?: TaskPriority;
      assigneeIds?: string[];
      watcherIds?: string[];
      tags?: string[];
      estimatedMinutes?: number | null;
      storyPoints?: number | null;
      customFieldValues?: Array<{
        fieldId: string;
        value: string | number | boolean | null;
      }>;
    };
  }): Promise<void> {
    const task = await taskRepository.findByIdInWorkspace(
      params.workspaceId,
      params.taskId
    );
    if (!task || !task.recurrenceSeriesId) return;

    await this.updateSeries(
      params.workspaceId,
      params.actorId,
      params.canManageWorkspace,
      params.canAssignTask,
      params.isOwner,
      task.recurrenceSeriesId.toString(),
      {
        editScope: params.scope,
        targetTaskId: params.taskId,
        template: params.taskChanges,
      }
    );
  }

  async pauseSeries(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    isOwner: boolean,
    seriesId: string
  ): Promise<RecurringTaskSeriesDto> {
    return this.changeSeriesStatus(
      workspaceId,
      actorId,
      canManageWorkspace,
      isOwner,
      seriesId,
      "PAUSED",
      "RECURRING_SERIES_PAUSED",
      "Paused"
    );
  }

  async resumeSeries(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    isOwner: boolean,
    seriesId: string
  ): Promise<RecurringTaskSeriesDto> {
    return this.changeSeriesStatus(
      workspaceId,
      actorId,
      canManageWorkspace,
      isOwner,
      seriesId,
      "ACTIVE",
      "RECURRING_SERIES_RESUMED",
      "Resumed"
    );
  }

  async stopSeries(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    isOwner: boolean,
    seriesId: string
  ): Promise<RecurringTaskSeriesDto> {
    return this.changeSeriesStatus(
      workspaceId,
      actorId,
      canManageWorkspace,
      isOwner,
      seriesId,
      "STOPPED",
      "RECURRING_SERIES_STOPPED",
      "Stopped"
    );
  }

  private async changeSeriesStatus(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    isOwner: boolean,
    seriesId: string,
    targetStatus: "ACTIVE" | "PAUSED" | "STOPPED",
    activityAction: string,
    verb: string
  ): Promise<RecurringTaskSeriesDto> {
    const existing = await recurringSeriesRepository.findByIdInWorkspace(
      workspaceId,
      seriesId
    );
    if (!existing || existing.isArchived) {
      throw AppError.notFound("Recurring task series not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );
    this.assertCanModifySeries(existing, actorId, isOwner);

    if (existing.status === "STOPPED" && targetStatus === "ACTIVE") {
      throw AppError.badRequest(
        "Stopped recurring series cannot be resumed. Create a new series instead."
      );
    }

    const setFields: Record<string, unknown> = {
      status: targetStatus,
    };

    if (targetStatus === "STOPPED") {
      setFields.nextDueDate = null;
      setFields.nextTriggerAt = null;
    } else if (targetStatus === "ACTIVE") {
      const scheduleCfg = toScheduleConfig(existing.schedule);
      const generationCfg = toGenerationConfig(existing.generation);
      const now = new Date();
      // When resuming, recompute next valid future/current slot if needed
      let nextDue = existing.nextDueDate ?? null;
      if (!nextDue || nextDue.getTime() < now.getTime()) {
        nextDue = computeNextOccurrenceDueDate(scheduleCfg, now, true);
      }
      const nextOccNum = existing.generatedCount + 1;
      if (
        !nextDue ||
        hasExceededEndCondition(nextDue, nextOccNum, scheduleCfg)
      ) {
        throw AppError.badRequest(
          "Cannot resume series because its end date or max occurrences has already been reached."
        );
      }
      setFields.nextDueDate = nextDue;
      setFields.nextTriggerAt = computeTriggerAtForOccurrence(
        nextDue,
        generationCfg,
        scheduleCfg.timezone
      );
    }

    const updated = await withTransaction(async (session) => {
      const s = await recurringSeriesRepository.updateByIdInWorkspace(
        workspaceId,
        seriesId,
        { $set: setFields, $inc: { seriesVersion: 1 } },
        session
      );
      if (!s) {
        throw AppError.notFound("Recurring task series not found.");
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: activityAction,
        entityType: "RECURRING_TASK",
        entityId: seriesId,
        summary: `${verb} recurring task "${s.template.title}"`,
        session,
      });

      if (targetStatus === "STOPPED") {
        await this.notifySeriesEnded(workspaceId, s, actorId, session);
      }

      return s;
    });

    await invalidateWorkspaceCache(workspaceId);
    const dto = toRecurringTaskSeriesDto(updated);
    await this.emitSpaceAwareRealtime(
      workspaceId,
      dto.spaceId,
      { createdById: dto.createdById, assigneeIds: dto.template.assigneeIds },
      "recurrence:updated",
      { workspaceId, series: dto }
    );
    return dto;
  }

  async deleteSeries(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    isOwner: boolean,
    seriesId: string,
    deleteOccurrences = false
  ): Promise<void> {
    const existing = await recurringSeriesRepository.findByIdInWorkspace(
      workspaceId,
      seriesId
    );
    if (!existing) {
      throw AppError.notFound("Recurring task series not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );
    this.assertCanModifySeries(existing, actorId, isOwner);

    await withTransaction(async (session) => {
      const opts = session ? { session } : undefined;
      if (deleteOccurrences) {
        const linkedTasks = await TaskModel.find({
          workspaceId,
          recurrenceSeriesId: existing._id,
        })
          .session(session ?? null)
          .exec();

        const listDecrements = new Map<string, number>();
        for (const t of linkedTasks) {
          const lid = t.listId.toString();
          listDecrements.set(lid, (listDecrements.get(lid) ?? 0) + 1);
        }

        const taskIds = linkedTasks.map((t) => t._id);
        if (taskIds.length > 0) {
          await TaskModel.deleteMany(
            { workspaceId, _id: { $in: taskIds } },
            opts
          ).exec();
          await SubtaskModel.deleteMany(
            { workspaceId, taskId: { $in: taskIds } },
            opts
          ).exec();
          for (const [lid, count] of listDecrements) {
            await taskRepository.incrementListTaskCount(
              workspaceId,
              lid,
              -count,
              session
            );
          }
        }
      } else {
        // Keep generated occurrences intact as standalone tasks, detaching series link cleanly
        await TaskModel.updateMany(
          { workspaceId, recurrenceSeriesId: existing._id },
          {
            $set: {
              recurrenceSeriesId: null,
              recurrenceOccurrenceNumber: null,
              recurrenceScheduledFor: null,
              isRecurrenceDetached: false,
            },
          },
          opts
        ).exec();
      }

      await recurringSeriesRepository.deleteByIdInWorkspace(
        workspaceId,
        seriesId,
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "RECURRING_SERIES_DELETED",
        entityType: "RECURRING_TASK",
        entityId: seriesId,
        summary: `Deleted recurring series "${existing.template.title}"`,
        metadata: { deleteOccurrences },
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
    await this.emitSpaceAwareRealtime(
      workspaceId,
      existing.spaceId.toString(),
      {
        createdById: existing.createdById.toString(),
        assigneeIds: existing.template.assigneeIds.map((id) => id.toString()),
      },
      "recurrence:deleted",
      { workspaceId, seriesId, deleteOccurrences }
    );
  }
}

export const recurringTasksService = new RecurringTasksService();
