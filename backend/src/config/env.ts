import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

if (process.env.NODE_ENV !== "test") {
  dotenv.config({
    path: path.resolve(process.cwd(), ".env"),
    quiet: true,
  });
}

const TEST_DEFAULTS = {
  JWT_ACCESS_SECRET: "test-jwt-access-secret-pulseflow-32-chars-min",
  JWT_REFRESH_SECRET: "test-jwt-refresh-secret-pulseflow-32-chars-min",
  COOKIE_SECRET: "test-cookie-secret-pulseflow-32-chars-min",
} as const;

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_URL: z.string().url().default("http://localhost:3000"),
    ALLOWED_ORIGINS: z.string().optional().default(""),
    MONGODB_URI: z.string().optional().default(""),
    MONGODB_DB_NAME: z.string().optional().default("pulseflow"),

    JWT_ACCESS_SECRET: z.string().optional().default(""),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_SECRET: z.string().optional().default(""),
    JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
    COOKIE_SECRET: z.string().optional().default(""),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional(),

    SMTP_HOST: z.string().optional().default(""),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional().default(""),
    SMTP_PASS: z.string().optional().default(""),
    EMAIL_FROM: z
      .string()
      .optional()
      .default("PulseFlow <no-reply@pulseflow.app>"),

    USEREMAIL: z.string().optional().default(""),
    EMAILPASSWORD: z.string().optional().default(""),

    REDIS_URL: z.string().optional().default(""),

    STORAGE_PROVIDER: z.enum(["local", "cloudinary"]).default("local"),
    STORAGE_LOCAL_DIR: z.string().default(".pulseflow-uploads"),
    MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(10 * 1024 * 1024),

    CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
    CLOUDINARY_API_KEY: z.string().optional().default(""),
    CLOUDINARY_API_SECRET: z.string().optional().default(""),

    GOOGLE_CLIENT_ID: z.string().optional().default(""),
    GOOGLE_CLIENT_SECRET: z.string().optional().default(""),

    RATE_LIMIT_GLOBAL_MAX: z.coerce.number().int().positive().default(300),
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(20),
    RATE_LIMIT_INVITE_MAX: z.coerce.number().int().positive().default(30),
    RATE_LIMIT_UPLOAD_MAX: z.coerce.number().int().positive().default(30),

    GEMINI_API_KEY: z.string().optional().default(""),
    GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),
    GEMINI_EMBEDDING_MODEL: z
      .string()
      .optional()
      .default("gemini-embedding-001"),
    GEMINI_EMBEDDING_DIMENSIONS: z.preprocess(
      (val) => (val === "" || val === undefined ? undefined : val),
      z.coerce.number().int().min(128).max(3072).default(768)
    ),
    ATLAS_VECTOR_INDEX_NAME: z.string().optional().default("rag_vector_index"),
    RAG_VECTOR_COLLECTION: z
      .string()
      .optional()
      .default("ai_knowledge_chunks"),
  })
  .transform((raw, ctx) => {
    const isTestEnv = raw.NODE_ENV === "test";

    const jwtAccessSecret =
      raw.JWT_ACCESS_SECRET.trim() ||
      (isTestEnv ? TEST_DEFAULTS.JWT_ACCESS_SECRET : "");
    const jwtRefreshSecret =
      raw.JWT_REFRESH_SECRET.trim() ||
      (isTestEnv ? TEST_DEFAULTS.JWT_REFRESH_SECRET : "");
    const cookieSecret =
      raw.COOKIE_SECRET.trim() ||
      (isTestEnv ? TEST_DEFAULTS.COOKIE_SECRET : "");

    if (!isTestEnv) {
      if (jwtAccessSecret.length < 16) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_ACCESS_SECRET"],
          message:
            "JWT_ACCESS_SECRET is required and must be at least 16 characters in non-test environments.",
        });
      }
      if (jwtRefreshSecret.length < 16) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_REFRESH_SECRET"],
          message:
            "JWT_REFRESH_SECRET is required and must be at least 16 characters in non-test environments.",
        });
      }
      if (raw.NODE_ENV === "production" && !raw.MONGODB_URI.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["MONGODB_URI"],
          message: "MONGODB_URI is required in production.",
        });
      }
    }

    return {
      ...raw,
      MONGODB_URI: raw.MONGODB_URI.trim(),
      MONGODB_DB_NAME: raw.MONGODB_DB_NAME.trim() || "pulseflow",
      JWT_ACCESS_SECRET: jwtAccessSecret,
      JWT_REFRESH_SECRET: jwtRefreshSecret,
      COOKIE_SECRET: cookieSecret,
      COOKIE_SAME_SITE:
        raw.COOKIE_SAME_SITE ??
        (raw.NODE_ENV === "production" ? "none" : "lax"),
      SMTP_HOST: raw.SMTP_HOST.trim(),
      SMTP_USER: raw.SMTP_USER.trim(),
      SMTP_PASS: raw.SMTP_PASS.trim(),
      EMAIL_FROM: raw.EMAIL_FROM.trim() || "PulseFlow <no-reply@pulseflow.app>",
      USEREMAIL: raw.USEREMAIL.trim(),
      EMAILPASSWORD: raw.EMAILPASSWORD.trim(),
      REDIS_URL: raw.REDIS_URL.trim(),
      STORAGE_LOCAL_DIR: raw.STORAGE_LOCAL_DIR.trim() || ".pulseflow-uploads",
      CLOUDINARY_CLOUD_NAME: raw.CLOUDINARY_CLOUD_NAME.trim(),
      CLOUDINARY_API_KEY: raw.CLOUDINARY_API_KEY.trim(),
      CLOUDINARY_API_SECRET: raw.CLOUDINARY_API_SECRET.trim(),
      GEMINI_API_KEY: raw.GEMINI_API_KEY.trim(),
      GEMINI_MODEL: raw.GEMINI_MODEL.trim() || "gemini-3.5-flash-lite",
      GEMINI_EMBEDDING_MODEL:
        raw.GEMINI_EMBEDDING_MODEL.trim() || "gemini-embedding-001",
      ATLAS_VECTOR_INDEX_NAME:
        raw.ATLAS_VECTOR_INDEX_NAME.trim() || "rag_vector_index",
      RAG_VECTOR_COLLECTION:
        raw.RAG_VECTOR_COLLECTION.trim() || "ai_knowledge_chunks",
    };
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}

export const env: AppEnv = loadEnv();

export const isProd = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
export const isDev = env.NODE_ENV === "development";

/**
 * Parses compact duration strings like "15m", "7d", "24h", "30s" into milliseconds.
 */
export function parseDurationToMs(duration: string, fallbackMs: number): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)$/i.exec(duration.trim());
  if (!match) {
    return fallbackMs;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  switch (unit) {
    case "ms":
      return value;
    case "s":
      return value * 1000;
    case "m":
      return value * 60 * 1000;
    case "h":
      return value * 60 * 60 * 1000;
    case "d":
      return value * 24 * 60 * 60 * 1000;
    default:
      return fallbackMs;
  }
}
