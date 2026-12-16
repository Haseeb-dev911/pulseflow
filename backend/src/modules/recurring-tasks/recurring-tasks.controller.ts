import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { recurringTasksService } from "./recurring-tasks.service.js";
import type {
  CalendarPreviewQueryDto,
  CreateRecurringSeriesDto,
  DeleteRecurringSeriesQueryDto,
  ListRecurringSeriesQueryDto,
  UpdateRecurringSeriesDto,
} from "./recurring-series.validation.js";

export async function listRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListRecurringSeriesQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const series = await recurringTasksService.listSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );
    sendSuccess(res, { series }, "Recurring task series retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function listRecurringCalendarPreviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<CalendarPreviewQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const occurrences = await recurringTasksService.listCalendarPreviews(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );
    sendSuccess(
      res,
      { occurrences },
      "Upcoming recurring occurrences retrieved successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function getRecurringSeriesDetailController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const detail = await recurringTasksService.getSeriesDetail(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      seriesId
    );
    sendSuccess(res, detail, "Recurring task series details retrieved.");
  } catch (err) {
    next(err);
  }
}

export async function createRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateRecurringSeriesDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const canAssignTask = hasPermission(req.membership!, "task:assign");

    const result = await recurringTasksService.createSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canAssignTask,
      body
    );

    sendCreated(res, result, "Recurring task series created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const body = getValidatedBody<UpdateRecurringSeriesDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const canAssignTask = hasPermission(req.membership!, "task:assign");
    const isOwner = req.membership!.role === "OWNER";

    const result = await recurringTasksService.updateSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canAssignTask,
      isOwner,
      seriesId,
      body
    );
    sendSuccess(res, result, "Recurring task series updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function pauseRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";
    const series = await recurringTasksService.pauseSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      isOwner,
      seriesId
    );
    sendSuccess(res, { series }, "Recurring task series paused.");
  } catch (err) {
    next(err);
  }
}

export async function resumeRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";
    const series = await recurringTasksService.resumeSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      isOwner,
      seriesId
    );
    sendSuccess(res, { series }, "Recurring task series resumed.");
  } catch (err) {
    next(err);
  }
}

export async function stopRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";
    const series = await recurringTasksService.stopSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      isOwner,
      seriesId
    );
    sendSuccess(res, { series }, "Recurring task series stopped.");
  } catch (err) {
    next(err);
  }
}

export async function generateNowRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const detail = await recurringTasksService.getSeriesDetail(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      seriesId
    );
    const isOwner = req.membership!.role === "OWNER";
    if (
      detail.series.createdById !== req.user!.id &&
      !isOwner
    ) {
      // Reuse permission consistency via pause/update guard
      const { AppError } = await import("../../shared/errors/app-error.js");
      throw AppError.forbidden(
        "Only the recurring series creator or workspace owner can trigger generation."
      );
    }

    const result = await recurringTasksService.generateNextOccurrenceForSeries(
      req.workspace!.id,
      seriesId,
      {
        actorId: req.user!.id,
        notifyAsScheduled: true,
      }
    );
    sendSuccess(res, result, "Recurring occurrence processed.");
  } catch (err) {
    next(err);
  }
}

export async function deleteRecurringSeriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { seriesId } = getValidatedParams<{
      workspaceId: string;
      seriesId: string;
    }>(req);
    const { deleteOccurrences } = getValidatedQuery<DeleteRecurringSeriesQueryDto>(
      req
    );
    const canManageWorkspace = hasPermission(
      req.membership!,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";
    await recurringTasksService.deleteSeries(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      isOwner,
      seriesId,
      deleteOccurrences
    );
    sendSuccess(res, null, "Recurring task series deleted successfully.");
  } catch (err) {
    next(err);
  }
}
