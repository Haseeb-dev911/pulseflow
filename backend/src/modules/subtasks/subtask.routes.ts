import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createSubtaskController,
  deleteSubtaskController,
  updateSubtaskController,
} from "./subtask.controller.js";
import {
  createSubtaskSchema,
  subtaskCollectionParamsSchema,
  subtaskItemParamsSchema,
  updateSubtaskSchema,
} from "./subtask.validation.js";

export const subtasksRouter = Router({ mergeParams: true });

subtasksRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: subtaskCollectionParamsSchema,
    body: createSubtaskSchema,
  }),
  createSubtaskController
);

subtasksRouter.patch(
  "/:subtaskId",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: subtaskItemParamsSchema,
    body: updateSubtaskSchema,
  }),
  updateSubtaskController
);

subtasksRouter.delete(
  "/:subtaskId",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: subtaskItemParamsSchema }),
  deleteSubtaskController
);
