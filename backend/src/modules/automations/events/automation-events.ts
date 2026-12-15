import type { StatusCategory } from "../../custom-statuses/custom-status.model.js";
import type { TaskPriority } from "../../tasks/task.model.js";

export const MAX_AUTOMATION_DEPTH = 3;

export interface AutomationExecutionContext {
  correlationId: string;
  depth: number;
  visitedRules: string[];
  sourceRuleId?: string;
}

export function createRootAutomationContext(
  correlationId: string
): AutomationExecutionContext {
  return {
    correlationId,
    depth: 0,
    visitedRules: [],
  };
}

export function advanceAutomationContext(
  prev: AutomationExecutionContext | undefined,
  ruleId: string,
  entityKey: string,
  correlationIdFallback: string
): AutomationExecutionContext {
  const token = `${ruleId}:${entityKey}`;
  const visited = prev?.visitedRules ? [...prev.visitedRules] : [];
  if (!visited.includes(token)) {
    visited.push(token);
  }
  return {
    correlationId: prev?.correlationId ?? correlationIdFallback,
    depth: (prev?.depth ?? 0) + 1,
    visitedRules: visited,
    sourceRuleId: ruleId,
  };
}

export interface TaskSnapshotPayload {
  id: string;
  key: string;
  workspaceId: string;
  spaceId: string;
  folderId?: string | null;
  listId: string;
  title: string;
  description: string;
  statusId: string;
  statusCategory?: StatusCategory;
  statusName?: string;
  priority: TaskPriority;
  assigneeIds: string[];
  watcherIds: string[];
  reporterId: string;
  tags: string[];
  dueDate?: string | null;
  startDate?: string | null;
  estimatedMinutes?: number | null;
}

export type DomainEvent =
  | {
      type: "task.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
      };
    }
  | {
      type: "task.updated";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
        previous: Partial<TaskSnapshotPayload>;
        changedFields: string[];
      };
    }
  | {
      type: "task.completed";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
        previousStatusId?: string;
      };
    }
  | {
      type: "task.deleted";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        taskId: string;
        taskKey: string;
        spaceId: string;
        listId: string;
      };
    }
  | {
      type: "comment.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        commentId: string;
        entityType: "TASK" | "DOC";
        entityId: string;
        body: string;
        mentions: string[];
        task?: TaskSnapshotPayload;
      };
    }
  | {
      type: "mention.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        entityType: "TASK" | "DOC";
        entityId: string;
        commentId: string;
        mentionedUserIds: string[];
        body: string;
      };
    }
  | {
      type: "subtask.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        subtaskId: string;
        taskId: string;
        title: string;
        completed: boolean;
      };
    }
  | {
      type: "subtask.completed";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        subtaskId: string;
        taskId: string;
        title: string;
        remainingIncompleteCount: number;
      };
    }
  | {
      type: "task.all_subtasks_completed";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        taskId: string;
        totalSubtasks: number;
      };
    }
  | {
      type: "dependency.resolved";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        blockerTaskId: string;
        blockerTaskKey: string;
        dependentTaskId: string;
      };
    }
  | {
      type: "task.unblocked";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        taskId: string;
        resolvedBlockerTaskId: string;
        resolvedBlockerTaskKey: string;
      };
    }
  | {
      type: "form.submitted";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        formId: string;
        formTitle: string;
        publicSlug: string;
        submissionId: string;
        source: "PUBLIC" | "WORKSPACE";
        answers: Record<string, unknown>;
        createdTaskId?: string;
        listId: string;
        spaceId: string;
      };
    }
  | {
      type: "form.submission_updated";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        formId: string;
        submissionId: string;
        convertedTaskId?: string | null;
        answers: Record<string, unknown>;
      };
    }
  | {
      type: "workspace.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        workspaceName: string;
        ownerId: string;
      };
    }
  | {
      type: "space.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        spaceId: string;
        name: string;
        isPrivate: boolean;
      };
    }
  | {
      type: "folder.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        folderId: string;
        spaceId: string;
        name: string;
      };
    }
  | {
      type: "list.created";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        listId: string;
        spaceId: string;
        folderId?: string | null;
        name: string;
      };
    }
  | {
      type: "project.status_changed";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        goalId: string;
        title: string;
        previousStatus: string;
        nextStatus: string;
        progressPercent: number;
      };
    }
  | {
      type: "milestone.completed";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        goalId: string;
        title: string;
        ownerId: string;
        linkedTaskIds: string[];
      };
    }
  | {
      type: "project.overdue";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        goalId: string;
        title: string;
        ownerId: string;
        dueDate: string;
      };
    }
  | {
      type: "chat.message_received";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        roomId: string;
        messageId: string;
        senderId: string;
        participantIds: string[];
        content: string;
      };
    }
  | {
      /** Contract ready for future inbound Email module integration. */
      type: "email.received";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        messageId: string;
        from: string;
        subject: string;
        linkedTaskId?: string;
      };
    }
  | {
      /** Contract ready for future inbound Email-to-Task linking integration. */
      type: "email.linked";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        messageId: string;
        taskId: string;
      };
    }
  | {
      type: "task.due_soon";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
        hoursUntilDue: number;
      };
    }
  | {
      type: "task.due_today";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
      };
    }
  | {
      type: "task.overdue";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
        daysOverdue: number;
      };
    }
  | {
      type: "task.inactive";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        task: TaskSnapshotPayload;
        inactiveDays: number;
      };
    }
  | {
      type: "schedule.recurring_digest";
      eventId: string;
      workspaceId: string;
      actorId: string;
      occurredAt: string;
      context?: AutomationExecutionContext;
      payload: {
        periodKey: string;
      };
    };

export type DomainEventType = DomainEvent["type"];
