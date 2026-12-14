import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/utils/response.js";
import { taskService } from "./task.service.js";
import type {
  AddTaskDependencyDto,
  CreateTaskDto,
  ListTasksQueryDto,
  ReorderTasksDto,
  TaskDependencyParamsDto,
  TaskItemParamsDto,
  UpdateTaskDto,
} from "./task.validation.js";

export async function listTasksController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListTasksQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const { items, meta } = await taskService.listTasks(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );

    sendPaginated(res, items, meta, "Tasks retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function getTaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<TaskItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const task = await taskService.getTaskById(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId
    );

    sendSuccess(res, { task }, "Task retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createTaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateTaskDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const canAssignTask = hasPermission(req.membership!.role, "task:assign");

    const task = await taskService.createTask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canAssignTask,
      body
    );

    sendCreated(res, { task }, "Task created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateTaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<TaskItemParamsDto>(req);
    const body = getValidatedBody<UpdateTaskDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const canAssignTask = hasPermission(req.membership!.role, "task:assign");
    const isOwner = req.membership!.role === "OWNER";

    const task = await taskService.updateTask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canAssignTask,
      taskId,
      body,
      isOwner
    );

    sendSuccess(res, { task }, "Task updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function reorderTasksController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<ReorderTasksDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";

    const result = await taskService.reorderTasks(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body,
      isOwner
    );

    sendSuccess(res, result, "Tasks reordered successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteTaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<TaskItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";

    await taskService.deleteTask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      isOwner
    );

    sendSuccess(res, null, "Task deleted successfully.");
  } catch (err) {
    next(err);
  }
}

export async function addTaskDependencyController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<TaskItemParamsDto>(req);
    const { dependsOnTaskId } = getValidatedBody<AddTaskDependencyDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const dependency = await taskService.addDependency(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      dependsOnTaskId
    );

    sendCreated(res, { dependency }, "Task dependency added successfully.");
  } catch (err) {
    next(err);
  }
}

export async function removeTaskDependencyController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId, dependsOnTaskId } =
      getValidatedParams<TaskDependencyParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    await taskService.removeDependency(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      dependsOnTaskId
    );

    sendSuccess(res, null, "Task dependency removed successfully.");
  } catch (err) {
    next(err);
  }
}
