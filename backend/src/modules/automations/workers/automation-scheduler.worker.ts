import crypto from "node:crypto";
import { logger } from "../../../infrastructure/logging/logger.js";
import { CustomStatusModel, type StatusCategory } from "../../custom-statuses/custom-status.model.js";
import { GoalModel } from "../../goals/goal.model.js";
import { TaskModel } from "../../tasks/task.model.js";
import { WorkspaceModel } from "../../workspaces/workspace.model.js";
import { createRootAutomationContext } from "../events/automation-events.js";
import { domainEventBus } from "../events/domain-event-bus.js";
import { automationEngine } from "../services/automation-engine.service.js";

const DEFAULT_SWEEP_INTERVAL_MS = 5 * 60 * 1000;
const INACTIVE_THRESHOLD_DAYS = 7;

export class AutomationSchedulerWorker {
  private timer: NodeJS.Timeout | null = null;
  private isTickRunning = false;

  start(intervalMs = DEFAULT_SWEEP_INTERVAL_MS): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.runScheduledTick().catch((err) => {
        logger.error(
          { err: err instanceof Error ? err.message : String(err) },
          "Scheduled automation worker tick failed"
        );
      });
    }, intervalMs);
    this.timer.unref();
    logger.info({ intervalMs }, "Automation scheduler worker started");
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      logger.info("Automation scheduler worker stopped");
    }
  }

  async runScheduledTick(nowOverride?: Date): Promise<{
    dueSoonCount: number;
    dueTodayCount: number;
    overdueTaskCount: number;
    inactiveTaskCount: number;
    overdueGoalCount: number;
    retriedCount: number;
  }> {
    if (this.isTickRunning) {
      return {
        dueSoonCount: 0,
        dueTodayCount: 0,
        overdueTaskCount: 0,
        inactiveTaskCount: 0,
        overdueGoalCount: 0,
        retriedCount: 0,
      };
    }

    this.isTickRunning = true;
    const now = nowOverride ?? new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const startOfToday = new Date(`${dayKey}T00:00:00.000Z`);
    const endOfToday = new Date(`${dayKey}T23:59:59.999Z`);
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const inactiveCutoff = new Date(
      now.getTime() - INACTIVE_THRESHOLD_DAYS * 24 * 60 * 60 * 1000
    );

    let dueSoonCount = 0;
    let dueTodayCount = 0;
    let overdueTaskCount = 0;
    let inactiveTaskCount = 0;
    let overdueGoalCount = 0;
    let retriedCount: number;

    try {
      const processedRetries = await automationEngine.processDueRetries();
      retriedCount = processedRetries;

      const [activeWorkspaces, closedStatuses] = await Promise.all([
        WorkspaceModel.find({ isArchived: false }, { _id: 1, ownerId: 1 })
          .lean()
          .exec(),
        CustomStatusModel.find(
          { category: { $in: ["DONE", "CLOSED"] } },
          { _id: 1, category: 1, name: 1 }
        )
          .lean()
          .exec(),
      ]);

      const closedStatusIds = closedStatuses.map((s) => s._id);
      const closedStatusIdSet = new Set(closedStatuses.map((s) => s._id.toString()));
      const ownerByWorkspaceId = new Map(
        activeWorkspaces.map((w) => [w._id.toString(), w.ownerId.toString()])
      );

      if (activeWorkspaces.length === 0) {
        return {
          dueSoonCount,
          dueTodayCount,
          overdueTaskCount,
          inactiveTaskCount,
          overdueGoalCount,
          retriedCount,
        };
      }

      const activeWorkspaceIds = activeWorkspaces.map((w) => w._id);

      const candidateTasks = await TaskModel.find({
        workspaceId: { $in: activeWorkspaceIds },
        isArchived: false,
        statusId: { $nin: closedStatusIds },
        $or: [
          { dueDate: { $ne: null, $lte: in24Hours } },
          { updatedAt: { $lte: inactiveCutoff } },
        ],
      })
        .limit(500)
        .lean()
        .exec();

      for (const task of candidateTasks) {
        const wsId = task.workspaceId.toString();
        const taskId = task._id.toString();
        if (closedStatusIdSet.has(task.statusId.toString())) continue;

        const actorId =
          ownerByWorkspaceId.get(wsId) ?? task.reporterId.toString();
        const snapshot = {
          id: taskId,
          key: task.key,
          workspaceId: wsId,
          spaceId: task.spaceId.toString(),
          folderId: task.folderId ? task.folderId.toString() : null,
          listId: task.listId.toString(),
          title: task.title,
          description: task.description ?? "",
          statusId: task.statusId.toString(),
          statusCategory: "ACTIVE" as StatusCategory,
          priority: task.priority,
          assigneeIds: (task.assigneeIds ?? []).map((id) => id.toString()),
          watcherIds: (task.watcherIds ?? []).map((id) => id.toString()),
          reporterId: task.reporterId.toString(),
          tags: task.tags ?? [],
          dueDate: task.dueDate ? task.dueDate.toISOString() : null,
          startDate: task.startDate ? task.startDate.toISOString() : null,
          estimatedMinutes: task.estimatedMinutes ?? null,
        };

        if (task.dueDate) {
          const dueMs = task.dueDate.getTime();
          if (dueMs < now.getTime()) {
            overdueTaskCount += 1;
            const daysOverdue = Math.max(
              1,
              Math.ceil((now.getTime() - dueMs) / (24 * 60 * 60 * 1000))
            );
            const eventId = `sched:overdue:${taskId}:${dayKey}`;
            await domainEventBus.publishAndWait({
              type: "task.overdue",
              eventId,
              workspaceId: wsId,
              actorId,
              occurredAt: now.toISOString(),
              context: createRootAutomationContext(eventId),
              payload: { task: snapshot, daysOverdue },
            });
          } else {
            if (dueMs >= startOfToday.getTime() && dueMs <= endOfToday.getTime()) {
              dueTodayCount += 1;
              const eventId = `sched:due_today:${taskId}:${dayKey}`;
              await domainEventBus.publishAndWait({
                type: "task.due_today",
                eventId,
                workspaceId: wsId,
                actorId,
                occurredAt: now.toISOString(),
                context: createRootAutomationContext(eventId),
                payload: { task: snapshot },
              });
            }

            if (dueMs <= in24Hours.getTime()) {
              dueSoonCount += 1;
              const hoursUntilDue = Math.max(
                0.5,
                (dueMs - now.getTime()) / (60 * 60 * 1000)
              );
              const eventId = `sched:due_soon:${taskId}:${dayKey}`;
              await domainEventBus.publishAndWait({
                type: "task.due_soon",
                eventId,
                workspaceId: wsId,
                actorId,
                occurredAt: now.toISOString(),
                context: createRootAutomationContext(eventId),
                payload: { task: snapshot, hoursUntilDue },
              });
            }
          }
        }

        if (task.updatedAt && task.updatedAt.getTime() <= inactiveCutoff.getTime()) {
          inactiveTaskCount += 1;
          const inactiveDays = Math.floor(
            (now.getTime() - task.updatedAt.getTime()) / (24 * 60 * 60 * 1000)
          );
          const eventId = `sched:inactive:${taskId}:${dayKey}`;
          await domainEventBus.publishAndWait({
            type: "task.inactive",
            eventId,
            workspaceId: wsId,
            actorId,
            occurredAt: now.toISOString(),
            context: createRootAutomationContext(eventId),
            payload: { task: snapshot, inactiveDays },
          });
        }
      }

      const overdueGoals = await GoalModel.find({
        workspaceId: { $in: activeWorkspaceIds },
        isArchived: false,
        status: { $ne: "COMPLETED" },
        dueDate: { $ne: null, $lt: now },
      })
        .limit(200)
        .lean()
        .exec();

      for (const goal of overdueGoals) {
        if (!goal.dueDate) continue;
        overdueGoalCount += 1;
        const wsId = goal.workspaceId.toString();
        const goalId = goal._id.toString();
        const eventId = `sched:goal_overdue:${goalId}:${dayKey}`;
        await domainEventBus.publishAndWait({
          type: "project.overdue",
          eventId,
          workspaceId: wsId,
          actorId: ownerByWorkspaceId.get(wsId) ?? goal.ownerId.toString(),
          occurredAt: now.toISOString(),
          context: createRootAutomationContext(eventId),
          payload: {
            goalId,
            title: goal.title,
            ownerId: goal.ownerId.toString(),
            dueDate: goal.dueDate.toISOString(),
          },
        });
      }

      for (const ws of activeWorkspaces) {
        const wsId = ws._id.toString();
        const eventId = `sched:digest:${wsId}:${dayKey}`;
        await domainEventBus.publishAndWait({
          type: "schedule.recurring_digest",
          eventId: eventId || crypto.randomUUID(),
          workspaceId: wsId,
          actorId: ws.ownerId.toString(),
          occurredAt: now.toISOString(),
          context: createRootAutomationContext(eventId),
          payload: { periodKey: dayKey },
        });
      }
    } finally {
      this.isTickRunning = false;
    }

    return {
      dueSoonCount,
      dueTodayCount,
      overdueTaskCount,
      inactiveTaskCount,
      overdueGoalCount,
      retriedCount,
    };
  }
}

export const automationSchedulerWorker = new AutomationSchedulerWorker();
