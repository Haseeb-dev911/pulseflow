import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { customStatusService } from "./custom-status.service.js";
import type {
  CreateCustomStatusDto,
  ListCustomStatusesQueryDto,
  UpdateCustomStatusDto,
} from "./custom-status.validation.js";

export async function listCustomStatusesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListCustomStatusesQueryDto>(req);
    const statuses = await customStatusService.listStatuses(
      req.workspace!.id,
      query.spaceId
    );
    sendSuccess(res, { statuses }, "Custom statuses retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createCustomStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateCustomStatusDto>(req);
    const status = await customStatusService.createStatus(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendCreated(res, { status }, "Custom status created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateCustomStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { statusId } = getValidatedParams<{
      workspaceId: string;
      statusId: string;
    }>(req);
    const body = getValidatedBody<UpdateCustomStatusDto>(req);
    const status = await customStatusService.updateStatus(
      req.workspace!.id,
      req.user!.id,
      statusId,
      body
    );
    sendSuccess(res, { status }, "Custom status updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteCustomStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { statusId } = getValidatedParams<{
      workspaceId: string;
      statusId: string;
    }>(req);
    await customStatusService.deleteStatus(
      req.workspace!.id,
      req.user!.id,
      statusId
    );
    sendSuccess(res, null, "Custom status deleted successfully.");
  } catch (err) {
    next(err);
  }
}
