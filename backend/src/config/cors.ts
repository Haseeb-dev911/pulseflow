import type { CorsOptions } from "cors";
import { env } from "./env.js";
import { AppError } from "../shared/errors/app-error.js";

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();

  if (env.CLIENT_URL) {
    const trimmed = env.CLIENT_URL.trim().replace(/\/+$/, "");
    if (trimmed) {
      origins.add(trimmed);
    }
  }

  if (env.ALLOWED_ORIGINS) {
    for (const entry of env.ALLOWED_ORIGINS.split(",")) {
      const trimmed = entry.trim().replace(/\/+$/, "");
      if (trimmed) {
        origins.add(trimmed);
      }
    }
  }

  return Array.from(origins);
}

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (same-origin server calls, supertest, curl)
    if (!origin) {
      callback(null, true);
      return;
    }

    const allowed = getAllowedOrigins();
    if (allowed.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(AppError.forbidden("Origin is not allowed by CORS policy."));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-CSRF-Token",
    "X-Request-Id",
  ],
  exposedHeaders: ["X-Request-Id"],
  maxAge: 600,
};
