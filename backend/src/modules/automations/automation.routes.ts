import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  listAutomationExecutionsController,
  listPredefinedAutomationCatalogController,
} from "./automation.controller.js";
import {
  automationWorkspaceParamsSchema,
  listAutomationExecutionsQuerySchema,
} from "./automation.validation.js";

export const automationsRouter = Router({ mergeParams: true });

automationsRouter.get(
  "/catalog",
  authenticate,
  workspaceContext,
  requirePermission("workspace:manage"),
  validate({ params: automationWorkspaceParamsSchema }),
  listPredefinedAutomationCatalogController
);

automationsRouter.get(
  "/executions",
  authenticate,
  workspaceContext,
  requirePermission("workspace:manage"),
  validate({
    params: automationWorkspaceParamsSchema,
    query: listAutomationExecutionsQuerySchema,
  }),
  listAutomationExecutionsController
);
