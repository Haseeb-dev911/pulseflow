import type { NextFunction, Request, Response } from "express";
import { getTenantResolvers } from "../shared/context/tenant-resolver.js";
import { AppError } from "../shared/errors/app-error.js";
import { isValidObjectId } from "./validate.js";

export async function workspaceContext(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      next(AppError.unauthorized("Authentication required."));
      return;
    }

    const validatedParams = req.validatedParams as
      | { workspaceId?: string }
      | undefined;
    const rawWorkspaceId =
      validatedParams?.workspaceId ?? req.params.workspaceId;
    const workspaceId = Array.isArray(rawWorkspaceId)
      ? rawWorkspaceId[0]
      : rawWorkspaceId;

    if (!workspaceId || !isValidObjectId(workspaceId)) {
      next(
        AppError.validation("Invalid workspaceId format.", [
          { field: "workspaceId", message: "Invalid ObjectId format." },
        ])
      );
      return;
    }

    const resolvers = getTenantResolvers();
    const workspace = await resolvers.findWorkspaceById(workspaceId);

    if (!workspace || workspace.isArchived) {
      next(AppError.notFound("Workspace not found."));
      return;
    }

    const membership = await resolvers.findActiveMembership(
      workspaceId,
      req.user.id
    );

    if (!membership || membership.inviteStatus !== "ACTIVE") {
      next(
        AppError.forbidden("You do not have access to this workspace.")
      );
      return;
    }

    req.workspace = workspace;
    req.membership = membership;
    next();
  } catch (err) {
    next(err);
  }
}
