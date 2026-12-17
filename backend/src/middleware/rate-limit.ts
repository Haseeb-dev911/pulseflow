import type { NextFunction, Request, Response } from "express";
import {
  ipKeyGenerator,
  rateLimit,
  type RateLimitRequestHandler,
} from "express-rate-limit";
import { env, isProd, isTest } from "../config/env.js";
import { AppError } from "../shared/errors/app-error.js";

export interface LimiterFactoryOptions {
  windowMs?: number;
  max: number | (() => number);
  message?: string;
}

export function createRateLimiter(
  options: LimiterFactoryOptions
): RateLimitRequestHandler {
  const windowMs = options.windowMs ?? 15 * 60 * 1000;
  const maxOption = options.max;

  return rateLimit({
    windowMs,
    limit: typeof maxOption === "function" ? maxOption : () => maxOption,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req: Request) => {
      if (!isProd && req.get("x-rate-limit-bypass") === "1") {
        return true;
      }
      return false;
    },
    keyGenerator: (req: Request) => {
      if (isTest) {
        const testClientKey = req.get("x-test-rate-limit-key");
        if (testClientKey) {
          return `test:${testClientKey}`;
        }
      }
      return ipKeyGenerator(req.ip ?? "127.0.0.1");
    },
    handler: (_req: Request, _res: Response, next: NextFunction) => {
      next(
        AppError.tooManyRequests(
          options.message ?? "Too many requests. Please try again later."
        )
      );
    },
  });
}

export const globalRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => env.RATE_LIMIT_GLOBAL_MAX,
  message: "Too many requests from this IP. Please slow down.",
});

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => env.RATE_LIMIT_AUTH_MAX,
  message: "Too many authentication attempts. Please try again later.",
});

export const inviteRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => env.RATE_LIMIT_INVITE_MAX,
  message: "Too many invitation requests. Please try again later.",
});

export const passwordResetRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => env.RATE_LIMIT_AUTH_MAX,
  message: "Too many password reset requests. Please try again later.",
});

export const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => env.RATE_LIMIT_UPLOAD_MAX,
  message: "Too many file upload requests. Please try again later.",
});

export const publicFormRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => Math.max(20, env.RATE_LIMIT_AUTH_MAX * 2),
  message: "Too many form requests from this IP. Please try again later.",
});

export const aiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => Math.max(30, env.RATE_LIMIT_AUTH_MAX * 2),
  message: "Too many AI assistant requests. Please try again in a moment.",
});
