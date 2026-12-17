import type { NextFunction, Request, Response } from "express";
import { getValidatedBody, getValidatedParams } from "../../middleware/validate.js";
import { sendSuccess } from "../../shared/utils/response.js";
import type {
  ValidatedRagChatBody,
  ValidatedRagGuestChatBody,
} from "../schemas/rag-chunk.schema.js";
import { ragRetrievalService } from "../services/rag-retrieval.service.js";
import { ragStructuredQueryService } from "../services/rag-structured-query.service.js";
import type { RagAclContext } from "../types/rag.types.js";

interface WorkspaceParams {
  workspaceId: string;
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

export async function ragWorkspaceSummaryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { workspaceId } = getValidatedParams<WorkspaceParams>(req);
    const acl: RagAclContext = {
      workspaceId,
      userId: req.user!.id,
      role: req.membership!.role,
      customPermissions: req.membership!.customPermissions,
    };

    const summary = await ragStructuredQueryService.getUserWorkloadSummary(acl);
    sendSuccess(res, summary, "Workspace AI workload summary fetched.");
  } catch (error) {
    next(error);
  }
}

/**
 * Authenticated workspace AI controller.
 * Always derives user identity and permissions from `req.user` and `req.membership`.
 * Chatbot messages remain ephemeral and are never persisted to MongoDB.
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
