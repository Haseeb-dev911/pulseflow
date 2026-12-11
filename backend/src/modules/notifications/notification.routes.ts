import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
} from "./notification.controller.js";
import {
  listNotificationsQuerySchema,
  notificationParamsSchema,
} from "./notification.validation.js";

export const notificationsRouter = Router({ mergeParams: true });

notificationsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({ query: listNotificationsQuerySchema }),
  listNotificationsController
);

notificationsRouter.post(
  "/mark-all-read",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  markAllNotificationsReadController
);

notificationsRouter.patch(
  "/:notificationId/read",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({ params: notificationParamsSchema }),
  markNotificationReadController
);
