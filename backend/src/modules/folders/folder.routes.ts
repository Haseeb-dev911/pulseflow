import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  archiveFolderController,
  createFolderController,
  deleteFolderController,
  listFoldersController,
  restoreFolderController,
  updateFolderController,
} from "./folder.controller.js";
import {
  createFolderSchema,
  deleteFolderQuerySchema,
  folderCollectionParamsSchema,
  folderItemParamsSchema,
  listFoldersQuerySchema,
  updateFolderSchema,
} from "./folder.validation.js";

export const foldersRouter = Router({ mergeParams: true });

foldersRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("space:view"),
  validate({
    params: folderCollectionParamsSchema,
    query: listFoldersQuerySchema,
  }),
  listFoldersController
);

foldersRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("folder:create"),
  validate({
    params: folderCollectionParamsSchema,
    body: createFolderSchema,
  }),
  createFolderController
);

foldersRouter.patch(
  "/:folderId",
  authenticate,
  workspaceContext,
  requirePermission("folder:update"),
  validate({
    params: folderItemParamsSchema,
    body: updateFolderSchema,
  }),
  updateFolderController
);

foldersRouter.post(
  "/:folderId/archive",
  authenticate,
  workspaceContext,
  requirePermission("folder:update"),
  validate({ params: folderItemParamsSchema }),
  archiveFolderController
);

foldersRouter.post(
  "/:folderId/restore",
  authenticate,
  workspaceContext,
  requirePermission("folder:update"),
  validate({ params: folderItemParamsSchema }),
  restoreFolderController
);

foldersRouter.delete(
  "/:folderId",
  authenticate,
  workspaceContext,
  requirePermission("folder:delete"),
  validate({
    params: folderItemParamsSchema,
    query: deleteFolderQuerySchema,
  }),
  deleteFolderController
);
