import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { whiteboardService } from "./whiteboard.service.js";
import type {
  CreateWhiteboardCommentDto,
  CreateWhiteboardDto,
  CreateWhiteboardSnapshotDto,
  ListWhiteboardsQueryDto,
  SyncWhiteboardObjectsDto,
  UpdateWhiteboardCommentDto,
  UpdateWhiteboardDto,
  WhiteboardCommentParamsDto,
  WhiteboardItemParamsDto,
  WhiteboardSnapshotParamsDto,
} from "./whiteboard.validation.js";

export async function listWhiteboardsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListWhiteboardsQueryDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const boards = await whiteboardService.listWhiteboards(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      query
    );
    sendSuccess(res, boards, "Whiteboards retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function getWhiteboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const state = await whiteboardService.getWhiteboardWorkspaceState(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId
    );
    sendSuccess(res, state, "Whiteboard retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function createWhiteboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateWhiteboardDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const board = await whiteboardService.createWhiteboard(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      body
    );
    sendCreated(res, board, "Whiteboard created successfully.");
  } catch (error) {
    next(error);
  }
}

export async function updateWhiteboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const body = getValidatedBody<UpdateWhiteboardDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const board = await whiteboardService.updateWhiteboard(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      body
    );
    sendSuccess(res, board, "Whiteboard updated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteWhiteboardController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await whiteboardService.deleteWhiteboard(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId
    );
    sendSuccess(res, { id: boardId }, "Whiteboard deleted successfully.");
  } catch (error) {
    next(error);
  }
}

export async function syncWhiteboardObjectsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const body = getValidatedBody<SyncWhiteboardObjectsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const result = await whiteboardService.syncObjects(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      body
    );
    sendSuccess(res, result, "Whiteboard objects synchronized.");
  } catch (error) {
    next(error);
  }
}

export async function listWhiteboardSnapshotsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const snapshots = await whiteboardService.listSnapshots(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId
    );
    sendSuccess(res, { snapshots }, "Whiteboard snapshots retrieved.");
  } catch (error) {
    next(error);
  }
}

export async function createWhiteboardSnapshotController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const body = getValidatedBody<CreateWhiteboardSnapshotDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const snapshot = await whiteboardService.createSnapshot(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      body
    );
    sendCreated(res, { snapshot }, "Whiteboard snapshot created.");
  } catch (error) {
    next(error);
  }
}

export async function restoreWhiteboardSnapshotController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId, snapshotId } =
      getValidatedParams<WhiteboardSnapshotParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const result = await whiteboardService.restoreSnapshot(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      snapshotId
    );
    sendSuccess(res, result, "Whiteboard snapshot restored.");
  } catch (error) {
    next(error);
  }
}

export async function listWhiteboardCommentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const comments = await whiteboardService.listComments(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId
    );
    sendSuccess(res, { comments }, "Whiteboard comments retrieved.");
  } catch (error) {
    next(error);
  }
}

export async function createWhiteboardCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId } = getValidatedParams<WhiteboardItemParamsDto>(req);
    const body = getValidatedBody<CreateWhiteboardCommentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const comment = await whiteboardService.createComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      body
    );
    sendCreated(res, { comment }, "Whiteboard comment created.");
  } catch (error) {
    next(error);
  }
}

export async function updateWhiteboardCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId, commentId } =
      getValidatedParams<WhiteboardCommentParamsDto>(req);
    const body = getValidatedBody<UpdateWhiteboardCommentDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    const comment = await whiteboardService.updateComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      commentId,
      body
    );
    sendSuccess(res, { comment }, "Whiteboard comment updated.");
  } catch (error) {
    next(error);
  }
}

export async function deleteWhiteboardCommentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { boardId, commentId } =
      getValidatedParams<WhiteboardCommentParamsDto>(req);
    const canManageWorkspace = hasPermission(
      req.membership!.role,
      "workspace:manage"
    );
    await whiteboardService.deleteComment(
      req.workspace!.id,
      req.user!.id,
      canManageWorkspace,
      boardId,
      commentId
    );
    sendSuccess(res, { id: commentId }, "Whiteboard comment deleted.");
  } catch (error) {
    next(error);
  }
}
