import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { aiRateLimiter } from "../../middleware/rate-limit.js";
import { objectIdSchema, validate } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  ragChatController,
  ragGuestChatController,
  ragWorkspaceSummaryController,
} from "../controllers/rag.controller.js";
import {
  ragChatRequestSchema,
  ragGuestChatRequestSchema,
} from "../schemas/rag-chunk.schema.js";

const ragWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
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
 * rate limiting, and per-user resource ACL verification. Chat history is ephemeral.
 */
export const ragRouter = Router({ mergeParams: true });

ragRouter.get(
  "/summary",
  authenticate,
  workspaceContext,
  requirePermission("workspace:view"),
  aiRateLimiter,
  validate({
    params: ragWorkspaceParamsSchema,
  }),
  ragWorkspaceSummaryController
);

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
