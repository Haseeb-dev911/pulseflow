import { recordActivity } from "../../activity-logs/activity-log.service.js";
import { notifyRecipientsAction } from "../actions/notification.actions.js";
import { addTaskCommentAction } from "../actions/task.actions.js";
import type { DomainEvent } from "../events/automation-events.js";
import type { AutomationRule } from "../services/automation-engine.service.js";

type ChatMessageEvent = Extract<DomainEvent, { type: "chat.message_received" }>;
type MentionCreatedEvent = Extract<DomainEvent, { type: "mention.created" }>;
type EmailReceivedEvent = Extract<DomainEvent, { type: "email.received" }>;
type EmailLinkedEvent = Extract<DomainEvent, { type: "email.linked" }>;

export const communicationRules: readonly AutomationRule[] = [
  {
    id: "communication.chat_urgent_escalation",
    name: "Alert recipients when a direct chat message flags #urgent or #blocker",
    category: "COMMUNICATION",
    eventTypes: ["chat.message_received"],
    condition: {
      or: [
        { field: "content", operator: "contains", value: "#urgent" },
        { field: "content", operator: "contains", value: "#blocker" },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as ChatMessageEvent;
      return `comm.chat_urgent:${ev.payload.messageId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "WORKSPACE",
      entityId: (e as ChatMessageEvent).payload.roomId,
    }),
    toConditionContext: (e) => ({
      ...(e as ChatMessageEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as ChatMessageEvent;
      const recipients = ev.payload.participantIds.filter(
        (id) => id !== ev.payload.senderId
      );
      const count = await notifyRecipientsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.payload.senderId,
        recipientIds: recipients,
        excludeActor: true,
        type: "MENTION",
        title: "Urgent workspace message",
        message: ev.payload.content.slice(0, 180),
        entityType: "WORKSPACE",
        entityId: ev.workspaceId,
      });
      return [`Escalated urgent chat message to ${count} participant(s)`];
    },
  },
  {
    id: "communication.mention_audit",
    name: "Audit cross-entity mentions in comments",
    category: "COMMUNICATION",
    eventTypes: ["mention.created"],
    condition: {
      field: "mentionedUserIds",
      operator: "isNotEmpty",
    },
    buildIdempotencyKey: (e) => {
      const ev = e as MentionCreatedEvent;
      return `comm.mention_audit:${ev.payload.commentId}`;
    },
    buildEntityRef: (e) => ({
      entityType: (e as MentionCreatedEvent).payload.entityType,
      entityId: (e as MentionCreatedEvent).payload.entityId,
    }),
    toConditionContext: (e) => ({
      ...(e as MentionCreatedEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as MentionCreatedEvent;
      await recordActivity({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        action: "AUTOMATION_MENTION_ROUTED",
        entityType: "AUTOMATION",
        entityId: ev.payload.entityId,
        summary: `Mention automation tracked ${ev.payload.mentionedUserIds.length} mention(s) on ${ev.payload.entityType}`,
      });
      return [`Recorded mention audit for ${ev.payload.mentionedUserIds.length} user(s)`];
    },
  },
  {
    id: "communication.inbound_email_linked_handler",
    name: "Add context comment when an inbound email is linked to a task",
    category: "COMMUNICATION",
    eventTypes: ["email.received", "email.linked"],
    condition: {
      or: [
        { field: "linkedTaskId", operator: "isNotEmpty" },
        { field: "taskId", operator: "isNotEmpty" },
      ],
    },
    buildIdempotencyKey: (e) => {
      const messageId =
        e.type === "email.received"
          ? (e as EmailReceivedEvent).payload.messageId
          : (e as EmailLinkedEvent).payload.messageId;
      return `comm.email_linked:${e.type}:${messageId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId:
        e.type === "email.received"
          ? ((e as EmailReceivedEvent).payload.linkedTaskId ?? e.workspaceId)
          : (e as EmailLinkedEvent).payload.taskId,
    }),
    toConditionContext: (e) => ({
      ...(e.payload as Record<string, unknown>),
    }),
    execute: async (e, nextContext) => {
      const taskId =
        e.type === "email.received"
          ? (e as EmailReceivedEvent).payload.linkedTaskId
          : (e as EmailLinkedEvent).payload.taskId;
      if (!taskId) return ["No taskId linked to email event"];

      await addTaskCommentAction({
        workspaceId: e.workspaceId,
        actorId: e.actorId,
        taskId,
        body:
          e.type === "email.received"
            ? `Linked inbound email from ${(e as EmailReceivedEvent).payload.from}: "${(e as EmailReceivedEvent).payload.subject}"`
            : `Linked email message ${(e as EmailLinkedEvent).payload.messageId} to this task.`,
        automationContext: nextContext,
      });
      return [`Linked email context to task ${taskId}`];
    },
  },
];
