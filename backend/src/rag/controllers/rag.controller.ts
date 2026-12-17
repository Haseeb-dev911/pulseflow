import type { NextFunction, Request, Response } from "express";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { sendPaginated, sendSuccess } from "../../shared/utils/response.js";
import type {
  ValidatedRagChatBody,
  ValidatedRagGuestChatBody,
} from "../schemas/rag-chunk.schema.js";
import { ragRetrievalService } from "../services/rag-retrieval.service.js";
import type { RagAclContext } from "../types/rag.types.js";

interface WorkspaceParams {
  workspaceId: string;
}

interface ConversationParams {
  workspaceId: string;
  conversationId: string;
}

interface ListConversationsQuery {
  page?: number;
  limit?: number;
}

export async function ragGuestChatController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<ValidatedRagGuestChatBody>(req);
    const result = await ragRetrievalService.answerGuestQuestion(body);
    sendSuccess(res, result, "Guest AI response generated successfully.");
  } catch (error) {
    next(error);
  }
}

/**
 * Authenticated workspace AI controller.
 * Always derives user identity and permissions from `req.user` and `req.membership`.
 */
export async function ragChatController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workspaceId } = getValidatedParams<WorkspaceParams>(req);
    const body = getValidatedBody<ValidatedRagChatBody>(req);

    const acl: RagAclContext = {
      workspaceId,
      userId: req.user!.id,
      role: req.membership!.role,
      customPermissions: req.membership!.customPermissions,
    };

    const result = await ragRetrievalService.answerWorkspaceQuestion(acl, body);
    sendSuccess(res, result, "AI response generated successfully.");
  } catch (error) {
    next(error);
  }
}

export async function listRagConversationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workspaceId } = getValidatedParams<WorkspaceParams>(req);
    const query = getValidatedQuery<ListConversationsQuery>(req);
    const { conversations, meta } = await ragRetrievalService.listConversations(
      workspaceId,
      req.user!.id,
      query
    );
    sendPaginated(
      res,
      conversations,
      meta,
      "AI conversations retrieved successfully."
    );
  } catch (error) {
    next(error);
  }
}

export async function getRagConversationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workspaceId, conversationId } =
      getValidatedParams<ConversationParams>(req);
    const conversation = await ragRetrievalService.getConversation(
      workspaceId,
      req.user!.id,
      conversationId
    );
    sendSuccess(res, conversation, "AI conversation retrieved successfully.");
  } catch (error) {
    next(error);
  }
}

export async function deleteRagConversationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workspaceId, conversationId } =
      getValidatedParams<ConversationParams>(req);
    await ragRetrievalService.deleteConversation(
      workspaceId,
      req.user!.id,
      conversationId
    );
    sendSuccess(res, { id: conversationId }, "AI conversation deleted.");
  } catch (error) {
    next(error);
  }
}
