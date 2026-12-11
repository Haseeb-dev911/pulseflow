import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { spaceService } from "./space.service.js";
import type {
  AddSpaceMemberDto,
  CreateSpaceDto,
  ListSpacesQueryDto,
  UpdateSpaceDto,
} from "./space.validation.js";

export async function listSpacesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListSpacesQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const spaces = await spaceService.listSpaces(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query.isArchived
    );
    sendSuccess(res, { spaces }, "Spaces retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createSpaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateSpaceDto>(req);
    const space = await spaceService.createSpace(
      req.workspace!.id,
      req.user!.id,
      body
    );
    sendCreated(res, { space }, "Space created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateSpaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { spaceId } = getValidatedParams<{
      workspaceId: string;
      spaceId: string;
    }>(req);
    const body = getValidatedBody<UpdateSpaceDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const space = await spaceService.updateSpace(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId,
      body
    );
    sendSuccess(res, { space }, "Space updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function archiveSpaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { spaceId } = getValidatedParams<{
      workspaceId: string;
      spaceId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const space = await spaceService.archiveSpace(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId
    );
    sendSuccess(res, { space }, "Space archived successfully.");
  } catch (err) {
    next(err);
  }
}

export async function restoreSpaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { spaceId } = getValidatedParams<{
      workspaceId: string;
      spaceId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const space = await spaceService.restoreSpace(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId
    );
    sendSuccess(res, { space }, "Space restored successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteSpaceController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { spaceId } = getValidatedParams<{
      workspaceId: string;
      spaceId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await spaceService.deleteSpace(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId
    );
    sendSuccess(res, null, "Space deleted successfully.");
  } catch (err) {
    next(err);
  }
}

export async function addSpaceMemberController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { spaceId } = getValidatedParams<{
      workspaceId: string;
      spaceId: string;
    }>(req);
    const body = getValidatedBody<AddSpaceMemberDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const space = await spaceService.addSpaceMember(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId,
      body.userId
    );
    sendSuccess(res, { space }, "Member added to space successfully.");
  } catch (err) {
    next(err);
  }
}

export async function removeSpaceMemberController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { spaceId, userId } = getValidatedParams<{
      workspaceId: string;
      spaceId: string;
      userId: string;
    }>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const space = await spaceService.removeSpaceMember(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId,
      userId
    );
    sendSuccess(res, { space }, "Member removed from space successfully.");
  } catch (err) {
    next(err);
  }
}
