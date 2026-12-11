import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { listService } from "./list.service.js";
import type {
  CreateListDto,
  ListCollectionParamsDto,
  ListItemParamsDto,
  ListListsQueryDto,
  UpdateListDto,
} from "./list.validation.js";

export async function listListsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const params = getValidatedParams<ListCollectionParamsDto>(req);
    const query = getValidatedQuery<ListListsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    if (params.spaceId && query.spaceId && params.spaceId !== query.spaceId) {
      throw AppError.validation("Mismatched spaceId between path and query.", [
        { field: "spaceId", message: "Path and query spaceId must match." },
      ]);
    }

    const folderId =
      query.folderId === "null" ? null : query.folderId;

    const lists = await listService.listLists(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      {
        spaceId: params.spaceId ?? query.spaceId,
        folderId,
        isArchived: query.isArchived,
      }
    );
    sendSuccess(res, { lists }, "Lists retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createListController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const params = getValidatedParams<ListCollectionParamsDto>(req);
    const body = getValidatedBody<CreateListDto>(req);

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
    const list = await listService.createList(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      spaceId,
      body
    );
    sendCreated(res, { list }, "List created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateListController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { listId, spaceId } = getValidatedParams<ListItemParamsDto>(req);
    const body = getValidatedBody<UpdateListDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const list = await listService.updateList(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      listId,
      body,
      spaceId
    );
    sendSuccess(res, { list }, "List updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function archiveListController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { listId, spaceId } = getValidatedParams<ListItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const list = await listService.archiveList(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      listId,
      spaceId
    );
    sendSuccess(res, { list }, "List archived successfully.");
  } catch (err) {
    next(err);
  }
}

export async function restoreListController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { listId, spaceId } = getValidatedParams<ListItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const list = await listService.restoreList(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      listId,
      spaceId
    );
    sendSuccess(res, { list }, "List restored successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteListController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { listId, spaceId } = getValidatedParams<ListItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await listService.deleteList(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      listId,
      spaceId
    );
    sendSuccess(res, null, "List deleted successfully.");
  } catch (err) {
    next(err);
  }
}
