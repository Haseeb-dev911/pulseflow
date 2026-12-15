import { CustomStatusModel, type StatusCategory } from "../../custom-statuses/custom-status.model.js";
import { GoalModel, type GoalStatus } from "../../goals/goal.model.js";
import { goalService } from "../../goals/goal.service.js";
import { SubtaskModel } from "../../subtasks/subtask.model.js";
import { TaskDependencyModel } from "../../tasks/task-dependency.model.js";
import { TaskModel } from "../../tasks/task.model.js";
import { taskRepository } from "../../tasks/task.repository.js";
import { taskService } from "../../tasks/task.service.js";
import { teamRepository } from "../../teams/team.repository.js";
import type { AutomationExecutionContext } from "../events/automation-events.js";
import { domainEventBus } from "../events/domain-event-bus.js";
import { notifyRecipientsAction } from "./notification.actions.js";
import {
  addTaskCommentAction,
  changeTaskStatusAction,
  findStatusByCategory,
  updateTaskTagsAction,
} from "./task.actions.js";

export async function completeParentTaskWhenSubtasksDoneAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  automationContext: AutomationExecutionContext;
}): Promise<boolean> {
  const [task, remainingCount] = await Promise.all([
    taskRepository.findByIdInWorkspace(params.workspaceId, params.taskId),
    SubtaskModel.countDocuments({
      workspaceId: params.workspaceId,
      taskId: params.taskId,
      completed: false,
    }).exec(),
  ]);

  if (!task || remainingCount > 0) return false;

  const currentStatus = await CustomStatusModel.findById(task.statusId)
    .lean()
    .exec();
  if (currentStatus?.category === "DONE" || currentStatus?.category === "CLOSED") {
    return false;
  }

  const doneStatus = await findStatusByCategory(
    params.workspaceId,
    task.spaceId.toString(),
    "DONE"
  );
  if (!doneStatus) return false;

  await changeTaskStatusAction({
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    taskId: params.taskId,
    statusId: doneStatus.id,
    automationContext: params.automationContext,
  });

  await addTaskCommentAction({
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    taskId: params.taskId,
    body: "All subtasks are completed. PulseFlow automatically moved this task to Done.",
    automationContext: params.automationContext,
  });

  const recipients = [
    task.reporterId.toString(),
    ...task.assigneeIds.map((id) => id.toString()),
    ...(task.watcherIds ?? []).map((id) => id.toString()),
  ];
  await notifyRecipientsAction({
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    recipientIds: recipients,
    excludeActor: false,
    type: "TASK_STATUS_CHANGED",
    title: `Task auto-completed: ${task.key}`,
    message: `All subtasks on ${task.key} ("${task.title}") finished, so it moved to ${doneStatus.name}.`,
    entityType: "TASK",
    entityId: params.taskId,
  });

  return true;
}

export async function resolveDownstreamUnblockedTasksAction(params: {
  workspaceId: string;
  actorId: string;
  completedTaskId: string;
  completedTaskKey: string;
  automationContext: AutomationExecutionContext;
}): Promise<string[]> {
  const dependentEdges = await TaskDependencyModel.find({
    workspaceId: params.workspaceId,
    dependsOnTaskId: params.completedTaskId,
  })
    .lean()
    .exec();

  if (dependentEdges.length === 0) return [];

  const doneStatuses = await CustomStatusModel.find({
    workspaceId: params.workspaceId,
    category: { $in: ["DONE", "CLOSED"] },
  })
    .select("_id")
    .lean()
    .exec();
  const doneStatusIdSet = new Set(doneStatuses.map((s) => s._id.toString()));

  const unblockedTaskIds: string[] = [];

  for (const edge of dependentEdges) {
    const dependentTaskId = edge.taskId.toString();

    const allBlockersForDependent = await TaskDependencyModel.find({
      workspaceId: params.workspaceId,
      taskId: dependentTaskId,
    })
      .lean()
      .exec();

    const blockerIds = allBlockersForDependent.map((d) =>
      d.dependsOnTaskId.toString()
    );
    const blockerTasks = await TaskModel.find(
      { workspaceId: params.workspaceId, _id: { $in: blockerIds } },
      { _id: 1, statusId: 1 }
    )
      .lean()
      .exec();

    const stillBlocked = blockerTasks.some(
      (b) => !doneStatusIdSet.has(b.statusId.toString())
    );
    if (stillBlocked) continue;

    const dependentTask = await taskRepository.findByIdInWorkspace(
      params.workspaceId,
      dependentTaskId
    );
    if (!dependentTask) continue;

    unblockedTaskIds.push(dependentTaskId);

    if (dependentTask.tags.some((t) => t.toLowerCase() === "blocked")) {
      await updateTaskTagsAction({
        workspaceId: params.workspaceId,
        actorId: params.actorId,
        taskId: dependentTaskId,
        remove: ["blocked"],
        automationContext: params.automationContext,
      });
    }

    const recipients = [
      dependentTask.reporterId.toString(),
      ...dependentTask.assigneeIds.map((id) => id.toString()),
      ...(dependentTask.watcherIds ?? []).map((id) => id.toString()),
    ];
    await notifyRecipientsAction({
      workspaceId: params.workspaceId,
      actorId: params.actorId,
      recipientIds: recipients,
      excludeActor: false,
      type: "TASK_STATUS_CHANGED",
      title: `Task unblocked: ${dependentTask.key}`,
      message: `${params.completedTaskKey} completed, unblocking ${dependentTask.key} ("${dependentTask.title}").`,
      entityType: "TASK",
      entityId: dependentTaskId,
      metadata: {
        resolvedBlockerTaskId: params.completedTaskId,
        resolvedBlockerTaskKey: params.completedTaskKey,
      },
    });

    domainEventBus.publish({
      type: "task.unblocked",
      eventId: `${params.automationContext.correlationId}:unblocked:${dependentTaskId}`,
      workspaceId: params.workspaceId,
      actorId: params.actorId,
      occurredAt: new Date().toISOString(),
      context: params.automationContext,
      payload: {
        taskId: dependentTaskId,
        resolvedBlockerTaskId: params.completedTaskId,
        resolvedBlockerTaskKey: params.completedTaskKey,
      },
    });
  }

  return unblockedTaskIds;
}

export async function createDependentTaskAction(params: {
  workspaceId: string;
  actorId: string;
  listId: string;
  title: string;
  dependsOnTaskId: string;
  description?: string;
  assigneeIds?: string[];
  automationContext: AutomationExecutionContext;
}): Promise<string> {
  const created = await taskService.createTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    {
      listId: params.listId,
      title: params.title,
      description: params.description,
      assigneeIds: params.assigneeIds,
    },
    { automationContext: params.automationContext }
  );

  await taskService.addDependency(
    params.workspaceId,
    params.actorId,
    true,
    created.id,
    params.dependsOnTaskId
  );

  return created.id;
}

export async function updateProjectStatusAction(params: {
  workspaceId: string;
  actorId: string;
  goalId: string;
  status: GoalStatus;
}): Promise<void> {
  const goal = await GoalModel.findOne({
    _id: params.goalId,
    workspaceId: params.workspaceId,
  })
    .lean()
    .exec();
  if (!goal || goal.status === params.status) return;

  await goalService.updateGoal(
    params.workspaceId,
    params.actorId,
    true,
    params.goalId,
    { status: params.status }
  );
}

export async function assignTeamToTaskAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  teamId: string;
  automationContext: AutomationExecutionContext;
}): Promise<number> {
  const [task, team] = await Promise.all([
    taskRepository.findByIdInWorkspace(params.workspaceId, params.taskId),
    teamRepository.findByIdInWorkspace(params.workspaceId, params.teamId),
  ]);
  if (!task || !team) return 0;

  const teamUserIds = [
    team.leadId.toString(),
    ...team.memberIds.map((id) => id.toString()),
  ];
  const merged = Array.from(
    new Set([
      ...task.assigneeIds.map((id) => id.toString()),
      ...teamUserIds,
    ])
  ).slice(0, 25);

  await taskService.updateTask(
    params.workspaceId,
    params.actorId,
    true,
    true,
    params.taskId,
    { assigneeIds: merged },
    true,
    { automationContext: params.automationContext }
  );

  return merged.length;
}

export async function moveTaskToWorkflowStageAction(params: {
  workspaceId: string;
  actorId: string;
  taskId: string;
  spaceId?: string;
  stageCategory: StatusCategory;
  automationContext: AutomationExecutionContext;
}): Promise<boolean> {
  const status = await findStatusByCategory(
    params.workspaceId,
    params.spaceId,
    params.stageCategory
  );
  if (!status) return false;

  const updated = await changeTaskStatusAction({
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    taskId: params.taskId,
    statusId: status.id,
    automationContext: params.automationContext,
  });
  return Boolean(updated);
}
