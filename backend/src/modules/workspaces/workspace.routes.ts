import { Router } from "express";
import {
  authenticate,
  requireVerifiedEmail,
} from "../../middleware/authenticate.js";
import {
  requirePermission,
  requireWorkspaceOwner,
} from "../../middleware/authorize.js";
import { validateBody } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createWorkspaceController,
  deleteWorkspaceController,
  getWorkspaceController,
  getWorkspaceSnapshotController,
  listWorkspacesController,
  transferOwnershipController,
  updateWorkspaceController,
} from "./workspace.controller.js";
import {
  createWorkspaceSchema,
  transferOwnershipSchema,
  updateWorkspaceSchema,
} from "./workspace.validation.js";

export const workspacesRouter = Router();

workspacesRouter.get("/", authenticate, listWorkspacesController);

workspacesRouter.post(
  "/",
  authenticate,
  requireVerifiedEmail,
  validateBody(createWorkspaceSchema),
  createWorkspaceController
);

workspacesRouter.get(
  "/:workspaceId",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  getWorkspaceController
);

workspacesRouter.get(
  "/:workspaceId/snapshot",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  getWorkspaceSnapshotController
);

workspacesRouter.patch(
  "/:workspaceId",
  authenticate,
  workspaceContext,
  requirePermission("workspace:manage"),
  validateBody(updateWorkspaceSchema),
  updateWorkspaceController
);

workspacesRouter.delete(
  "/:workspaceId",
  authenticate,
  workspaceContext,
  requirePermission("workspace:delete"),
  requireWorkspaceOwner(),
  deleteWorkspaceController
);

workspacesRouter.post(
  "/:workspaceId/transfer-ownership",
  authenticate,
  workspaceContext,
  requireWorkspaceOwner(),
  validateBody(transferOwnershipSchema),
  transferOwnershipController
);
