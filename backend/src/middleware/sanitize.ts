import type { NextFunction, Request, Response } from "express";

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function stripNullBytes(value: string): string {
  return value.includes("\0") ? value.replace(/\0/g, "") : value;
}

function sanitizeInPlace(target: unknown, seen: WeakSet<object>): unknown {
  if (typeof target === "string") {
    return stripNullBytes(target);
  }

  if (!target || typeof target !== "object") {
    return target;
  }

  if (seen.has(target)) {
    return target;
  }
  seen.add(target);

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      target[i] = sanitizeInPlace(target[i], seen);
    }
    return target;
  }

  const record = target as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key.startsWith("$") || DANGEROUS_KEYS.has(key)) {
      delete record[key];
      continue;
    }

    const sanitizedKey = stripNullBytes(key);
    const sanitizedValue = sanitizeInPlace(record[key], seen);

    if (sanitizedKey !== key) {
      delete record[key];
      if (!sanitizedKey.startsWith("$") && !DANGEROUS_KEYS.has(sanitizedKey)) {
        record[sanitizedKey] = sanitizedValue;
      }
    } else {
      record[key] = sanitizedValue;
    }
  }

  return record;
}

/**
 * Express 5-safe in-place input sanitizer.
 * Mutates nested objects/arrays inside req.body, req.query, and req.params
 * without ever reassigning getter-only req.query.
 */
export function sanitizeRequest(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const seen = new WeakSet<object>();

  if (req.body && typeof req.body === "object") {
    sanitizeInPlace(req.body, seen);
  }

  if (req.query && typeof req.query === "object") {
    sanitizeInPlace(req.query, seen);
  }

  if (req.params && typeof req.params === "object") {
    sanitizeInPlace(req.params, seen);
  }

  next();
}
