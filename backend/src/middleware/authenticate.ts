import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { COOKIE_NAMES } from "../config/cookies.js";
import { env, isTest } from "../config/env.js";
import { getTenantResolvers } from "../shared/context/tenant-resolver.js";
import { AppError, ErrorCode } from "../shared/errors/app-error.js";

export interface AccessTokenPayload {
  sub: string;
  type: "access";
  iat?: number;
  exp?: number;
}

export function extractAccessTokenFromRequest(req: Request): string | null {
  const cookieToken = req.cookies?.[COOKIE_NAMES.ACCESS_TOKEN];
  if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  if (isTest) {
    const authHeader = req.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const bearer = authHeader.slice(7).trim();
      if (bearer.length > 0) {
        return bearer;
      }
    }
  }

  return null;
}

function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      decoded.type !== "access" ||
      typeof decoded.sub !== "string" ||
      decoded.sub.length === 0
    ) {
      throw AppError.unauthorized("Invalid access token payload.");
    }
    return decoded as AccessTokenPayload;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    if (err instanceof jwt.TokenExpiredError) {
      throw AppError.unauthorized(
        "Access token has expired.",
        ErrorCode.TOKEN_EXPIRED
      );
    }
    throw AppError.unauthorized("Invalid authentication token.");
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractAccessTokenFromRequest(req);
    if (!token) {
      next(AppError.unauthorized("Authentication required."));
      return;
    }

    const payload = verifyAccessToken(token);
    const resolvers = getTenantResolvers();
    const user = await resolvers.findUserById(payload.sub);

    if (!user) {
      next(AppError.unauthorized("User account not found."));
      return;
    }

    if (user.status === "SUSPENDED") {
      next(
        AppError.forbidden(
          "Your account has been suspended.",
          ErrorCode.ACCOUNT_SUSPENDED
        )
      );
      return;
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractAccessTokenFromRequest(req);
    if (!token) {
      next();
      return;
    }

    const payload = verifyAccessToken(token);
    const resolvers = getTenantResolvers();
    const user = await resolvers.findUserById(payload.sub);

    if (user && user.status !== "SUSPENDED") {
      req.user = user;
    }
    next();
  } catch {
    next();
  }
}

export function requireVerifiedEmail(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    next(AppError.unauthorized("Authentication required."));
    return;
  }
  if (!req.user.emailVerified) {
    next(
      AppError.forbidden(
        "Please verify your email address before continuing.",
        ErrorCode.EMAIL_NOT_VERIFIED
      )
    );
    return;
  }
  next();
}
