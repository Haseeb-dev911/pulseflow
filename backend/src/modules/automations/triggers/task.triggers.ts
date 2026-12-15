import { recordActivity } from "../../activity-logs/activity-log.service.js";
import { notifyWorkspaceManagersAction, notifyRecipientsAction } from "../actions/notification.actions.js";
import {
  addTaskCommentAction,
  createSubtaskAction,
  updateTaskTagsAction,
} from "../actions/task.actions.js";
import type { DomainEvent } from "../events/automation-events.js";
import type { AutomationRule } from "../services/automation-engine.service.js";

type TaskCreatedEvent = Extract<DomainEvent, { type: "task.created" }>;
type TaskUpdatedEvent = Extract<DomainEvent, { type: "task.updated" }>;
type TaskCompletedEvent = Extract<DomainEvent, { type: "task.completed" }>;
type CommentCreatedEvent = Extract<DomainEvent, { type: "comment.created" }>;

export const taskRules: readonly AutomationRule[] = [
  {
    id: "task.urgent_unassigned_triage",
    name: "Auto-tag & alert managers for urgent unassigned tasks",
    category: "TASK",
    eventTypes: ["task.created"],
    condition: {
      and: [
        { field: "task.priority", operator: "is", value: "URGENT" },
        { field: "task.assigneeIds", operator: "isEmpty" },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as TaskCreatedEvent;
      return `task.urgent_unassigned_triage:${ev.payload.task.id}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as TaskCreatedEvent).payload.task.id,
    }),
    toConditionContext: (e) => ({
      task: (e as TaskCreatedEvent).payload.task,
    }),
    execute: async (e, nextContext) => {
      const ev = e as TaskCreatedEvent;
      const task = ev.payload.task;
      await updateTaskTagsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        add: ["urgent-triage"],
        automationContext: nextContext,
      });
      const notified = await notifyWorkspaceManagersAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        type: "TASK_ASSIGNED",
        title: `Urgent unassigned task: ${task.key}`,
        message: `${task.key} ("${task.title}") was created with URGENT priority and no assignee.`,
        entityType: "TASK",
        entityId: task.id,
      });
      return ["Added tag urgent-triage", `Notified ${notified} managers`];
    },
  },
  {
    id: "task.priority_escalated_to_urgent",
    name: "Tag & notify watchers when task escalates to URGENT",
    category: "TASK",
    eventTypes: ["task.updated"],
    condition: {
      and: [
        {
          field: "task.priority",
          operator: "changedTo",
          value: "URGENT",
          previousField: "previous.priority",
        },
        { field: "task.statusCategory", operator: "isNot", value: "DONE" },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as TaskUpdatedEvent;
      return `task.priority_escalated_to_urgent:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as TaskUpdatedEvent).payload.task.id,
    }),
    toConditionContext: (e) => {
      const ev = e as TaskUpdatedEvent;
      return {
        task: ev.payload.task,
        previous: ev.payload.previous,
        changedFields: ev.payload.changedFields,
      };
    },
    execute: async (e, nextContext) => {
      const ev = e as TaskUpdatedEvent;
      const task = ev.payload.task;
      await updateTaskTagsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        add: ["escalated"],
        automationContext: nextContext,
      });

      const recipients = [
        task.reporterId,
        ...task.assigneeIds,
        ...task.watcherIds,
      ];
      const notified = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: recipients,
        excludeActor: true,
        type: "TASK_STATUS_CHANGED",
        title: `Priority escalated to URGENT: ${task.key}`,
        message: `${task.key} ("${task.title}") was escalated to URGENT priority.`,
        entityType: "TASK",
        entityId: task.id,
      });

      return ["Added tag escalated", `Notified ${notified} stakeholders`];
    },
  },
  {
    id: "task.review_checklist_bootstrap",
    name: "Create QA review checklist subtask when task enters REVIEW",
    category: "TASK",
    eventTypes: ["task.updated"],
    condition: {
      and: [
        {
          field: "task.statusCategory",
          operator: "changedTo",
          value: "REVIEW",
          previousField: "previous.statusCategory",
        },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as TaskUpdatedEvent;
      return `task.review_checklist_bootstrap:${ev.payload.task.id}:${ev.payload.task.statusId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as TaskUpdatedEvent).payload.task.id,
    }),
    toConditionContext: (e) => {
      const ev = e as TaskUpdatedEvent;
      return {
        task: ev.payload.task,
        previous: ev.payload.previous,
        changedFields: ev.payload.changedFields,
      };
    },
    execute: async (e, nextContext) => {
      const ev = e as TaskUpdatedEvent;
      const task = ev.payload.task;
      await createSubtaskAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        title: "Peer / QA review verification",
        automationContext: nextContext,
      });
      return [`Created review subtask on ${task.key}`];
    },
  },
  {
    id: "task.completed_audit_clear_escalations",
    name: "Clear escalated/blocked/overdue tags when task completes",
    category: "TASK",
    eventTypes: ["task.completed"],
    condition: {
      or: [
        { field: "task.tags", operator: "contains", value: "blocked" },
        { field: "task.tags", operator: "contains", value: "escalated" },
        { field: "task.tags", operator: "contains", value: "overdue" },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as TaskCompletedEvent;
      return `task.completed_clear_tags:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as TaskCompletedEvent).payload.task.id,
    }),
    toConditionContext: (e) => ({
      task: (e as TaskCompletedEvent).payload.task,
    }),
    execute: async (e, nextContext) => {
      const ev = e as TaskCompletedEvent;
      const task = ev.payload.task;
      await updateTaskTagsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        remove: ["blocked", "escalated", "overdue"],
        automationContext: nextContext,
      });
      await recordActivity({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        action: "AUTOMATION_TASK_COMPLETED_CLEANUP",
        entityType: "AUTOMATION",
        entityId: task.id,
        summary: `Automation cleared triage tags after ${task.key} completed`,
      });
      return ["Cleared blocked/escalated/overdue tags"];
    },
  },
  {
    id: "task.comment_blocker_flag",
    name: "Flag task as blocked when comment reports a blocker",
    category: "TASK",
    eventTypes: ["comment.created"],
    condition: {
      and: [
        { field: "entityType", operator: "is", value: "TASK" },
        {
          or: [
            { field: "body", operator: "contains", value: "#blocked" },
            { field: "body", operator: "contains", value: "blocker:" },
          ],
        },
        { field: "task.tags", operator: "notContains", value: "blocked" },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as CommentCreatedEvent;
      return `task.comment_blocker_flag:${ev.payload.commentId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as CommentCreatedEvent).payload.entityId,
    }),
    toConditionContext: (e) => ({
      ...(e as CommentCreatedEvent).payload,
    }),
    execute: async (e, nextContext) => {
      const ev = e as CommentCreatedEvent;
      const task = ev.payload.task;
      if (!task) return ["No task payload attached"];

      await updateTaskTagsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        add: ["blocked"],
        automationContext: nextContext,
      });
      await addTaskCommentAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId: task.id,
        body: "PulseFlow tagged this task as `blocked` and alerted workspace leads.",
        automationContext: nextContext,
      });
      await notifyWorkspaceManagersAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        type: "TASK_COMMENT",
        title: `Blocker flagged on ${task.key}`,
        message: `A blocker was reported in comments on ${task.key} ("${task.title}").`,
        entityType: "TASK",
        entityId: task.id,
      });
      return [`Tagged ${task.key} as blocked and notified managers`];
    },
  },
];
