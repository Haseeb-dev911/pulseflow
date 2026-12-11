import type { NextFunction, Request, Response } from "express";
import { z, type ZodError, type ZodType } from "zod";
import { AppError, type ErrorDetail } from "../shared/errors/app-error.js";

export const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, "Invalid ObjectId format.");

export function isValidObjectId(value: string): boolean {
  return OBJECT_ID_REGEX.test(value);
}

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

function formatZodIssues(error: ZodError, prefix?: string): ErrorDetail[] {
  return error.issues.map((issue) => {
    const pathParts = issue.path.map((segment) => String(segment));
    const field =
      pathParts.length > 0
        ? pathParts.join(".")
        : prefix ?? "request";
    return {
      field,
      message: issue.message,
    };
  });
}

/**
 * Express 5-safe Zod validation middleware.
 * Stores parsed results on req.validatedBody, req.validatedQuery, and req.validatedParams
 * without reassigning Express 5's getter-only req.query.
 */
export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const errors: ErrorDetail[] = [];

    if (schemas.params) {
      const parsedParams = schemas.params.safeParse(req.params);
      if (!parsedParams.success) {
        errors.push(...formatZodIssues(parsedParams.error, "params"));
      } else {
        req.validatedParams = parsedParams.data;
      }
    }

    if (schemas.query) {
      const parsedQuery = schemas.query.safeParse(req.query);
      if (!parsedQuery.success) {
        errors.push(...formatZodIssues(parsedQuery.error, "query"));
      } else {
        req.validatedQuery = parsedQuery.data;
      }
    }

    if (schemas.body) {
      const parsedBody = schemas.body.safeParse(req.body);
      if (!parsedBody.success) {
        errors.push(...formatZodIssues(parsedBody.error, "body"));
      } else {
        req.validatedBody = parsedBody.data;
      }
    }

    if (errors.length > 0) {
      next(AppError.validation("Validation failed.", errors));
      return;
    }

    next();
  };
}

export function validateBody<T extends ZodType>(schema: T) {
  return validate({ body: schema });
}

export function validateQuery<T extends ZodType>(schema: T) {
  return validate({ query: schema });
}

export function validateParams<T extends ZodType>(schema: T) {
  return validate({ params: schema });
}

export function getValidatedBody<T>(req: Request): T {
  return req.validatedBody as T;
}

export function getValidatedQuery<T>(req: Request): T {
  return req.validatedQuery as T;
}

export function getValidatedParams<T>(req: Request): T {
  return req.validatedParams as T;
}
