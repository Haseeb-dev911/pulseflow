import { recordActivity } from "../../activity-logs/activity-log.service.js";
import {
  notifyRecipientsAction,
  notifyWorkspaceManagersAction,
} from "../actions/notification.actions.js";
import {
  changeTaskPriorityAction,
  updateTaskTagsAction,
} from "../actions/task.actions.js";
import type { DomainEvent } from "../events/automation-events.js";
import type { AutomationRule } from "../services/automation-engine.service.js";

type DueSoonEvent = Extract<DomainEvent, { type: "task.due_soon" }>;
type DueTodayEvent = Extract<DomainEvent, { type: "task.due_today" }>;
type OverdueEvent = Extract<DomainEvent, { type: "task.overdue" }>;
type InactiveEvent = Extract<DomainEvent, { type: "task.inactive" }>;
type RecurringDigestEvent = Extract<
  DomainEvent,
  { type: "schedule.recurring_digest" }
>;

export const scheduleRules: readonly AutomationRule[] = [
  {
    id: "schedule.task_due_soon_reminder",
    name: "Notify task assignees when due date is within 24 hours",
    category: "SCHEDULED",
    eventTypes: ["task.due_soon"],
    buildIdempotencyKey: (e) => {
      const ev = e as DueSoonEvent;
      const day = ev.occurredAt.slice(0, 10);
      return `schedule.due_soon:${ev.payload.task.id}:${day}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as DueSoonEvent).payload.task.id,
    }),
    toConditionContext: (e) => ({
      ...(e as DueSoonEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as DueSoonEvent;
      const task = ev.payload.task;
      const recipients = [
        ...task.assigneeIds,
        ...task.watcherIds,
        ...(task.assigneeIds.length === 0 ? [task.reporterId] : []),
      ];
      const count = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: recipients,
        excludeActor: false,
        type: "DUE_SOON",
        title: `Due soon: ${task.key}`,
        message: `${task.key} ("${task.title}") is due in approximately ${Math.max(1, Math.round(ev.payload.hoursUntilDue))} hour(s).`,
        entityType: "TASK",
        entityId: task.id,
      });
      return [`Sent due-soon reminder to ${count} recipient(s)`];
    },
  },
  {
    id: "schedule.task_due_today_reminder",
    name: "Notify stakeholders when a task due date arrives today",
    category: "SCHEDULED",
    eventTypes: ["task.due_today"],
    buildIdempotencyKey: (e) => {
      const ev = e as DueTodayEvent;
      const day = ev.occurredAt.slice(0, 10);
      return `schedule.due_today:${ev.payload.task.id}:${day}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as DueTodayEvent).payload.task.id,
    }),
    toConditionContext: (e) => ({
      ...(e as DueTodayEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as DueTodayEvent;
      const task = ev.payload.task;
      const recipients = [
        ...task.assigneeIds,
        task.reporterId,
        ...task.watcherIds,
      ];
      const count = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: recipients,
        excludeActor: false,
        type: "DUE_SOON",
        title: `Due today: ${task.key}`,
        message: `${task.key} ("${task.title}") is due today.`,
        entityType: "TASK",
        entityId: task.id,
      });
      return [`Sent due-today notification to ${count} recipient(s)`];
    },
  },
  {
    id: "schedule.task_overdue_escalation",
    name: "Tag overdue tasks, escalate priority, and alert assignees & managers",
    category: "SCHEDULED",
    eventTypes: ["task.overdue"],
    buildIdempotencyKey: (e) => {
      const ev = e as OverdueEvent;
      const day = ev.occurredAt.slice(0, 10);
      return `schedule.overdue:${ev.payload.task.id}:${day}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as OverdueEvent).payload.task.id,
    }),
    toConditionContext: (e) => ({
      ...(e as OverdueEvent).payload,
    }),
    execute: async (e, nextContext) => {
      const ev = e as OverdueEvent;
      const task = ev.payload.task;

      await updateTaskTagsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        add: ["overdue"],
        automationContext: nextContext,
      });

      if (task.priority === "LOW" || task.priority === "NORMAL") {
        await changeTaskPriorityAction({
          workspaceId: ev.workspaceId,
          actorId: ev.actorId,
          taskId: task.id,
          priority: "HIGH",
          automationContext: nextContext,
        });
      }

      const recipients = [
        ...task.assigneeIds,
        task.reporterId,
        ...task.watcherIds,
      ];
      await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: recipients,
        excludeActor: false,
        type: "DUE_SOON",
        title: `Overdue task: ${task.key}`,
        message: `${task.key} ("${task.title}") is overdue by ${ev.payload.daysOverdue} day(s).`,
        entityType: "TASK",
        entityId: task.id,
        sendEmail: true,
      });
      await notifyWorkspaceManagersAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        type: "DUE_SOON",
        title: `Overdue escalation: ${task.key}`,
        message: `${task.key} ("${task.title}") is overdue (${ev.payload.daysOverdue}d).`,
        entityType: "TASK",
        entityId: task.id,
      });

      return [`Tagged ${task.key} overdue and sent notifications`];
    },
  },
  {
    id: "schedule.task_inactive_nudge",
    name: "Nudge assignees when an active task is inactive for 7+ days",
    category: "SCHEDULED",
    eventTypes: ["task.inactive"],
    condition: {
      field: "inactiveDays",
      operator: "gt",
      value: 6,
    },
    buildIdempotencyKey: (e) => {
      const ev = e as InactiveEvent;
      const weekBucket = ev.occurredAt.slice(0, 10);
      return `schedule.inactive:${ev.payload.task.id}:${weekBucket}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as InactiveEvent).payload.task.id,
    }),
    toConditionContext: (e) => ({
      ...(e as InactiveEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as InactiveEvent;
      const task = ev.payload.task;
      const count = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: [...task.assigneeIds, task.reporterId],
        excludeActor: false,
        type: "DUE_SOON",
        title: `Inactive task check-in: ${task.key}`,
        message: `${task.key} ("${task.title}") has had no activity for ${ev.payload.inactiveDays} days.`,
        entityType: "TASK",
        entityId: task.id,
      });
      return [`Sent inactivity nudge to ${count} recipient(s)`];
    },
  },
  {
    id: "schedule.recurring_digest_audit",
    name: "Record recurring daily automation sweep summary per workspace",
    category: "SCHEDULED",
    eventTypes: ["schedule.recurring_digest"],
    buildIdempotencyKey: (e) => {
      const ev = e as RecurringDigestEvent;
      return `schedule.recurring:${ev.payload.periodKey}`;
    },
    buildEntityRef: (e) => ({
      entityType: "WORKSPACE",
      entityId: e.workspaceId,
    }),
    toConditionContext: (e) => ({
      ...(e as RecurringDigestEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as RecurringDigestEvent;
      await recordActivity({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        action: "AUTOMATION_DAILY_SWEEP",
        entityType: "AUTOMATION",
        entityId: ev.workspaceId,
        summary: `Completed scheduled automation sweep for ${ev.payload.periodKey}`,
      });
      return [`Logged daily sweep for ${ev.payload.periodKey}`];
    },
  },
];
