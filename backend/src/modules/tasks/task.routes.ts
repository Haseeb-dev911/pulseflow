import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  addTaskDependencyController,
  createTaskController,
  deleteTaskController,
  getTaskController,
  listTasksController,
  removeTaskDependencyController,
  reorderTasksController,
  updateTaskController,
} from "./task.controller.js";
import {
  addTaskDependencySchema,
  createTaskSchema,
  listTasksQuerySchema,
  reorderTasksSchema,
  taskDependencyParamsSchema,
  taskItemParamsSchema,
  taskWorkspaceParamsSchema,
  updateTaskSchema,
} from "./task.validation.js";

export const tasksRouter = Router({ mergeParams: true });

tasksRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: taskWorkspaceParamsSchema,
    query: listTasksQuerySchema,
  }),
  listTasksController
);

tasksRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({
    params: taskWorkspaceParamsSchema,
    body: createTaskSchema,
  }),
  createTaskController
);

tasksRouter.patch(
  "/reorder",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: taskWorkspaceParamsSchema,
    body: reorderTasksSchema,
  }),
  reorderTasksController
);

tasksRouter.get(
  "/:taskId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: taskItemParamsSchema }),
  getTaskController
);

tasksRouter.patch(
  "/:taskId",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: taskItemParamsSchema,
    body: updateTaskSchema,
  }),
  updateTaskController
);

tasksRouter.delete(
  "/:taskId",
  authenticate,
  workspaceContext,
  requirePermission("task:delete"),
  validate({ params: taskItemParamsSchema }),
  deleteTaskController
);

tasksRouter.post(
  "/:taskId/dependencies",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: taskItemParamsSchema,
    body: addTaskDependencySchema,
  }),
  addTaskDependencyController
);

tasksRouter.delete(
  "/:taskId/dependencies/:dependsOnTaskId",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: taskDependencyParamsSchema }),
  removeTaskDependencyController
);
