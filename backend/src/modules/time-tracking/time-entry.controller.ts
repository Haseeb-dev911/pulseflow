import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/utils/response.js";
import { timeEntryService } from "./time-entry.service.js";
import type {
  CreateManualTimeEntryDto,
  ListTimeEntriesQueryDto,
  StartTimerDto,
  TimeEntryItemParamsDto,
  UpdateTimeEntryDto,
} from "./time-entry.validation.js";

export async function listTimeEntriesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListTimeEntriesQueryDto>(req);
    const { items, meta } = await timeEntryService.listTimeEntries(
      req.workspace!.id,
      req.user!.id,
      req.membership!.role,
      query
    );

    sendPaginated(res, items, meta, "Time entries retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function getActiveTimerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const timeEntry = await timeEntryService.getActiveTimer(
      req.workspace!.id,
      req.user!.id
    );

    sendSuccess(res, { timeEntry }, "Active timer retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function startTimerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<StartTimerDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const timeEntry = await timeEntryService.startTimer(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );

    sendCreated(res, { timeEntry }, "Timer started successfully.");
  } catch (err) {
    next(err);
  }
}

export async function stopTimerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { entryId } = getValidatedParams<TimeEntryItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const timeEntry = await timeEntryService.stopTimer(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      entryId
    );

    sendSuccess(res, { timeEntry }, "Timer stopped successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createManualTimeEntryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateManualTimeEntryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const timeEntry = await timeEntryService.createManualEntry(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );

    sendCreated(res, { timeEntry }, "Time entry created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateTimeEntryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { entryId } = getValidatedParams<TimeEntryItemParamsDto>(req);
    const body = getValidatedBody<UpdateTimeEntryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";

    const timeEntry = await timeEntryService.updateTimeEntry(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      entryId,
      body,
      isOwner
    );

    sendSuccess(res, { timeEntry }, "Time entry updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function getTeamWorkloadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const workload = await timeEntryService.getTeamWorkload(req.workspace!.id);
    sendSuccess(res, workload, "Team workload retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteTimeEntryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { entryId } = getValidatedParams<TimeEntryItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const isOwner = req.membership!.role === "OWNER";

    await timeEntryService.deleteTimeEntry(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      entryId,
      isOwner
    );

    sendSuccess(res, null, "Time entry deleted successfully.");
  } catch (err) {
    next(err);
  }
}
