import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { aiRateLimiter } from "../../middleware/rate-limit.js";
import { objectIdSchema, validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  deleteRagConversationController,
  getRagConversationController,
  listRagConversationsController,
  ragChatController,
  ragGuestChatController,
} from "../controllers/rag.controller.js";
import {
  ragChatRequestSchema,
  ragConversationParamsSchema,
  ragGuestChatRequestSchema,
} from "../schemas/rag-chunk.schema.js";

const ragWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

const listRagConversationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

/**
 * Public Guest AI router (`/api/v1/ai`).
 * Strictly isolated from MongoDB application data and workspace vectors.
 */
export const guestRagRouter = Router();

guestRagRouter.post(
  "/guest/chat",
  aiRateLimiter,
  validate({
    body: ragGuestChatRequestSchema,
  }),
  ragGuestChatController
);

/**
 * Authenticated workspace AI router (`/api/v1/workspaces/:workspaceId/ai`).
 * Enforces `authenticate`, `workspaceContext`, `requirePermission("workspace:view")`,
 * rate limiting, and per-user resource ACL verification.
 */
export const ragRouter = Router({ mergeParams: true });

ragRouter.post(
  "/chat",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  aiRateLimiter,
  validate({
    params: ragWorkspaceParamsSchema,
    body: ragChatRequestSchema,
  }),
  ragChatController
);

ragRouter.get(
  "/conversations",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: ragWorkspaceParamsSchema,
    query: listRagConversationsQuerySchema,
  }),
  listRagConversationsController
);

ragRouter.get(
  "/conversations/:conversationId",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: ragConversationParamsSchema,
  }),
  getRagConversationController
);

ragRouter.delete(
  "/conversations/:conversationId",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  validate({
    params: ragConversationParamsSchema,
  }),
  deleteRagConversationController
);
