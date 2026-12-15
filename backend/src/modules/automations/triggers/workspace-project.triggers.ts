import { recordActivity } from "../../activity-logs/activity-log.service.js";
import {
  notifyRecipientsAction,
  notifyWorkspaceManagersAction,
} from "../actions/notification.actions.js";
import type { DomainEvent } from "../events/automation-events.js";
import type { AutomationRule } from "../services/automation-engine.service.js";

type WorkspaceCreatedEvent = Extract<DomainEvent, { type: "workspace.created" }>;
type SpaceCreatedEvent = Extract<DomainEvent, { type: "space.created" }>;
type FolderCreatedEvent = Extract<DomainEvent, { type: "folder.created" }>;
type ListCreatedEvent = Extract<DomainEvent, { type: "list.created" }>;
type ProjectStatusChangedEvent = Extract<
  DomainEvent,
  { type: "project.status_changed" }
>;
type MilestoneCompletedEvent = Extract<
  DomainEvent,
  { type: "milestone.completed" }
>;
type ProjectOverdueEvent = Extract<DomainEvent, { type: "project.overdue" }>;

export const workspaceProjectRules: readonly AutomationRule[] = [
  {
    id: "workspace.welcome_onboarding_notification",
    name: "Send welcome notification when a new workspace is created",
    category: "WORKSPACE_PROJECT",
    eventTypes: ["workspace.created"],
    buildIdempotencyKey: (e) => {
      const ev = e as WorkspaceCreatedEvent;
      return `workspace.welcome:${ev.workspaceId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "WORKSPACE",
      entityId: e.workspaceId,
    }),
    toConditionContext: (e) => ({
      ...(e as WorkspaceCreatedEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as WorkspaceCreatedEvent;
      await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: [ev.payload.ownerId],
        excludeActor: false,
        type: "WORKSPACE_INVITE",
        title: `Welcome to ${ev.payload.workspaceName}`,
        message: `Your workspace "${ev.payload.workspaceName}" is ready with a starter Space, List, and workflow automations enabled.`,
        entityType: "WORKSPACE",
        entityId: ev.workspaceId,
      });
      return [`Sent workspace welcome notification to owner ${ev.payload.ownerId}`];
    },
  },
  {
    id: "workspace.hierarchy_created_audit",
    name: "Audit space, folder, and list structure provisioning",
    category: "WORKSPACE_PROJECT",
    eventTypes: ["space.created", "folder.created", "list.created"],
    buildIdempotencyKey: (e) => {
      if (e.type === "space.created") {
        return `hierarchy.space:${(e as SpaceCreatedEvent).payload.spaceId}`;
      }
      if (e.type === "folder.created") {
        return `hierarchy.folder:${(e as FolderCreatedEvent).payload.folderId}`;
      }
      return `hierarchy.list:${(e as ListCreatedEvent).payload.listId}`;
    },
    buildEntityRef: (e) => {
      if (e.type === "space.created") {
        return {
          entityType: "SPACE",
          entityId: (e as SpaceCreatedEvent).payload.spaceId,
        };
      }
      if (e.type === "folder.created") {
        return {
          entityType: "FOLDER",
          entityId: (e as FolderCreatedEvent).payload.folderId,
        };
      }
      return {
        entityType: "LIST",
        entityId: (e as ListCreatedEvent).payload.listId,
      };
    },
    toConditionContext: (e) => ({
      ...(e.payload as Record<string, unknown>),
      eventType: e.type,
    }),
    execute: async (e) => {
      const label =
        e.type === "space.created"
          ? `Space "${(e as SpaceCreatedEvent).payload.name}"`
          : e.type === "folder.created"
            ? `Folder "${(e as FolderCreatedEvent).payload.name}"`
            : `List "${(e as ListCreatedEvent).payload.name}"`;
      const entityId =
        e.type === "space.created"
          ? (e as SpaceCreatedEvent).payload.spaceId
          : e.type === "folder.created"
            ? (e as FolderCreatedEvent).payload.folderId
            : (e as ListCreatedEvent).payload.listId;

      await recordActivity({
        workspaceId: e.workspaceId,
        actorId: e.actorId,
        action: "AUTOMATION_HIERARCHY_PROVISIONED",
        entityType: "AUTOMATION",
        entityId,
        summary: `Automation registered ${label}`,
      });
      return [`Recorded provisioning audit for ${label}`];
    },
  },
  {
    id: "project.goal_status_at_risk_alert",
    name: "Alert workspace managers when a project goal turns AT_RISK or BEHIND",
    category: "WORKSPACE_PROJECT",
    eventTypes: ["project.status_changed"],
    condition: {
      or: [
        {
          field: "nextStatus",
          operator: "changedTo",
          value: "AT_RISK",
          previousField: "previousStatus",
        },
        {
          field: "nextStatus",
          operator: "changedTo",
          value: "BEHIND",
          previousField: "previousStatus",
        },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as ProjectStatusChangedEvent;
      return `project.goal_risk:${ev.payload.goalId}:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "GOAL",
      entityId: (e as ProjectStatusChangedEvent).payload.goalId,
    }),
    toConditionContext: (e) => ({
      ...(e as ProjectStatusChangedEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as ProjectStatusChangedEvent;
      const notified = await notifyWorkspaceManagersAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        type: "GOAL_UPDATE",
        title: `Goal status ${ev.payload.nextStatus}: ${ev.payload.title}`,
        message: `Goal "${ev.payload.title}" moved from ${ev.payload.previousStatus} to ${ev.payload.nextStatus} (${ev.payload.progressPercent}% complete).`,
        entityType: "GOAL",
        entityId: ev.payload.goalId,
      });
      return [`Notified ${notified} managers for goal ${ev.payload.nextStatus}`];
    },
  },
  {
    id: "project.milestone_completed_celebration",
    name: "Notify goal owner and managers when milestone goal completes",
    category: "WORKSPACE_PROJECT",
    eventTypes: ["milestone.completed"],
    buildIdempotencyKey: (e) => {
      const ev = e as MilestoneCompletedEvent;
      return `project.milestone_completed:${ev.payload.goalId}:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "GOAL",
      entityId: (e as MilestoneCompletedEvent).payload.goalId,
    }),
    toConditionContext: (e) => ({
      ...(e as MilestoneCompletedEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as MilestoneCompletedEvent;
      const notified = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: [ev.payload.ownerId],
        excludeActor: false,
        type: "GOAL_UPDATE",
        title: `Milestone completed: ${ev.payload.title}`,
        message: `Goal "${ev.payload.title}" reached 100% completion.`,
        entityType: "GOAL",
        entityId: ev.payload.goalId,
      });
      return [`Sent milestone completion notification (${notified})`];
    },
  },
  {
    id: "project.goal_overdue_alert",
    name: "Alert goal owner when a project goal passes due date",
    category: "WORKSPACE_PROJECT",
    eventTypes: ["project.overdue"],
    buildIdempotencyKey: (e) => {
      const ev = e as ProjectOverdueEvent;
      const day = ev.occurredAt.slice(0, 10);
      return `project.overdue:${ev.payload.goalId}:${day}`;
    },
    buildEntityRef: (e) => ({
      entityType: "GOAL",
      entityId: (e as ProjectOverdueEvent).payload.goalId,
    }),
    toConditionContext: (e) => ({
      ...(e as ProjectOverdueEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as ProjectOverdueEvent;
      const notified = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        recipientIds: [ev.payload.ownerId],
        excludeActor: false,
        type: "GOAL_UPDATE",
        title: `Goal overdue: ${ev.payload.title}`,
        message: `Goal "${ev.payload.title}" passed its target date (${ev.payload.dueDate.slice(0, 10)}).`,
        entityType: "GOAL",
        entityId: ev.payload.goalId,
        sendEmail: true,
      });
      return [`Sent overdue alert for goal ${ev.payload.goalId} (${notified})`];
    },
  },
];
