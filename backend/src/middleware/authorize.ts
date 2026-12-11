import type { NextFunction, Request, Response } from "express";
import {
  hasAllPermissions,
  hasAnyPermission,
  type Permission,
} from "../shared/constants/rbac.js";
import { AppError } from "../shared/errors/app-error.js";

export function requirePermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.membership) {
      next(
        AppError.forbidden(
          "Workspace membership context is required for authorization."
        )
      );
      return;
    }

    if (!hasAllPermissions(req.membership.role, permissions)) {
      next(
        AppError.forbidden(
          "You do not have the required permission to perform this action."
        )
      );
      return;
    }

    next();
  };
}

export function requireAnyPermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.membership) {
      next(
        AppError.forbidden(
          "Workspace membership context is required for authorization."
        )
      );
      return;
    }

    if (!hasAnyPermission(req.membership.role, permissions)) {
      next(
        AppError.forbidden(
          "You do not have permission to perform this action."
        )
      );
      return;
    }

    next();
  };
}

export function requireWorkspaceOwner() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.membership || req.membership.role !== "OWNER") {
      next(
        AppError.forbidden(
          "Only the workspace owner can perform this action."
        )
      );
      return;
    }

    next();
  };
}
