import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  createCommentController,
  deleteCommentController,
  listTaskCommentsController,
  listWorkspaceCommentsController,
  updateCommentController,
} from "./comment.controller.js";
import {
  commentItemParamsSchema,
  commentTaskParamsSchema,
  commentWorkspaceParamsSchema,
  createCommentSchema,
  listWorkspaceCommentsQuerySchema,
  updateCommentSchema,
} from "./comment.validation.js";

export const workspaceCommentsRouter = Router({ mergeParams: true });

workspaceCommentsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: commentWorkspaceParamsSchema,
    query: listWorkspaceCommentsQuerySchema,
  }),
  listWorkspaceCommentsController
);

workspaceCommentsRouter.patch(
  "/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: commentItemParamsSchema,
    body: updateCommentSchema,
  }),
  updateCommentController
);

workspaceCommentsRouter.delete(
  "/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: commentItemParamsSchema }),
  deleteCommentController
);

export const taskCommentsRouter = Router({ mergeParams: true });

taskCommentsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: commentTaskParamsSchema }),
  listTaskCommentsController
);

taskCommentsRouter.post(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("comment:create"),
  validate({
    params: commentTaskParamsSchema,
    body: createCommentSchema,
  }),
  createCommentController
);

taskCommentsRouter.patch(
  "/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({
    params: commentItemParamsSchema,
    body: updateCommentSchema,
  }),
  updateCommentController
);

taskCommentsRouter.delete(
  "/:commentId",
  authenticate,
  workspaceContext,
  requirePermission("task:view"),
  validate({ params: commentItemParamsSchema }),
  deleteCommentController
);
