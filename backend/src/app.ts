import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import helmet from "helmet";
import { corsOptions } from "./config/cors.js";
import { getDatabaseStatus } from "./config/db.js";
import { env } from "./config/env.js";
import { getCacheProvider } from "./infrastructure/cache/index.js";
import { createHttpLogger } from "./infrastructure/logging/logger.js";
import { csrfProtection } from "./middleware/csrf.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { globalRateLimiter } from "./middleware/rate-limit.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { sanitizeRequest } from "./middleware/sanitize.js";
import { apiV1Router } from "./modules/index.js";
import { sendSuccess } from "./shared/utils/response.js";

export function createApp(): Express {
  const app = express();

  app.set("trust proxy", 1);

  app.use(requestIdMiddleware);
  app.use(createHttpLogger());
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(cors(corsOptions));
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(sanitizeRequest);
  app.use(globalRateLimiter);

  app.get("/", (_req: Request, res: Response) => {
    sendSuccess(
      res,
      {
        service: "pulseflow-backend",
        environment: env.NODE_ENV,
        apiBase: "/api/v1",
      },
      "PulseFlow API server is running."
    );
  });

  app.get("/health", async (_req: Request, res: Response) => {
    const cacheHealthy = await getCacheProvider().ping();
    sendSuccess(
      res,
      {
        service: "pulseflow-backend",
        environment: env.NODE_ENV,
        uptimeSeconds: Math.floor(process.uptime()),
        database: getDatabaseStatus(),
        cache: cacheHealthy ? "connected" : "degraded",
      },
      "Health check passed."
    );
  });

  app.use("/api/v1", csrfProtection, apiV1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
