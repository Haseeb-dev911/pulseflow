import type { NextFunction, Request, Response } from "express";
import {
  COOKIE_NAMES,
  clearAuthCookies,
  setAuthCookies,
  setCsrfCookie,
} from "../../config/cookies.js";
import { getValidatedBody } from "../../middleware/validate.js";
import { sendCreated, sendSuccess } from "../../shared/utils/response.js";
import { authService, type RequestMeta } from "./auth.service.js";
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from "./auth.validation.js";

function extractRequestMeta(req: Request): RequestMeta {
  return {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  };
}

export function getCsrfController(_req: Request, res: Response): void {
  const csrfToken = authService.generateCsrfToken();
  setCsrfCookie(res, csrfToken);
  sendSuccess(res, { csrfToken }, "CSRF token issued.");
}

export async function signupController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<SignupDto>(req);
    const result = await authService.signup(body);
    sendCreated(
      res,
      result,
      "Account created. Please check your email for your verification code."
    );
  } catch (err) {
    next(err);
  }
}

export async function verifyEmailController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<VerifyEmailDto>(req);
    const { user, tokens } = await authService.verifyEmail(
      body,
      extractRequestMeta(req)
    );
    setAuthCookies(res, tokens);
    sendSuccess(
      res,
      { user, csrfToken: tokens.csrfToken },
      "Email verified successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function resendVerificationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<ResendVerificationDto>(req);
    await authService.resendVerification(body);
    sendSuccess(
      res,
      null,
      "If an unverified account exists for this email, a new verification message has been sent."
    );
  } catch (err) {
    next(err);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<LoginDto>(req);
    const { user, tokens } = await authService.login(
      body,
      extractRequestMeta(req)
    );
    setAuthCookies(res, tokens);
    sendSuccess(
      res,
      { user, csrfToken: tokens.csrfToken },
      "Signed in successfully."
    );
  } catch (err) {
    next(err);
  }
}

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
    const tokens = await authService.refresh(
      typeof rawRefreshToken === "string" ? rawRefreshToken : undefined,
      extractRequestMeta(req)
    );
    setAuthCookies(res, tokens);
    sendSuccess(
      res,
      { csrfToken: tokens.csrfToken },
      "Session refreshed successfully."
    );
  } catch (err) {
    clearAuthCookies(res);
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
    await authService.logout(
      typeof rawRefreshToken === "string" ? rawRefreshToken : undefined
    );
    clearAuthCookies(res);
    sendSuccess(res, null, "Signed out successfully.");
  } catch (err) {
    next(err);
  }
}

export async function logoutAllController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await authService.logoutAll(req.user!.id);
    clearAuthCookies(res);
    sendSuccess(res, null, "All active sessions have been signed out.");
  } catch (err) {
    next(err);
  }
}

export async function getMeController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await authService.getMe(req.user!.id);
    sendSuccess(res, result, "Current user retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<ForgotPasswordDto>(req);
    await authService.forgotPassword(body);
    sendSuccess(
      res,
      null,
      "If an account exists for that email, password reset instructions have been sent."
    );
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<ResetPasswordDto>(req);
    await authService.resetPassword(body);
    clearAuthCookies(res);
    sendSuccess(res, null, "Password updated successfully.");
  } catch (err) {
    next(err);
  }
}

export async function changePasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = getValidatedBody<ChangePasswordDto>(req);
    const rawRefreshToken = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN];
    await authService.changePassword(
      req.user!.id,
      body,
      typeof rawRefreshToken === "string" ? rawRefreshToken : undefined
    );
    sendSuccess(res, null, "Password changed successfully.");
  } catch (err) {
    next(err);
  }
}
