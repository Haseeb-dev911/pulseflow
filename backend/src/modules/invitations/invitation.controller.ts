import type { NextFunction, Request, Response } from "express";
import { setAuthCookies } from "../../config/cookies.js";
import {
  getValidatedBody,
  getValidatedParams,
  getValidatedQuery,
} from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { invitationService } from "./invitation.service.js";
import type {
  AcceptInvitationDto,
  CreateInvitationDto,
  DeclineInvitationDto,
  PreviewInvitationQueryDto,
} from "./invitation.validation.js";

export async function listWorkspaceInvitationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invitations = await invitationService.listWorkspaceInvitations(
      req.workspace!.id
    );
    sendSuccess(
      res,
      { invitations },
      "Workspace invitations retrieved successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function createInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<CreateInvitationDto>(req);
    const invitation = await invitationService.createInvitation(
      req.workspace!.id,
      req.user!.id,
      body,
      req.membership!
    );
    sendCreated(res, { invitation }, "Workspace invitation sent successfully.");
  } catch (err) {
    next(err);
  }
}

export async function resendInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { invitationId } = getValidatedParams<{
      workspaceId: string;
      invitationId: string;
    }>(req);
    const invitation = await invitationService.resendInvitation(
      req.workspace!.id,
      req.user!.id,
      invitationId
    );
    sendSuccess(res, { invitation }, "Invitation resent successfully.");
  } catch (err) {
    next(err);
  }
}

export async function revokeInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { invitationId } = getValidatedParams<{
      workspaceId: string;
      invitationId: string;
    }>(req);
    await invitationService.revokeInvitation(
      req.workspace!.id,
      req.user!.id,
      invitationId
    );
    sendSuccess(res, null, "Invitation revoked successfully.");
  } catch (err) {
    next(err);
  }
}

export async function previewInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token } = getValidatedQuery<PreviewInvitationQueryDto>(req);
    const preview = await invitationService.previewInvitation(token);
    sendSuccess(res, preview, "Invitation preview retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function listPendingInvitationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invitations = await invitationService.listPendingForUser(
      req.user!.email
    );
    sendSuccess(
      res,
      { invitations },
      "Pending invitations retrieved successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<AcceptInvitationDto>(req);
    const result = await invitationService.acceptInvitation(
      body,
      req.user ? { id: req.user.id, email: req.user.email } : undefined,
      {
        userAgent: req.get("user-agent"),
        ipAddress: req.ip,
      }
    );

    if (result.tokens) {
      setAuthCookies(res, result.tokens);
      sendSuccess(
        res,
        {
          user: result.user,
          workspace: result.workspace,
          membership: result.membership,
          csrfToken: result.tokens.csrfToken,
        },
        "Invitation accepted and account created successfully."
      );
      return;
    }

    sendSuccess(
      res,
      {
        user: result.user,
        workspace: result.workspace,
        membership: result.membership,
      },
      "Invitation accepted successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function declineInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<DeclineInvitationDto>(req);
    await invitationService.declineInvitation(
      body,
      req.user ? { id: req.user.id, email: req.user.email } : undefined
    );
    sendSuccess(res, null, "Invitation declined successfully.");
  } catch (err) {
    next(err);
  }
}
