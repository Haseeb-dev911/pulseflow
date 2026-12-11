import crypto from "node:crypto";
import mongoose from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import {
  ActivityLogModel,
  toActivityLogDto,
} from "../activity-logs/activity-log.model.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { CustomStatusModel } from "../custom-statuses/custom-status.model.js";
import { listRepository } from "../lists/list.repository.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { SpaceModel } from "../spaces/space.model.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { TASK_PRIORITIES, TaskModel } from "../tasks/task.model.js";
import { TimeEntryModel } from "../time-tracking/time-entry.model.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import {
  toDashboardDto,
  type DashboardDocument,
  type DashboardDto,
  type IDashboardWidget,
  type IWidgetConfig,
} from "./dashboard.model.js";
import { dashboardRepository } from "./dashboard.repository.js";
import type {
  CreateDashboardDto,
  CreateWidgetDto,
  UpdateDashboardDto,
  UpdateWidgetDto,
} from "./dashboard.validation.js";

const MAX_WIDGETS_PER_DASHBOARD = 30;

export class DashboardService {
  private assertCanModifyDashboard(
    dashboard: DashboardDocument,
    actorId: string,
    canManageDashboards: boolean
  ): void {
    const isCreator = dashboard.createdById.toString() === actorId;
    if (!canManageDashboards && !isCreator) {
      throw AppError.forbidden(
        "Only the dashboard creator or a manager/admin can modify this dashboard."
      );
    }
  }

  private async validateAndNormalizeWidgetConfig(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    config?: {
      spaceId?: string | null;
      listId?: string | null;
      dateRangeDays?: number | null;
      showCompleted?: boolean;
      metricLabel?: string | null;
    }
  ): Promise<IWidgetConfig> {
    if (!config) return {};

    const normalized: IWidgetConfig = {};

    let resolvedSpaceId: string | undefined;
    if (config.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        config.spaceId,
        actorId,
        canManageWorkspace
      );
      resolvedSpaceId = config.spaceId;
      normalized.spaceId = new mongoose.Types.ObjectId(config.spaceId);
    }

    if (config.listId) {
      const list = await listRepository.findByIdInWorkspace(
        workspaceId,
        config.listId
      );
      if (!list) {
        throw AppError.badRequest(
          "Referenced widget list does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }

      const listSpaceId = list.spaceId.toString();
      if (resolvedSpaceId && resolvedSpaceId !== listSpaceId) {
        throw AppError.badRequest(
          "Widget listId does not belong to the specified spaceId.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }

      await assertSpaceAccess(
        workspaceId,
        listSpaceId,
        actorId,
        canManageWorkspace
      );

      normalized.listId = new mongoose.Types.ObjectId(config.listId);
      if (!normalized.spaceId) {
        normalized.spaceId = list.spaceId;
      }
    }

    if (config.dateRangeDays !== undefined && config.dateRangeDays !== null) {
      normalized.dateRangeDays = config.dateRangeDays;
    }
    if (config.showCompleted !== undefined) {
      normalized.showCompleted = config.showCompleted;
    }
    if (config.metricLabel !== undefined && config.metricLabel !== null) {
      normalized.metricLabel = config.metricLabel;
    }

    return normalized;
  }

  async listDashboards(
    workspaceId: string,
    userId: string
  ): Promise<DashboardDto[]> {
    const docs = await dashboardRepository.findVisibleForUser(
      workspaceId,
      userId
    );
    return docs.map((doc) => toDashboardDto(doc));
  }

  async createDashboard(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateDashboardDto
  ): Promise<DashboardDto> {
    const dashboardId = new mongoose.Types.ObjectId();
    const dashboardIdStr = dashboardId.toString();

    const widgets: IDashboardWidget[] = [];
    for (let idx = 0; idx < (input.widgets ?? []).length; idx += 1) {
      const widgetInput = input.widgets![idx];
      const normalizedConfig = await this.validateAndNormalizeWidgetConfig(
        workspaceId,
        actorId,
        canManageWorkspace,
        widgetInput.config
      );
      widgets.push({
        id: `wdg-${crypto.randomUUID()}`,
        dashboardId: dashboardIdStr,
        title: widgetInput.title,
        type: widgetInput.type,
        layout: widgetInput.layout ?? { colSpan: 2, rowSpan: 1, order: idx },
        config: normalizedConfig,
      });
    }

    const created = await dashboardRepository.create({
      workspaceId,
      name: input.name,
      description: input.description ?? "",
      isShared: input.isShared ?? true,
      isPinned: input.isPinned ?? false,
      createdById: actorId,
      widgets: widgets.map((w) => ({ ...w })),
    });

    // Ensure widget dashboardId matches the persisted document id
    if (created.widgets.length > 0) {
      const persistedId = created._id.toString();
      const syncedWidgets = created.widgets.map((w) => ({
        id: w.id,
        dashboardId: persistedId,
        title: w.title,
        type: w.type,
        layout: w.layout,
        config: w.config,
      }));
      const synced = await dashboardRepository.updateByIdInWorkspace(
        workspaceId,
        persistedId,
        { $set: { widgets: syncedWidgets } }
      );
      if (synced) {
        await invalidateWorkspaceCache(workspaceId);
        await recordActivity({
          workspaceId,
          actorId,
          action: "DASHBOARD_CREATED",
          entityType: "DASHBOARD",
          entityId: synced._id.toString(),
          summary: `Created dashboard "${synced.name}"`,
        });
        return toDashboardDto(synced);
      }
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DASHBOARD_CREATED",
      entityType: "DASHBOARD",
      entityId: created._id.toString(),
      summary: `Created dashboard "${created.name}"`,
    });

    return toDashboardDto(created);
  }

  async updateDashboard(
    workspaceId: string,
    actorId: string,
    canManageDashboards: boolean,
    dashboardId: string,
    input: UpdateDashboardDto
  ): Promise<DashboardDto> {
    const existing = await dashboardRepository.findByIdInWorkspace(
      workspaceId,
      dashboardId
    );
    if (!existing) {
      throw AppError.notFound("Dashboard not found.");
    }

    this.assertCanModifyDashboard(existing, actorId, canManageDashboards);

    const setFields: Record<string, unknown> = {};
    if (input.name !== undefined) setFields.name = input.name;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.isShared !== undefined) setFields.isShared = input.isShared;
    if (input.isPinned !== undefined) setFields.isPinned = input.isPinned;

    const updated = await dashboardRepository.updateByIdInWorkspace(
      workspaceId,
      dashboardId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Dashboard not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DASHBOARD_UPDATED",
      entityType: "DASHBOARD",
      entityId: updated._id.toString(),
      summary: `Updated dashboard "${updated.name}"`,
    });

    return toDashboardDto(updated);
  }

  async deleteDashboard(
    workspaceId: string,
    actorId: string,
    canManageDashboards: boolean,
    dashboardId: string
  ): Promise<void> {
    const existing = await dashboardRepository.findByIdInWorkspace(
      workspaceId,
      dashboardId
    );
    if (!existing) {
      throw AppError.notFound("Dashboard not found.");
    }

    this.assertCanModifyDashboard(existing, actorId, canManageDashboards);

    const deleted = await dashboardRepository.deleteByIdInWorkspace(
      workspaceId,
      dashboardId
    );
    if (!deleted) {
      throw AppError.notFound("Dashboard not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DASHBOARD_DELETED",
      entityType: "DASHBOARD",
      entityId: deleted._id.toString(),
      summary: `Deleted dashboard "${deleted.name}"`,
    });
  }

  async addWidget(
    workspaceId: string,
    actorId: string,
    canManageDashboards: boolean,
    canManageWorkspace: boolean,
    dashboardId: string,
    input: CreateWidgetDto
  ): Promise<DashboardDto> {
    const existing = await dashboardRepository.findByIdInWorkspace(
      workspaceId,
      dashboardId
    );
    if (!existing) {
      throw AppError.notFound("Dashboard not found.");
    }

    this.assertCanModifyDashboard(existing, actorId, canManageDashboards);

    if (existing.widgets.length >= MAX_WIDGETS_PER_DASHBOARD) {
      throw AppError.validation(
        `A dashboard cannot exceed ${MAX_WIDGETS_PER_DASHBOARD} widgets.`,
        [
          {
            field: "widgets",
            message: `Maximum ${MAX_WIDGETS_PER_DASHBOARD} widgets allowed.`,
          },
        ]
      );
    }

    const normalizedConfig = await this.validateAndNormalizeWidgetConfig(
      workspaceId,
      actorId,
      canManageWorkspace,
      input.config
    );

    const newWidget: IDashboardWidget = {
      id: `wdg-${crypto.randomUUID()}`,
      dashboardId: existing._id.toString(),
      title: input.title,
      type: input.type,
      layout: input.layout ?? {
        colSpan: 2,
        rowSpan: 1,
        order: existing.widgets.length,
      },
      config: normalizedConfig,
    };

    const updated = await dashboardRepository.updateByIdInWorkspace(
      workspaceId,
      dashboardId,
      { $push: { widgets: newWidget } }
    );
    if (!updated) {
      throw AppError.notFound("Dashboard not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DASHBOARD_WIDGET_ADDED",
      entityType: "DASHBOARD",
      entityId: updated._id.toString(),
      summary: `Added widget "${newWidget.title}" to dashboard "${updated.name}"`,
      metadata: { widgetId: newWidget.id },
    });

    return toDashboardDto(updated);
  }

  async updateWidget(
    workspaceId: string,
    actorId: string,
    canManageDashboards: boolean,
    canManageWorkspace: boolean,
    dashboardId: string,
    widgetId: string,
    input: UpdateWidgetDto
  ): Promise<DashboardDto> {
    const existing = await dashboardRepository.findByIdInWorkspace(
      workspaceId,
      dashboardId
    );
    if (!existing) {
      throw AppError.notFound("Dashboard not found.");
    }

    this.assertCanModifyDashboard(existing, actorId, canManageDashboards);

    const widgetIndex = existing.widgets.findIndex((w) => w.id === widgetId);
    if (widgetIndex === -1) {
      throw AppError.notFound("Widget not found on this dashboard.");
    }

    const currentWidget = existing.widgets[widgetIndex];

    let nextConfig: IWidgetConfig = currentWidget.config ?? {};
    if (input.config !== undefined) {
      const mergedRaw = {
        spaceId:
          input.config.spaceId === undefined
            ? currentWidget.config?.spaceId?.toString()
            : input.config.spaceId,
        listId:
          input.config.listId === undefined
            ? currentWidget.config?.listId?.toString()
            : input.config.listId,
        dateRangeDays:
          input.config.dateRangeDays === undefined
            ? currentWidget.config?.dateRangeDays
            : input.config.dateRangeDays,
        showCompleted:
          input.config.showCompleted === undefined
            ? currentWidget.config?.showCompleted
            : input.config.showCompleted,
        metricLabel:
          input.config.metricLabel === undefined
            ? currentWidget.config?.metricLabel
            : input.config.metricLabel,
      };
      nextConfig = await this.validateAndNormalizeWidgetConfig(
        workspaceId,
        actorId,
        canManageWorkspace,
        mergedRaw
      );
    }

    const updatedWidget: IDashboardWidget = {
      id: currentWidget.id,
      dashboardId: existing._id.toString(),
      title: input.title ?? currentWidget.title,
      type: input.type ?? currentWidget.type,
      layout: input.layout ?? currentWidget.layout,
      config: nextConfig,
    };

    const nextWidgets = [...existing.widgets];
    nextWidgets[widgetIndex] = updatedWidget;

    const updated = await dashboardRepository.updateByIdInWorkspace(
      workspaceId,
      dashboardId,
      { $set: { widgets: nextWidgets } }
    );
    if (!updated) {
      throw AppError.notFound("Dashboard not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DASHBOARD_WIDGET_UPDATED",
      entityType: "DASHBOARD",
      entityId: updated._id.toString(),
      summary: `Updated widget "${updatedWidget.title}" on dashboard "${updated.name}"`,
      metadata: { widgetId },
    });

    return toDashboardDto(updated);
  }

  async deleteWidget(
    workspaceId: string,
    actorId: string,
    canManageDashboards: boolean,
    dashboardId: string,
    widgetId: string
  ): Promise<DashboardDto> {
    const existing = await dashboardRepository.findByIdInWorkspace(
      workspaceId,
      dashboardId
    );
    if (!existing) {
      throw AppError.notFound("Dashboard not found.");
    }

    this.assertCanModifyDashboard(existing, actorId, canManageDashboards);

    const target = existing.widgets.find((w) => w.id === widgetId);
    if (!target) {
      throw AppError.notFound("Widget not found on this dashboard.");
    }

    const updated = await dashboardRepository.updateByIdInWorkspace(
      workspaceId,
      dashboardId,
      { $pull: { widgets: { id: widgetId } } }
    );
    if (!updated) {
      throw AppError.notFound("Dashboard not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "DASHBOARD_WIDGET_DELETED",
      entityType: "DASHBOARD",
      entityId: updated._id.toString(),
      summary: `Removed widget "${target.title}" from dashboard "${updated.name}"`,
      metadata: { widgetId },
    });

    return toDashboardDto(updated);
  }

  async getDashboardAnalytics(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean
  ) {
    const visibleSpaceIds = await getVisibleSpaceIds(
      workspaceId,
      userId,
      canManageWorkspace
    );

    const taskFilter =
      visibleSpaceIds.length > 0
        ? {
            workspaceId,
            isArchived: false,
            $or: [
              { spaceId: { $in: visibleSpaceIds } },
              { assigneeIds: userId },
              { reporterId: userId },
            ],
          }
        : {
            workspaceId,
            isArchived: false,
            $or: [{ assigneeIds: userId }, { reporterId: userId }],
          };

    const [
      tasks,
      statuses,
      spaces,
      memberships,
      timeEntries,
      activityDocs,
    ] = await Promise.all([
      TaskModel.find(taskFilter)
        .select({
          _id: 1,
          spaceId: 1,
          statusId: 1,
          priority: 1,
          assigneeIds: 1,
          dueDate: 1,
          estimatedMinutes: 1,
          loggedMinutes: 1,
          createdAt: 1,
          updatedAt: 1,
        })
        .lean()
        .exec(),
      CustomStatusModel.find({ workspaceId }).sort({ order: 1 }).lean().exec(),
      SpaceModel.find({
        workspaceId,
        isArchived: false,
        _id: { $in: visibleSpaceIds },
      })
        .select({ _id: 1, name: 1, color: 1 })
        .lean()
        .exec(),
      membershipRepository.findAllActiveInWorkspace(workspaceId),
      TimeEntryModel.find({ workspaceId })
        .select({ userId: 1, durationMinutes: 1, endedAt: 1 })
        .lean()
        .exec(),
      ActivityLogModel.find({ workspaceId })
        .sort({ createdAt: -1 })
        .limit(12)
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

    const nowMs = Date.now();
    const soonThresholdMs = nowMs + 3 * 24 * 60 * 60 * 1000;

    let completedTasks = 0;
    let overdueTasks = 0;
    let dueSoonTasks = 0;
    let unassignedTasks = 0;
    let totalEstimatedMinutes = 0;

    const statusCountMap = new Map<string, number>();
    const priorityCountMap = new Map<string, number>();
    const spaceStatsMap = new Map<
      string,
      { totalTasks: number; completedTasks: number }
    >();
    const memberStatsMap = new Map<
      string,
      {
        openTasks: number;
        completedTasks: number;
        estimatedMinutes: number;
        loggedMinutes: number;
      }
    >();

    for (const m of memberships) {
      memberStatsMap.set(m.userId.toString(), {
        openTasks: 0,
        completedTasks: 0,
        estimatedMinutes: 0,
        loggedMinutes: 0,
      });
    }

    let totalLoggedMinutes = 0;
    let activeTimersCount = 0;
    for (const entry of timeEntries) {
      const uid = entry.userId.toString();
      const mins = entry.durationMinutes ?? 0;
      totalLoggedMinutes += mins;
      if (entry.endedAt === null || entry.endedAt === undefined) {
        activeTimersCount += 1;
      }
      const memberBucket = memberStatsMap.get(uid);
      if (memberBucket) {
        memberBucket.loggedMinutes += mins;
      }
    }

    // 7-day velocity buckets
    const dayBuckets: Array<{
      date: string;
      label: string;
      startMs: number;
      endMs: number;
      created: number;
      completed: number;
    }> = [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(todayStart.getTime() - offset * 24 * 60 * 60 * 1000);
      const nextMs = d.getTime() + 24 * 60 * 60 * 1000;
      dayBuckets.push({
        date: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString("en-US", { weekday: "short" }),
        startMs: d.getTime(),
        endMs: nextMs,
        created: 0,
        completed: 0,
      });
    }

    for (const task of tasks) {
      const sid = task.statusId.toString();
      const isDone = closedStatusIds.has(sid);
      if (isDone) completedTasks += 1;

      if (task.dueDate && !isDone) {
        const dueMs = new Date(task.dueDate).getTime();
        if (dueMs < nowMs) overdueTasks += 1;
        else if (dueMs <= soonThresholdMs) dueSoonTasks += 1;
      }

      if (task.assigneeIds.length === 0) {
        unassignedTasks += 1;
      }

      const est = task.estimatedMinutes ?? 0;
      totalEstimatedMinutes += est;

      statusCountMap.set(sid, (statusCountMap.get(sid) ?? 0) + 1);
      priorityCountMap.set(
        task.priority,
        (priorityCountMap.get(task.priority) ?? 0) + 1
      );

      const spId = task.spaceId.toString();
      const spStats = spaceStatsMap.get(spId) ?? {
        totalTasks: 0,
        completedTasks: 0,
      };
      spStats.totalTasks += 1;
      if (isDone) spStats.completedTasks += 1;
      spaceStatsMap.set(spId, spStats);

      for (const assigneeObjId of task.assigneeIds) {
        const uid = assigneeObjId.toString();
        const mBucket = memberStatsMap.get(uid);
        if (mBucket) {
          if (isDone) mBucket.completedTasks += 1;
          else mBucket.openTasks += 1;
          mBucket.estimatedMinutes += est;
        }
      }

      const createdMs = new Date(task.createdAt).getTime();
      const updatedMs = new Date(task.updatedAt).getTime();
      for (const bucket of dayBuckets) {
        if (createdMs >= bucket.startMs && createdMs < bucket.endMs) {
          bucket.created += 1;
        }
        if (isDone && updatedMs >= bucket.startMs && updatedMs < bucket.endMs) {
          bucket.completed += 1;
        }
      }
    }

    const totalTasks = tasks.length;
    const openTasks = totalTasks - completedTasks;
    const completionRate =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      kpi: {
        totalTasks,
        openTasks,
        completedTasks,
        overdueTasks,
        dueSoonTasks,
        unassignedTasks,
        completionRate,
        totalEstimatedMinutes,
        totalLoggedMinutes,
        activeTimersCount,
      },
      statusBreakdown: statuses.map((s) => ({
        statusId: s._id.toString(),
        name: s.name,
        color: s.color,
        category: s.category,
        count: statusCountMap.get(s._id.toString()) ?? 0,
      })),
      priorityBreakdown: TASK_PRIORITIES.map((priority) => ({
        priority,
        count: priorityCountMap.get(priority) ?? 0,
      })),
      spaceBreakdown: spaces.map((sp) => {
        const stats = spaceStatsMap.get(sp._id.toString()) ?? {
          totalTasks: 0,
          completedTasks: 0,
        };
        return {
          spaceId: sp._id.toString(),
          name: sp.name,
          color: sp.color,
          totalTasks: stats.totalTasks,
          completedTasks: stats.completedTasks,
          openTasks: stats.totalTasks - stats.completedTasks,
        };
      }),
      workloadByMember: memberships
        .map((m) => {
          const uid = m.userId.toString();
          const u = userMap.get(uid);
          const stats = memberStatsMap.get(uid) ?? {
            openTasks: 0,
            completedTasks: 0,
            estimatedMinutes: 0,
            loggedMinutes: 0,
          };
          return {
            userId: uid,
            name: u?.name ?? "Workspace Member",
            initials: u?.initials ?? "PF",
            avatarColor: u?.avatarColor ?? "#6366F1",
            ...stats,
          };
        })
        .sort(
          (a, b) =>
            b.openTasks +
            b.completedTasks -
            (a.openTasks + a.completedTasks)
        ),
      velocityLast7Days: dayBuckets.map(
        ({ date, label, created, completed }) => ({
          date,
          label,
          created,
          completed,
        })
      ),
      recentActivity: activityDocs.map((doc) => toActivityLogDto(doc)),
    };
  }
}

export const dashboardService = new DashboardService();
