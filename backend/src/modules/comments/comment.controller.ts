import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { commentService } from "./comment.service.js";
import type {
  CommentItemParamsDto,
  CommentTaskParamsDto,
  CreateCommentDto,
  ListWorkspaceCommentsQueryDto,
  UpdateCommentDto,
} from "./comment.validation.js";

export async function listWorkspaceCommentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListWorkspaceCommentsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const comments = await commentService.listRecentWorkspaceComments(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query.limit ?? 20
    );

    sendSuccess(res, { comments }, "Comments retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function listTaskCommentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<CommentTaskParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const comments = await commentService.listTaskComments(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId
    );

    sendSuccess(res, { comments }, "Task comments retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function createCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId } = getValidatedParams<CommentTaskParamsDto>(req);
    const body = getValidatedBody<CreateCommentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const comment = await commentService.createComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      taskId,
      body
    );

    sendCreated(res, { comment }, "Comment created successfully.");
  } catch (err) {
    next(err);
  }
}

export async function updateCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId, commentId } = getValidatedParams<CommentItemParamsDto>(req);
    const body = getValidatedBody<UpdateCommentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );

    const comment = await commentService.updateComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      commentId,
      body,
      taskId
    );

    sendSuccess(res, { comment }, "Comment updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function deleteCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { taskId, commentId } = getValidatedParams<CommentItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const canDeleteAnyTask = hasPermission(req.membership!.role, "task:delete");

    await commentService.deleteComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      canDeleteAnyTask,
      commentId,
      taskId
    );

    sendSuccess(res, null, "Comment deleted successfully.");
  } catch (err) {
    next(err);
  }
}
