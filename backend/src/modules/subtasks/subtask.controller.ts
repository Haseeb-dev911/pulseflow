import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { subtaskService } from "./subtask.service.js";
import type {
  CreateSubtaskDto,
  SubtaskCollectionParamsDto,
  SubtaskItemParamsDto,
  UpdateSubtaskDto,
} from "./subtask.validation.js";

export async function createSubtaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<SubtaskCollectionParamsDto>(req);
    const body = getValidatedBody<CreateSubtaskDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const subtask = await subtaskService.createSubtask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      body
    );

    sendCreated(res, { subtask }, "Subtask created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateSubtaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId, subtaskId } = getValidatedParams<SubtaskItemParamsDto>(req);
    const body = getValidatedBody<UpdateSubtaskDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const subtask = await subtaskService.updateSubtask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      subtaskId,
      body
    );

    sendSuccess(res, { subtask }, "Subtask updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteSubtaskController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId, subtaskId } = getValidatedParams<SubtaskItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    await subtaskService.deleteSubtask(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      subtaskId
    );

    sendSuccess(res, null, "Subtask deleted successfully.");
  } catch (err) {
    next(err);
  }
}
