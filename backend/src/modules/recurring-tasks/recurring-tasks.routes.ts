import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createRecurringSeriesController,
  deleteRecurringSeriesController,
  generateNowRecurringSeriesController,
  getRecurringSeriesDetailController,
  listRecurringCalendarPreviewController,
  listRecurringSeriesController,
  pauseRecurringSeriesController,
  resumeRecurringSeriesController,
  stopRecurringSeriesController,
  updateRecurringSeriesController,
} from "./recurring-tasks.controller.js";
import {
  calendarPreviewQuerySchema,
  createRecurringSeriesSchema,
  deleteRecurringSeriesQuerySchema,
  listRecurringSeriesQuerySchema,
  recurringSeriesItemParamsSchema,
  recurringWorkspaceParamsSchema,
  updateRecurringSeriesSchema,
} from "./recurring-series.validation.js";

export const recurringTasksRouter = Router({ mergeParams: true });

recurringTasksRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: recurringWorkspaceParamsSchema,
    query: listRecurringSeriesQuerySchema,
  }),
  listRecurringSeriesController
);

recurringTasksRouter.get(
  "/calendar-preview",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: recurringWorkspaceParamsSchema,
    query: calendarPreviewQuerySchema,
  }),
  listRecurringCalendarPreviewController
);

recurringTasksRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({
    params: recurringWorkspaceParamsSchema,
    body: createRecurringSeriesSchema,
  }),
  createRecurringSeriesController
);

recurringTasksRouter.get(
  "/:seriesId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: recurringSeriesItemParamsSchema }),
  getRecurringSeriesDetailController
);

recurringTasksRouter.patch(
  "/:seriesId",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({
    params: recurringSeriesItemParamsSchema,
    body: updateRecurringSeriesSchema,
  }),
  updateRecurringSeriesController
);

recurringTasksRouter.post(
  "/:seriesId/pause",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: recurringSeriesItemParamsSchema }),
  pauseRecurringSeriesController
);

recurringTasksRouter.post(
  "/:seriesId/resume",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: recurringSeriesItemParamsSchema }),
  resumeRecurringSeriesController
);

recurringTasksRouter.post(
  "/:seriesId/stop",
  authenticate,
  workspaceContext,
  requirePermission("task:update"),
  validate({ params: recurringSeriesItemParamsSchema }),
  stopRecurringSeriesController
);

recurringTasksRouter.post(
  "/:seriesId/generate-now",
  authenticate,
  workspaceContext,
  requirePermission("task:create"),
  validate({ params: recurringSeriesItemParamsSchema }),
  generateNowRecurringSeriesController
);

recurringTasksRouter.delete(
  "/:seriesId",
  authenticate,
  workspaceContext,
  requirePermission("task:delete"),
  validate({
    params: recurringSeriesItemParamsSchema,
    query: deleteRecurringSeriesQuerySchema,
  }),
  deleteRecurringSeriesController
);
