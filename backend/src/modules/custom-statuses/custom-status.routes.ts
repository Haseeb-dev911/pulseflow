import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  requireAnyPermission,
  requirePermission,
} from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createCustomStatusController,
  deleteCustomStatusController,
  listCustomStatusesController,
  updateCustomStatusController,
} from "./custom-status.controller.js";
import {
  createCustomStatusSchema,
  customStatusParamsSchema,
  listCustomStatusesQuerySchema,
  updateCustomStatusSchema,
} from "./custom-status.validation.js";

export const customStatusesRouter = Router({ mergeParams: true });

customStatusesRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({ query: listCustomStatusesQuerySchema }),
  listCustomStatusesController
);

customStatusesRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requireAnyPermission("space:update", "settings:manage"),
  validate({ body: createCustomStatusSchema }),
  createCustomStatusController
);

customStatusesRouter.patch(
  "/:statusId",
  authenticate,
  workspaceContext,
  requireAnyPermission("space:update", "settings:manage"),
  validate({ params: customStatusParamsSchema, body: updateCustomStatusSchema }),
  updateCustomStatusController
);

customStatusesRouter.delete(
  "/:statusId",
  authenticate,
  workspaceContext,
  requireAnyPermission("space:update", "settings:manage"),
  validate({ params: customStatusParamsSchema }),
  deleteCustomStatusController
);
