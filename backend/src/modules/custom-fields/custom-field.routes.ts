import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  requireAnyPermission,
  requirePermission,
} from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createCustomFieldController,
  deleteCustomFieldController,
  listCustomFieldsController,
  updateCustomFieldController,
} from "./custom-field.controller.js";
import {
  createCustomFieldSchema,
  customFieldParamsSchema,
  listCustomFieldsQuerySchema,
  updateCustomFieldSchema,
} from "./custom-field.validation.js";

export const customFieldsRouter = Router({ mergeParams: true });

customFieldsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({ query: listCustomFieldsQuerySchema }),
  listCustomFieldsController
);

customFieldsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requireAnyPermission("space:update", "settings:manage"),
  validate({ body: createCustomFieldSchema }),
  createCustomFieldController
);

customFieldsRouter.patch(
  "/:fieldId",
  authenticate,
  workspaceContext,
  requireAnyPermission("space:update", "settings:manage"),
  validate({ params: customFieldParamsSchema, body: updateCustomFieldSchema }),
  updateCustomFieldController
);

customFieldsRouter.delete(
  "/:fieldId",
  authenticate,
  workspaceContext,
  requireAnyPermission("space:update", "settings:manage"),
  validate({ params: customFieldParamsSchema }),
  deleteCustomFieldController
);
