import { CustomStatusModel } from "../../custom-statuses/custom-status.model.js";
import { commentService } from "../../comments/comment.service.js";
import { subtaskService } from "../../subtasks/subtask.service.js";
import {
  type CustomFieldPrimitiveValue,
  type TaskDto,
  type TaskPriority,
} from "../../tasks/task.model.js";
import { taskRepository } from "../../tasks/task.repository.js";
import { taskService } from "../../tasks/task.service.js";
import type { AutomationExecutionContext } from "../events/automation-events.js";

export async function assignUserAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  userId: string;
  mode?: "add" | "replace";
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  const existing = await taskRepository.findByIdInWorkspace(
    params.workspaceId,
    params.taskId
  );
  if (!existing) return null;

  const existingIds = existing.assigneeIds.map((id) => id.toString());
  const nextIds =
    params.mode === "replace"
      ? [params.userId]
      : Array.from(new Set([...existingIds, params.userId]));

  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { assigneeIds: nextIds },
    true,
    { automationContext: params.automationContext }
  );
}

export async function changeTaskStatusAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  statusId: string;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  const existing = await taskRepository.findByIdInWorkspace(
    params.workspaceId,
    params.taskId
  );
  if (!existing || existing.statusId.toString() === params.statusId) {
    return null;
  }

  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { statusId: params.statusId },
    true,
    { automationContext: params.automationContext }
  );
}

export async function changeTaskPriorityAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  priority: TaskPriority;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  const existing = await taskRepository.findByIdInWorkspace(
    params.workspaceId,
    params.taskId
  );
  if (!existing || existing.priority === params.priority) return null;

  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { priority: params.priority },
    true,
    { automationContext: params.automationContext }
  );
}

export async function changeTaskDueDateAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  dueDate: Date | null;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { dueDate: params.dueDate },
    true,
    { automationContext: params.automationContext }
  );
}

export async function changeTaskDescriptionAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  description: string;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { description: params.description },
    true,
    { automationContext: params.automationContext }
  );
}

export async function setTaskCustomFieldAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  fieldId: string;
  value: CustomFieldPrimitiveValue;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  const existing = await taskRepository.findByIdInWorkspace(
    params.workspaceId,
    params.taskId
  );
  if (!existing) return null;

  const remaining = existing.customFieldValues
    .filter((cf) => cf.fieldId.toString() !== params.fieldId)
    .map((cf) => ({ fieldId: cf.fieldId.toString(), value: cf.value }));

  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    {
      customFieldValues: [
        ...remaining,
        { fieldId: params.fieldId, value: params.value },
      ],
    },
    true,
    { automationContext: params.automationContext }
  );
}

export async function updateTaskTagsAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  add?: string[];
  remove?: string[];
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  return taskService.mutateTaskTags(
    params.workspaceId,
    params.actorId,
    params.taskId,
    { add: params.add, remove: params.remove },
    { automationContext: params.automationContext }
  );
}

export async function addTaskCommentAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  body: string;
  mentions?: string[];
  automationContext: AutomationExecutionContext;
}): Promise<void> {
  await commentService.createComment(
    params.workspaceId,
    params.actorId,
    true,
    params.taskId,
    {
      body: params.body,
      mentions: params.mentions ?? [],
    },
    { automationContext: params.automationContext }
  );
}

export async function createTaskAction(params: {
  workspaceId: string;
  actorId: string;
  listId: string;
  title: string;
  description?: string;
  priority?: TaskPriority;
  assigneeIds?: string[];
  watcherIds?: string[];
  tags?: string[];
  dueDate?: Date;
  statusId?: string;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto> {
  return taskService.createTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    {
      listId: params.listId,
      title: params.title,
      description: params.description,
      priority: params.priority,
      assigneeIds: params.assigneeIds,
      watcherIds: params.watcherIds,
      tags: params.tags,
      dueDate: params.dueDate,
      statusId: params.statusId,
    },
    { automationContext: params.automationContext }
  );
}

export async function createSubtaskAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  title: string;
  assigneeId?: string;
  automationContext: AutomationExecutionContext;
}): Promise<void> {
  await subtaskService.createSubtask(
    params.workspaceId,
    params.actorId,
    true,
    params.taskId,
    {
      title: params.title,
      completed: false,
      assigneeId: params.assigneeId,
    },
    { automationContext: params.automationContext }
  );
}

export async function duplicateTaskAction(params: {
  workspaceId: string;
  actorId: string;
  sourceTaskId: string;
  targetListId?: string;
  titlePrefix?: string;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  const source = await taskRepository.findByIdInWorkspace(
    params.workspaceId,
    params.sourceTaskId
  );
  if (!source) return null;

  return taskService.createTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    {
      listId: params.targetListId ?? source.listId.toString(),
      title: `${params.titlePrefix ?? "Copy of "}${source.title}`.slice(0, 200),
      description: source.description,
      priority: source.priority,
      assigneeIds: source.assigneeIds.map((id) => id.toString()),
      watcherIds: (source.watcherIds ?? []).map((id) => id.toString()),
      tags: source.tags,
      estimatedMinutes: source.estimatedMinutes ?? undefined,
      storyPoints: source.storyPoints ?? undefined,
    },
    { automationContext: params.automationContext }
  );
}

export async function moveTaskToListAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  listId: string;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { listId: params.listId },
    true,
    { automationContext: params.automationContext }
  );
}

export async function updateTaskEstimateAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  estimatedMinutes: number | null;
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { estimatedMinutes: params.estimatedMinutes },
    true,
    { automationContext: params.automationContext }
  );
}

export async function updateTaskWatchersAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  addWatcherIds?: string[];
  removeWatcherIds?: string[];
  automationContext: AutomationExecutionContext;
}): Promise<TaskDto | null> {
  const existing = await taskRepository.findByIdInWorkspace(
    params.workspaceId,
    params.taskId
  );
  if (!existing) return null;

  const removeSet = new Set(params.removeWatcherIds ?? []);
  const current = (existing.watcherIds ?? [])
    .map((id) => id.toString())
    .filter((id) => !removeSet.has(id));
  const next = Array.from(new Set([...current, ...(params.addWatcherIds ?? [])]));

  return taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { watcherIds: next },
    true,
    { automationContext: params.automationContext }
  );
}

export async function findStatusByCategory(
  workspaceId: string,
  spaceId: string | undefined,
  category: "NOT_STARTED" | "ACTIVE" | "REVIEW" | "DONE" | "CLOSED"
): Promise<{ id: string; name: string } | null> {
  const statuses = await CustomStatusModel.find({
    workspaceId,
    category,
  })
    .sort({ order: 1 })
    .lean()
    .exec();

  const spaceMatch = spaceId
    ? statuses.find((s) => s.spaceId?.toString() === spaceId)
    : undefined;
  const chosen = spaceMatch ?? statuses[0];
  return chosen ? { id: chosen._id.toString(), name: chosen.name } : null;
}
