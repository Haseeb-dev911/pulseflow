import type { NextFunction, Request, Response } from "express";
import { COOKIE_NAMES } from "../config/cookies.js";
import { AppError, ErrorCode } from "../shared/errors/app-error.js";
import { timingSafeCompare } from "../shared/utils/crypto.js";
import { extractAccessTokenFromRequest } from "./authenticate.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const ALWAYS_EXEMPT_POST_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/signup",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/reset-password",
  "/api/v1/auth/verify-email",
  "/api/v1/auth/resend-verification",
]);

function normalizePath(req: Request): string {
  const raw = req.originalUrl.split("?")[0] ?? req.path;
  if (raw.length > 1 && raw.endsWith("/")) {
    return raw.slice(0, -1);
  }
  return raw;
}

function isCsrfExempt(req: Request): boolean {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return true;
  }

  if (req.method.toUpperCase() !== "POST") {
    return false;
  }

  const normalizedPath = normalizePath(req);

  if (ALWAYS_EXEMPT_POST_PATHS.has(normalizedPath)) {
    return true;
  }

  const hasAuthToken = extractAccessTokenFromRequest(req) !== null;

  if (!hasAuthToken && normalizedPath === "/api/v1/invitations/accept") {
    return true;
  }

  if (!hasAuthToken && normalizedPath.startsWith("/api/v1/public/forms/")) {
    return true;
  }

  if (!hasAuthToken && normalizedPath === "/api/v1/ai/guest/chat") {
    return true;
  }

  if (
    !hasAuthToken &&
    normalizedPath === "/api/v1/invitations/decline" &&
    typeof req.body === "object" &&
    req.body !== null &&
    typeof (req.body as { token?: unknown }).token === "string" &&
    (req.body as { token: string }).token.trim().length > 0
  ) {
    return true;
  }

  return false;
}

/**
 * Double-submit cookie CSRF protection (`pf_csrf_token` cookie vs `X-CSRF-Token` header).
 */
export function csrfProtection(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (isCsrfExempt(req)) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[COOKIE_NAMES.CSRF_TOKEN];
  const headerToken = req.get("x-csrf-token");

  if (
    typeof cookieToken !== "string" ||
    cookieToken.length === 0 ||
    typeof headerToken !== "string" ||
    headerToken.length === 0 ||
    !timingSafeCompare(cookieToken, headerToken)
  ) {
    next(
      AppError.forbidden(
        "Invalid or missing CSRF token.",
        ErrorCode.CSRF_INVALID
      )
    );
    return;
  }

  next();
}
