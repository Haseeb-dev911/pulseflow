import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { dashboardService } from "./dashboard.service.js";
import type {
  CreateDashboardDto,
  CreateWidgetDto,
  DashboardItemParamsDto,
  DashboardWidgetParamsDto,
  UpdateDashboardDto,
  UpdateWidgetDto,
} from "./dashboard.validation.js";

export async function listDashboardsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const dashboards = await dashboardService.listDashboards(
      req.workspace!.id,
      req.user!.id
    );
    sendSuccess(res, dashboards, "Dashboards retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function getDashboardAnalyticsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const analytics = await dashboardService.getDashboardAnalytics(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace
    );
    sendSuccess(
      res,
      analytics,
      "Dashboard analytics retrieved successfully."
    );
  } catch (error) {
    next(error);
  }
}

export async function createDashboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateDashboardDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const dashboard = await dashboardService.createDashboard(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );
    sendCreated(res, dashboard, "Dashboard created successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateDashboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { dashboardId } = getValidatedParams<DashboardItemParamsDto>(req);
    const body = getValidatedBody<UpdateDashboardDto>(req);
    const canManageDashboards = hasPermission(
      req.membership!.role,
      "dashboard:manage"
    );
    const dashboard = await dashboardService.updateDashboard(
      req.workspace!.id,
      req.user!.id,
      canManageDashboards,
      dashboardId,
      body
    );
    sendSuccess(res, dashboard, "Dashboard updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteDashboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { dashboardId } = getValidatedParams<DashboardItemParamsDto>(req);
    const canManageDashboards = hasPermission(
      req.membership!.role,
      "dashboard:manage"
    );
    await dashboardService.deleteDashboard(
      req.workspace!.id,
      req.user!.id,
      canManageDashboards,
      dashboardId
    );
    sendSuccess(res, { id: dashboardId }, "Dashboard deleted successfully.");
  } catch (error) {
    next(error);
  }
}

export async function addDashboardWidgetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { dashboardId } = getValidatedParams<DashboardItemParamsDto>(req);
    const body = getValidatedBody<CreateWidgetDto>(req);
    const canManageDashboards = hasPermission(
      req.membership!.role,
      "dashboard:manage"
    );
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const dashboard = await dashboardService.addWidget(
      req.workspace!.id,
      req.user!.id,
      canManageDashboards,
      canManageWorkspace,
      dashboardId,
      body
    );
    sendCreated(res, dashboard, "Widget added successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateDashboardWidgetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { dashboardId, widgetId } =
      getValidatedParams<DashboardWidgetParamsDto>(req);
    const body = getValidatedBody<UpdateWidgetDto>(req);
    const canManageDashboards = hasPermission(
      req.membership!.role,
      "dashboard:manage"
    );
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const dashboard = await dashboardService.updateWidget(
      req.workspace!.id,
      req.user!.id,
      canManageDashboards,
      canManageWorkspace,
      dashboardId,
      widgetId,
      body
    );
    sendSuccess(res, dashboard, "Widget updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteDashboardWidgetController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { dashboardId, widgetId } =
      getValidatedParams<DashboardWidgetParamsDto>(req);
    const canManageDashboards = hasPermission(
      req.membership!.role,
      "dashboard:manage"
    );
    const dashboard = await dashboardService.deleteWidget(
      req.workspace!.id,
      req.user!.id,
      canManageDashboards,
      dashboardId,
      widgetId
    );
    sendSuccess(res, dashboard, "Widget removed successfully.");
  } catch (error) {
    next(error);
  }
}
