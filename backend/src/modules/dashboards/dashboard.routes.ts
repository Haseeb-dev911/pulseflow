import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  addDashboardWidgetController,
  createDashboardController,
  deleteDashboardController,
  deleteDashboardWidgetController,
  getDashboardAnalyticsController,
  listDashboardsController,
  updateDashboardController,
  updateDashboardWidgetController,
} from "./dashboard.controller.js";
import {
  createDashboardSchema,
  createWidgetSchema,
  dashboardItemParamsSchema,
  dashboardWidgetParamsSchema,
  dashboardWorkspaceParamsSchema,
  updateDashboardSchema,
  updateWidgetSchema,
} from "./dashboard.validation.js";

export const dashboardsRouter = Router({ mergeParams: true });

dashboardsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({ params: dashboardWorkspaceParamsSchema }),
  listDashboardsController
);

dashboardsRouter.get(
  "/analytics",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({ params: dashboardWorkspaceParamsSchema }),
  getDashboardAnalyticsController
);

dashboardsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:create"),
  validate({
    params: dashboardWorkspaceParamsSchema,
    body: createDashboardSchema,
  }),
  createDashboardController
);

dashboardsRouter.patch(
  "/:dashboardId",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({
    params: dashboardItemParamsSchema,
    body: updateDashboardSchema,
  }),
  updateDashboardController
);

dashboardsRouter.delete(
  "/:dashboardId",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({ params: dashboardItemParamsSchema }),
  deleteDashboardController
);

dashboardsRouter.post(
  "/:dashboardId/widgets",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({
    params: dashboardItemParamsSchema,
    body: createWidgetSchema,
  }),
  addDashboardWidgetController
);

dashboardsRouter.patch(
  "/:dashboardId/widgets/:widgetId",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({
    params: dashboardWidgetParamsSchema,
    body: updateWidgetSchema,
  }),
  updateDashboardWidgetController
);

dashboardsRouter.delete(
  "/:dashboardId/widgets/:widgetId",
  authenticate,
  workspaceContext,
  requirePermission("dashboard:view"),
  validate({ params: dashboardWidgetParamsSchema }),
  deleteDashboardWidgetController
);
