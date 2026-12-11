import type { NextFunction, Request, Response } from "express";
import pino from "pino";
import { pinoHttp } from "pino-http";
import { env, isProd, isTest } from "../../config/env.js";

const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "res.headers['set-cookie']",
  "authorization",
  "cookie",
  "set-cookie",
  "password",
  "passwordHash",
  "currentPassword",
  "newPassword",
  "token",
  "refreshToken",
  "accessToken",
  "otp",
  "secret",
  "*.password",
  "*.passwordHash",
  "*.currentPassword",
  "*.newPassword",
  "*.token",
  "*.refreshToken",
  "*.accessToken",
  "*.otp",
  "*.secret",
];

export const logger = pino({
  level: isTest ? "silent" : isProd ? "info" : "debug",
  redact: {
    paths: REDACT_PATHS,
    censor: "[REDACTED]",
  },
  base: {
    service: "pulseflow-backend",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

const ANSI = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
} as const;

function colorMethod(method: string): string {
  const padded = method.padEnd(6, " ");
  switch (method.toUpperCase()) {
    case "GET":
      return `${ANSI.cyan}${ANSI.bold}${padded}${ANSI.reset}`;
    case "POST":
      return `${ANSI.blue}${ANSI.bold}${padded}${ANSI.reset}`;
    case "PATCH":
    case "PUT":
      return `${ANSI.yellow}${ANSI.bold}${padded}${ANSI.reset}`;
    case "DELETE":
      return `${ANSI.magenta}${ANSI.bold}${padded}${ANSI.reset}`;
    default:
      return `${ANSI.bold}${padded}${ANSI.reset}`;
  }
}

function colorStatus(status: number): string {
  if (status >= 500) return `${ANSI.red}${ANSI.bold}${status}${ANSI.reset}`;
  if (status >= 400) return `${ANSI.yellow}${ANSI.bold}${status}${ANSI.reset}`;
  if (status >= 300) return `${ANSI.cyan}${status}${ANSI.reset}`;
  return `${ANSI.green}${ANSI.bold}${status}${ANSI.reset}`;
}

export interface ApiErrorLogPayload {
  statusCode: number;
  code: string;
  rawMessage: string;
  stack?: string;
}

export function createHttpLogger() {
  if (isTest) {
    return (_req: Request, _res: Response, next: NextFunction): void => {
      next();
    };
  }

  if (isProd) {
    return pinoHttp({
      logger,
      genReqId: (req) =>
        (req as { requestId?: string }).requestId ??
        (typeof req.headers["x-request-id"] === "string"
          ? req.headers["x-request-id"]
          : "unknown"),
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
      autoLogging: true,
    });
  }

  // Human-readable ANSI-colored console logger for development terminal
  return (req: Request, res: Response, next: NextFunction): void => {
    const startNs = process.hrtime.bigint();
    const host = req.get("host") || `localhost:${env.PORT}`;
    const fullUrl = `${req.protocol}://${host}${req.originalUrl}`;

    res.on("finish", () => {
      const elapsedMs = Math.round(
        Number(process.hrtime.bigint() - startNs) / 1_000_000
      );
      const timeLabel = new Date().toLocaleTimeString("en-US", {
        hour12: false,
      });
      const status = res.statusCode;
      const apiErr = res.locals.apiError as ApiErrorLogPayload | undefined;

      const baseLine = `${ANSI.dim}[${timeLabel}]${ANSI.reset} ${colorMethod(
        req.method
      )} ${fullUrl} ${colorStatus(status)} ${ANSI.dim}(${elapsedMs}ms)${ANSI.reset}`;

      if (status >= 500) {
        const errText = apiErr?.rawMessage ?? "Internal server error";
        console.error(
          `${baseLine} ${ANSI.red}${ANSI.bold}✖ [${apiErr?.code ?? "ERROR"}] ${errText}${ANSI.reset}`
        );
        if (apiErr?.stack) {
          console.error(`${ANSI.dim}${apiErr.stack}${ANSI.reset}`);
        }
      } else if (status >= 400) {
        const errText = apiErr?.rawMessage ? ` → ${apiErr.rawMessage}` : "";
        console.warn(
          `${baseLine} ${ANSI.yellow}[${apiErr?.code ?? "WARN"}]${errText}${ANSI.reset}`
        );
      } else {
        console.log(`${baseLine} ${ANSI.green}✓${ANSI.reset}`);
      }
    });

    next();
  };
}
