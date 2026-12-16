import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  applyProjectTemplateController,
  applyTaskTemplateController,
  archiveProjectTemplateController,
  archiveTaskTemplateController,
  createProjectTemplateController,
  createTaskTemplateController,
  deleteProjectTemplateController,
  deleteTaskTemplateController,
  duplicateProjectTemplateController,
  duplicateTaskTemplateController,
  getProjectTemplateController,
  getTaskTemplateController,
  listProjectTemplatesController,
  listTaskTemplatesController,
  restoreProjectTemplateController,
  restoreTaskTemplateController,
  saveProjectAsTemplateController,
  saveTaskAsTemplateController,
  updateProjectTemplateController,
  updateTaskTemplateController,
} from "./template.controller.js";
import {
  applyProjectTemplateSchema,
  applyTaskTemplateSchema,
  createProjectTemplateSchema,
  createTaskTemplateSchema,
  listTemplatesQuerySchema,
  projectTemplateParamsSchema,
  saveFromSpaceParamsSchema,
  saveFromTaskParamsSchema,
  saveProjectAsTemplateSchema,
  saveTaskAsTemplateSchema,
  taskTemplateParamsSchema,
  templateWorkspaceParamsSchema,
  updateProjectTemplateSchema,
  updateTaskTemplateSchema,
} from "./template.validation.js";

export const templatesRouter = Router({ mergeParams: true });

/* -------------------------------------------------------------------------- */
/* Task Templates                                                             */
/* -------------------------------------------------------------------------- */

templatesRouter.get(
  "/tasks",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: templateWorkspaceParamsSchema,
    query: listTemplatesQuerySchema,
  }),
  listTaskTemplatesController
);

templatesRouter.post(
  "/tasks",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({
    params: templateWorkspaceParamsSchema,
    body: createTaskTemplateSchema,
  }),
  createTaskTemplateController
);

templatesRouter.post(
  "/tasks/from-task/:taskId",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({
    params: saveFromTaskParamsSchema,
    body: saveTaskAsTemplateSchema,
  }),
  saveTaskAsTemplateController
);

templatesRouter.get(
  "/tasks/:templateId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: taskTemplateParamsSchema }),
  getTaskTemplateController
);

templatesRouter.patch(
  "/tasks/:templateId",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: taskTemplateParamsSchema,
    body: updateTaskTemplateSchema,
  }),
  updateTaskTemplateController
);

templatesRouter.post(
  "/tasks/:templateId/duplicate",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({ params: taskTemplateParamsSchema }),
  duplicateTaskTemplateController
);

templatesRouter.post(
  "/tasks/:templateId/archive",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: taskTemplateParamsSchema }),
  archiveTaskTemplateController
);

templatesRouter.post(
  "/tasks/:templateId/restore",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: taskTemplateParamsSchema }),
  restoreTaskTemplateController
);

templatesRouter.delete(
  "/tasks/:templateId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: taskTemplateParamsSchema }),
  deleteTaskTemplateController
);

templatesRouter.post(
  "/tasks/:templateId/apply",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({
    params: taskTemplateParamsSchema,
    body: applyTaskTemplateSchema,
  }),
  applyTaskTemplateController
);

/* -------------------------------------------------------------------------- */
/* Project Templates                                                          */
/* -------------------------------------------------------------------------- */

templatesRouter.get(
  "/projects",
  authenticate,
  workspaceContext,
  requirePermission("space:view"),
  validate({
    params: templateWorkspaceParamsSchema,
    query: listTemplatesQuerySchema,
  }),
  listProjectTemplatesController
);

templatesRouter.post(
  "/projects",
  authenticate,
  workspaceContext,
  requirePermission("space:create"),
  validate({
    params: templateWorkspaceParamsSchema,
    body: createProjectTemplateSchema,
  }),
  createProjectTemplateController
);

templatesRouter.post(
  "/projects/from-space/:spaceId",
  authenticate,
  workspaceContext,
  requirePermission("space:create"),
  validate({
    params: saveFromSpaceParamsSchema,
    body: saveProjectAsTemplateSchema,
  }),
  saveProjectAsTemplateController
);

templatesRouter.get(
  "/projects/:templateId",
  authenticate,
  workspaceContext,
  requirePermission("space:view"),
  validate({ params: projectTemplateParamsSchema }),
  getProjectTemplateController
);

templatesRouter.patch(
  "/projects/:templateId",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({
    params: projectTemplateParamsSchema,
    body: updateProjectTemplateSchema,
  }),
  updateProjectTemplateController
);

templatesRouter.post(
  "/projects/:templateId/duplicate",
  authenticate,
  workspaceContext,
  requirePermission("space:create"),
  validate({ params: projectTemplateParamsSchema }),
  duplicateProjectTemplateController
);

templatesRouter.post(
  "/projects/:templateId/archive",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: projectTemplateParamsSchema }),
  archiveProjectTemplateController
);

templatesRouter.post(
  "/projects/:templateId/restore",
  authenticate,
  workspaceContext,
  requirePermission("space:update"),
  validate({ params: projectTemplateParamsSchema }),
  restoreProjectTemplateController
);

templatesRouter.delete(
  "/projects/:templateId",
  authenticate,
  workspaceContext,
  requirePermission("space:view"),
  validate({ params: projectTemplateParamsSchema }),
  deleteProjectTemplateController
);

templatesRouter.post(
  "/projects/:templateId/apply",
  authenticate,
  workspaceContext,
  requirePermission("space:create"),
  validate({
    params: projectTemplateParamsSchema,
    body: applyProjectTemplateSchema,
  }),
  applyProjectTemplateController
);
