import { recordActivity } from "../../activity-logs/activity-log.service.js";
import {
  completeParentTaskWhenSubtasksDoneAction,
  resolveDownstreamUnblockedTasksAction,
} from "../actions/workflow.actions.js";
import type { DomainEvent } from "../events/automation-events.js";
import type { AutomationRule } from "../services/automation-engine.service.js";

type SubtaskCompletedEvent = Extract<DomainEvent, { type: "subtask.completed" }>;
type TaskAllSubtasksCompletedEvent = Extract<
  DomainEvent,
  { type: "task.all_subtasks_completed" }
>;
type TaskCompletedEvent = Extract<DomainEvent, { type: "task.completed" }>;
type DependencyResolvedEvent = Extract<
  DomainEvent,
  { type: "dependency.resolved" }
>;

export const subtaskDependencyRules: readonly AutomationRule[] = [
  {
    id: "subtask.auto_complete_parent_when_all_done",
    name: "Complete parent task when all subtasks are completed",
    category: "SUBTASK_DEPENDENCY",
    eventTypes: ["subtask.completed", "task.all_subtasks_completed"],
    condition: {
      or: [
        { field: "remainingIncompleteCount", operator: "is", value: 0 },
        { field: "totalSubtasks", operator: "gt", value: 0 },
      ],
    },
    buildIdempotencyKey: (e) => {
      if (e.type === "subtask.completed") {
        const ev = e as SubtaskCompletedEvent;
        return `subtask.auto_complete_parent:${ev.payload.taskId}:${ev.eventId}`;
      }
      const ev = e as TaskAllSubtasksCompletedEvent;
      return `subtask.auto_complete_parent:${ev.payload.taskId}:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId:
        e.type === "subtask.completed"
          ? (e as SubtaskCompletedEvent).payload.taskId
          : (e as TaskAllSubtasksCompletedEvent).payload.taskId,
    }),
    toConditionContext: (e) => ({
      ...(e.payload as Record<string, unknown>),
    }),
    execute: async (e, nextContext) => {
      const taskId =
        e.type === "subtask.completed"
          ? (e as SubtaskCompletedEvent).payload.taskId
          : (e as TaskAllSubtasksCompletedEvent).payload.taskId;

      const completed = await completeParentTaskWhenSubtasksDoneAction({
        workspaceId: e.workspaceId,
        actorId: e.actorId,
        taskId,
        automationContext: nextContext,
      });
      return [
        completed
          ? `Auto-completed parent task ${taskId}`
          : `Parent task ${taskId} already completed or has remaining subtasks`,
      ];
    },
  },
  {
    id: "dependency.unblock_downstream_on_completion",
    name: "Resolve dependencies and unblock downstream tasks when blocker completes",
    category: "SUBTASK_DEPENDENCY",
    eventTypes: ["task.completed"],
    buildIdempotencyKey: (e) => {
      const ev = e as TaskCompletedEvent;
      return `dependency.unblock_downstream:${ev.payload.task.id}:${ev.eventId}`;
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
      const unblocked = await resolveDownstreamUnblockedTasksAction({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        completedTaskId: ev.payload.task.id,
        completedTaskKey: ev.payload.task.key,
        automationContext: nextContext,
      });
      return unblocked.length > 0
        ? [`Unblocked ${unblocked.length} downstream task(s): ${unblocked.join(", ")}`]
        : ["No downstream tasks unblocked"];
    },
  },
  {
    id: "dependency.audit_resolved_link",
    name: "Record dependency resolution event when blocker edge is removed",
    category: "SUBTASK_DEPENDENCY",
    eventTypes: ["dependency.resolved"],
    buildIdempotencyKey: (e) => {
      const ev = e as DependencyResolvedEvent;
      return `dependency.audit_resolved:${ev.eventId}`;
    },
    buildEntityRef: (e) => ({
      entityType: "TASK",
      entityId: (e as DependencyResolvedEvent).payload.dependentTaskId,
    }),
    toConditionContext: (e) => ({
      ...(e as DependencyResolvedEvent).payload,
    }),
    execute: async (e) => {
      const ev = e as DependencyResolvedEvent;
      await recordActivity({
        workspaceId: ev.workspaceId,
        actorId: ev.actorId,
        action: "AUTOMATION_DEPENDENCY_RESOLVED",
        entityType: "AUTOMATION",
        entityId: ev.payload.dependentTaskId,
        summary: `Dependency resolved (${ev.payload.blockerTaskKey} -> task ${ev.payload.dependentTaskId})`,
      });
      return [`Logged dependency resolution for ${ev.payload.blockerTaskKey}`];
    },
  },
];
