import { Router } from "express";
import {
  authenticate,
  optionalAuthenticate,
} from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { inviteRateLimiter } from "../../middleware/rate-limit.js";
import { validate, validateBody, validateQuery } from "../../middleware/validate.js";
import { workspaceContext } from "../../middleware/workspace-context.js";
import {
  acceptInvitationController,
  createInvitationController,
  declineInvitationController,
  listPendingInvitationsController,
  listWorkspaceInvitationsController,
  previewInvitationController,
  resendInvitationController,
  revokeInvitationController,
} from "./invitation.controller.js";
import {
  acceptInvitationSchema,
  createInvitationSchema,
  declineInvitationSchema,
  invitationParamsSchema,
  previewInvitationQuerySchema,
} from "./invitation.validation.js";

export const workspaceInvitationsRouter = Router({ mergeParams: true });

workspaceInvitationsRouter.get(
  "/",
  authenticate,
  workspaceContext,
  requirePermission("member:invite"),
  listWorkspaceInvitationsController
);

workspaceInvitationsRouter.post(
  "/",
  inviteRateLimiter,
  authenticate,
  workspaceContext,
  requirePermission("member:invite"),
  validateBody(createInvitationSchema),
  createInvitationController
);

workspaceInvitationsRouter.post(
  "/:invitationId/resend",
  inviteRateLimiter,
  authenticate,
  workspaceContext,
  requirePermission("member:invite"),
  validate({ params: invitationParamsSchema }),
  resendInvitationController
);

workspaceInvitationsRouter.delete(
  "/:invitationId",
  authenticate,
  workspaceContext,
  requirePermission("member:invite"),
  validate({ params: invitationParamsSchema }),
  revokeInvitationController
);

export const userInvitationsRouter = Router();

userInvitationsRouter.get(
  "/preview",
  validateQuery(previewInvitationQuerySchema),
  previewInvitationController
);

userInvitationsRouter.get(
  "/pending",
  authenticate,
  listPendingInvitationsController
);

userInvitationsRouter.post(
  "/accept",
  optionalAuthenticate,
  validateBody(acceptInvitationSchema),
  acceptInvitationController
);

userInvitationsRouter.post(
  "/decline",
  optionalAuthenticate,
  validateBody(declineInvitationSchema),
  declineInvitationController
);
