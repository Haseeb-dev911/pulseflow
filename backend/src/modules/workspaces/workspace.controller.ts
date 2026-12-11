import type { NextFunction, Request, Response } from "express";
import { getValidatedBody } from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { workspaceService } from "./workspace.service.js";
import type {
  CreateWorkspaceDto,
  TransferOwnershipDto,
  UpdateWorkspaceDto,
} from "./workspace.validation.js";

export async function listWorkspacesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const workspaces = await workspaceService.listUserWorkspaces(req.user!.id);
    sendSuccess(res, { workspaces }, "Workspaces retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateWorkspaceDto>(req);
    const result = await workspaceService.createWorkspace(req.user!.id, body);
    sendCreated(res, result, "Workspace created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function getWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const workspace = await workspaceService.getWorkspace(req.workspace!.id);
    sendSuccess(res, { workspace }, "Workspace retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function getWorkspaceSnapshotController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const snapshot = await workspaceService.getWorkspaceSnapshot(
      req.workspace!.id,
      req.user!.id,
      req.membership!.role
    );
    sendSuccess(res, snapshot, "Workspace snapshot retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<UpdateWorkspaceDto>(req);
    const workspace = await workspaceService.updateWorkspace(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendSuccess(res, { workspace }, "Workspace updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteWorkspaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await workspaceService.deleteWorkspace(req.workspace!.id, req.user!.id);
    sendSuccess(res, null, "Workspace deleted successfully.");
  } catch (err) {
    next(err);
  }
}

export async function transferOwnershipController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<TransferOwnershipDto>(req);
    const result = await workspaceService.transferOwnership(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendSuccess(res, result, "Workspace ownership transferred successfully.");
  } catch (err) {
    next(err);
  }
}
