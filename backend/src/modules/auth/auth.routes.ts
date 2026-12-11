import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  authRateLimiter,
  passwordResetRateLimiter,
} from "../../middleware/rate-limit.js";
import { validateBody } from "../../middleware/validate.js";
import {
  changePasswordController,
  forgotPasswordController,
  getCsrfController,
  getMeController,
  loginController,
  logoutAllController,
  logoutController,
  refreshController,
  resendVerificationController,
  resetPasswordController,
  signupController,
  verifyEmailController,
} from "./auth.controller.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
} from "./auth.validation.js";

export const authRouter = Router();

authRouter.get("/csrf", getCsrfController);

authRouter.post(
  "/signup",
  authRateLimiter,
  validateBody(signupSchema),
  signupController
);

authRouter.post(
  "/verify-email",
  authRateLimiter,
  validateBody(verifyEmailSchema),
  verifyEmailController
);

authRouter.post(
  "/resend-verification",
  authRateLimiter,
  validateBody(resendVerificationSchema),
  resendVerificationController
);

authRouter.post(
  "/login",
  authRateLimiter,
  validateBody(loginSchema),
  loginController
);

authRouter.post("/refresh", refreshController);
authRouter.post("/logout", logoutController);
authRouter.post("/logout-all", authenticate, logoutAllController);
authRouter.get("/me", authenticate, getMeController);

authRouter.post(
  "/forgot-password",
  passwordResetRateLimiter,
  validateBody(forgotPasswordSchema),
  forgotPasswordController
);

authRouter.post(
  "/reset-password",
  passwordResetRateLimiter,
  validateBody(resetPasswordSchema),
  resetPasswordController
);

authRouter.post(
  "/change-password",
  authenticate,
  validateBody(changePasswordSchema),
  changePasswordController
);
