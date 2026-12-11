import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { ZodError } from "zod";
import { isProd, isTest } from "../config/env.js";
import { logger } from "../infrastructure/logging/logger.js";
import {
  AppError,
  ErrorCode,
  type ErrorDetail,
} from "../shared/errors/app-error.js";
import type { ApiErrorResponse } from "../shared/types/api-response.js";

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

interface MongoDuplicateError {
  code?: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

function isMongoDuplicateKeyError(err: unknown): err is MongoDuplicateError {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as MongoDuplicateError).code === 11000
  );
}

function isMalformedJsonError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400 &&
    "body" in err
  );
}

const FRIENDLY_SERVER_ERROR_MESSAGE =
  "Oops, sorry! Something went wrong on our end. Your request failed — please try again.";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): Response<ApiErrorResponse> {
  let statusCode = 500;
  let code: ErrorCode | string = ErrorCode.INTERNAL_ERROR;
  let message = FRIENDLY_SERVER_ERROR_MESSAGE;
  let errors: ErrorDetail[] | undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message =
      statusCode >= 500 ? FRIENDLY_SERVER_ERROR_MESSAGE : err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    code = ErrorCode.VALIDATION_ERROR;
    message = "Validation failed.";
    errors = err.issues.map((issue) => ({
      field: issue.path.map(String).join(".") || "request",
      message: issue.message,
    }));
  } else if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      statusCode = 413;
      code = ErrorCode.PAYLOAD_TOO_LARGE;
      message = "Uploaded file exceeds maximum allowed size.";
    } else {
      statusCode = 400;
      code = ErrorCode.BAD_REQUEST;
      message = err.message;
    }
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = ErrorCode.VALIDATION_ERROR;
    message = "Validation failed.";
    errors = Object.values(err.errors).map((validationErr) => ({
      field: validationErr.path,
      message: validationErr.message,
    }));
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = ErrorCode.VALIDATION_ERROR;
    message = `Invalid identifier format for "${err.path}".`;
    errors = [{ field: err.path, message: "Invalid ObjectId format." }];
  } else if (isMongoDuplicateKeyError(err)) {
    statusCode = 409;
    const keys = Object.keys(err.keyPattern ?? err.keyValue ?? {});
    if (keys.includes("email")) {
      code = ErrorCode.EMAIL_EXISTS;
      message = "An account with this email already exists.";
    } else if (keys.includes("slug")) {
      code = ErrorCode.SLUG_EXISTS;
      message = "This workspace slug is already taken.";
    } else {
      code = ErrorCode.CONFLICT;
      message = "A record with this value already exists.";
    }
  } else if (isMalformedJsonError(err)) {
    statusCode = 400;
    code = ErrorCode.BAD_REQUEST;
    message = "Malformed JSON request payload.";
  }

  const rawErrMessage = err instanceof Error ? err.message : String(err);

  res.locals.apiError = {
    statusCode,
    code: String(code),
    rawMessage: rawErrMessage,
    stack: err instanceof Error ? err.stack : undefined,
  };

  const logContext = {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    errMessage: rawErrMessage,
  };

  if (isProd || isTest) {
    if (statusCode >= 500) {
      logger.error(
        { ...logContext, stack: err instanceof Error ? err.stack : undefined },
        "Unhandled server error"
      );
    } else {
      logger.warn(logContext, "Handled client/application error");
    }
  }

  const body: ApiErrorResponse = {
    success: false,
    message,
    code,
  };

  if (!isProd && !isTest && rawErrMessage) {
    body.debugError = rawErrMessage;
  }

  if (errors && errors.length > 0) {
    body.errors = errors;
  }

  return res.status(statusCode).json(body);
}
