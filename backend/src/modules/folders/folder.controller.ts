import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { folderService } from "./folder.service.js";
import type {
  CreateFolderDto,
  DeleteFolderQueryDto,
  FolderCollectionParamsDto,
  FolderItemParamsDto,
  ListFoldersQueryDto,
  UpdateFolderDto,
} from "./folder.validation.js";

export async function listFoldersController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const params = getValidatedParams<FolderCollectionParamsDto>(req);
    const query = getValidatedQuery<ListFoldersQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    if (params.spaceId && query.spaceId && params.spaceId !== query.spaceId) {
      throw AppError.validation("Mismatched spaceId between path and query.", [
        { field: "spaceId", message: "Path and query spaceId must match." },
      ]);
    }

    const folders = await folderService.listFolders(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      {
        spaceId: params.spaceId ?? query.spaceId,
        isArchived: query.isArchived,
      }
    );
    sendSuccess(res, { folders }, "Folders retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const params = getValidatedParams<FolderCollectionParamsDto>(req);
    const body = getValidatedBody<CreateFolderDto>(req);

    if (params.spaceId && body.spaceId && params.spaceId !== body.spaceId) {
      throw AppError.validation("Mismatched spaceId between path and body.", [
        { field: "spaceId", message: "Path and body spaceId must match." },
      ]);
    }

    const spaceId = params.spaceId ?? body.spaceId;
    if (!spaceId) {
      throw AppError.validation("Validation failed.", [
        { field: "spaceId", message: "spaceId is required." },
      ]);
    }

    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const folder = await folderService.createFolder(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId,
      body
    );
    sendCreated(res, { folder }, "Folder created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { folderId, spaceId } = getValidatedParams<FolderItemParamsDto>(req);
    const body = getValidatedBody<UpdateFolderDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const folder = await folderService.updateFolder(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      folderId,
      body,
      spaceId
    );
    sendSuccess(res, { folder }, "Folder updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function archiveFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { folderId, spaceId } = getValidatedParams<FolderItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const folder = await folderService.archiveFolder(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      folderId,
      spaceId
    );
    sendSuccess(res, { folder }, "Folder archived successfully.");
  } catch (err) {
    next(err);
  }
}

export async function restoreFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { folderId, spaceId } = getValidatedParams<FolderItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const folder = await folderService.restoreFolder(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      folderId,
      spaceId
    );
    sendSuccess(res, { folder }, "Folder restored successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { folderId, spaceId } = getValidatedParams<FolderItemParamsDto>(req);
    const { deleteLists } = getValidatedQuery<DeleteFolderQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await folderService.deleteFolder(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      folderId,
      deleteLists,
      spaceId
    );
    sendSuccess(res, null, "Folder deleted successfully.");
  } catch (err) {
    next(err);
  }
}
