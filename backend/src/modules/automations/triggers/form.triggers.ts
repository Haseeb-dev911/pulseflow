import { notifyWorkspaceManagersAction } from "../actions/notification.actions.js";
import {
  addTaskCommentAction,
  changeTaskPriorityAction,
  updateTaskTagsAction,
} from "../actions/task.actions.js";
import type { DomainEvent } from "../events/automation-events.js";
import type { AutomationRule } from "../services/automation-engine.service.js";

type FormSubmittedEvent = Extract<DomainEvent, { type: "form.submitted" }>;
type FormSubmissionUpdatedEvent = Extract<
  DomainEvent,
  { type: "form.submission_updated" }
>;

export const formRules: readonly AutomationRule[] = [
  {
    id: "form.urgent_intake_escalation",
    name: "Escalate form submission task & alert managers on urgent/critical intake",
    category: "FORM",
    eventTypes: ["form.submitted"],
    condition: {
      and: [
        { field: "createdTaskId", operator: "isNotEmpty" },
        {
          or: [
            { field: "answersSummary", operator: "contains", value: "urgent" },
            { field: "answersSummary", operator: "contains", value: "critical" },
            { field: "answersSummary", operator: "contains", value: "outage" },
          ],
        },
      ],
    },
    buildIdempotencyKey: (e) => {
      const ev = e as FormSubmittedEvent;
      return `form.urgent_intake:${ev.payload.submissionId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "FORM",
      entityId: (e as FormSubmittedEvent).payload.formId,
    }),
    toConditionContext: (e) => {
      const ev = e as FormSubmittedEvent;
      return {
        ...ev.payload,
        answersSummary: Object.values(ev.payload.answers)
          .map((v) => (typeof v === "string" || typeof v === "number" ? String(v) : ""))
          .join(" "),
      };
    },
    execute: async (e, nextContext) => {
      const ev = e as FormSubmittedEvent;
      const taskId = ev.payload.createdTaskId;
      if (!taskId) return ["No linked task created"];

      await changeTaskPriorityAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId,
        priority: "URGENT",
        automationContext: nextContext,
      });
      await updateTaskTagsAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId,
        add: ["form-escalation"],
        automationContext: nextContext,
      });
      await addTaskCommentAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        taskId,
        body: `PulseFlow escalated priority to URGENT from "${ev.payload.formTitle}" intake signals.`,
        automationContext: nextContext,
      });
      await notifyWorkspaceManagersAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        type: "TASK_ASSIGNED",
        title: `Urgent form submission: ${ev.payload.formTitle}`,
        message: `A high-urgency submission via "${ev.payload.formTitle}" was escalated.`,
        entityType: "TASK",
        entityId: taskId,
        sendEmail: true,
      });
      return [`Escalated form task ${taskId} to URGENT and alerted managers`];
    },
  },
  {
    id: "form.submission_converted_notify",
    name: "Notify workspace managers when a form submission links to a task",
    category: "FORM",
    eventTypes: ["form.submission_updated"],
    condition: {
      field: "convertedTaskId",
      operator: "isNotEmpty",
    },
    buildIdempotencyKey: (e) => {
      const ev = e as FormSubmissionUpdatedEvent;
      return `form.submission_updated:${ev.payload.submissionId}:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "FORM",
      entityId: (e as FormSubmissionUpdatedEvent).payload.formId,
    }),
    toConditionContext: (e) => ({
      ...(e as FormSubmissionUpdatedEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as FormSubmissionUpdatedEvent;
      const notified = await notifyWorkspaceManagersAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        type: "TASK_ASSIGNED",
        title: "Form submission converted to task",
        message: `Submission ${ev.payload.submissionId} was linked to a workspace task.`,
        entityType: "TASK",
        entityId: ev.payload.convertedTaskId!,
      });
      return [`Notified ${notified} managers of submission conversion`];
    },
  },
];
