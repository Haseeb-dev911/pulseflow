import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createWhiteboardCommentController,
  createWhiteboardController,
  createWhiteboardSnapshotController,
  deleteWhiteboardCommentController,
  deleteWhiteboardController,
  getWhiteboardController,
  listWhiteboardCommentsController,
  listWhiteboardsController,
  listWhiteboardSnapshotsController,
  restoreWhiteboardSnapshotController,
  syncWhiteboardObjectsController,
  updateWhiteboardCommentController,
  updateWhiteboardController,
} from "./whiteboard.controller.js";
import {
  createWhiteboardCommentSchema,
  createWhiteboardSchema,
  createWhiteboardSnapshotSchema,
  listWhiteboardsQuerySchema,
  syncWhiteboardObjectsSchema,
  updateWhiteboardCommentSchema,
  updateWhiteboardSchema,
  whiteboardCommentParamsSchema,
  whiteboardItemParamsSchema,
  whiteboardSnapshotParamsSchema,
  whiteboardWorkspaceParamsSchema,
} from "./whiteboard.validation.js";

export const whiteboardsRouter = Router({ mergeParams: true });

whiteboardsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({
    params: whiteboardWorkspaceParamsSchema,
    query: listWhiteboardsQuerySchema,
  }),
  listWhiteboardsController
);

whiteboardsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("doc:create"),
  validate({
    params: whiteboardWorkspaceParamsSchema,
    body: createWhiteboardSchema,
  }),
  createWhiteboardController
);

whiteboardsRouter.get(
  "/:boardId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: whiteboardItemParamsSchema }),
  getWhiteboardController
);

whiteboardsRouter.patch(
  "/:boardId",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({
    params: whiteboardItemParamsSchema,
    body: updateWhiteboardSchema,
  }),
  updateWhiteboardController
);

whiteboardsRouter.delete(
  "/:boardId",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({ params: whiteboardItemParamsSchema }),
  deleteWhiteboardController
);

whiteboardsRouter.put(
  "/:boardId/objects/batch",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({
    params: whiteboardItemParamsSchema,
    body: syncWhiteboardObjectsSchema,
  }),
  syncWhiteboardObjectsController
);

whiteboardsRouter.get(
  "/:boardId/snapshots",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: whiteboardItemParamsSchema }),
  listWhiteboardSnapshotsController
);

whiteboardsRouter.post(
  "/:boardId/snapshots",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({
    params: whiteboardItemParamsSchema,
    body: createWhiteboardSnapshotSchema,
  }),
  createWhiteboardSnapshotController
);

whiteboardsRouter.post(
  "/:boardId/snapshots/:snapshotId/restore",
  authenticate,
  workspaceContext,
  requirePermission("doc:edit"),
  validate({ params: whiteboardSnapshotParamsSchema }),
  restoreWhiteboardSnapshotController
);

whiteboardsRouter.get(
  "/:boardId/comments",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: whiteboardItemParamsSchema }),
  listWhiteboardCommentsController
);

whiteboardsRouter.post(
  "/:boardId/comments",
  authenticate,
  workspaceContext,
  requirePermission("comment:create"),
  validate({
    params: whiteboardItemParamsSchema,
    body: createWhiteboardCommentSchema,
  }),
  createWhiteboardCommentController
);

whiteboardsRouter.patch(
  "/:boardId/comments/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({
    params: whiteboardCommentParamsSchema,
    body: updateWhiteboardCommentSchema,
  }),
  updateWhiteboardCommentController
);

whiteboardsRouter.delete(
  "/:boardId/comments/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("doc:view"),
  validate({ params: whiteboardCommentParamsSchema }),
  deleteWhiteboardCommentController
);
