import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import { listActivityLogsController } from "./activity-log.controller.js";
import { listActivityLogsQuerySchema } from "./activity-log.validation.js";

export const activityLogsRouter = Router({ mergeParams: true });

activityLogsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({ query: listActivityLogsQuerySchema }),
  listActivityLogsController
);
