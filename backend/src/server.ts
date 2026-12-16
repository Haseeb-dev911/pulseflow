import { createServer, type Server } from "node:http";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { disconnectCache, initCache } from "./infrastructure/cache/index.js";
import { logger } from "./infrastructure/logging/logger.js";
import {
  closeSocketServer,
  initSocketServer,
} from "./infrastructure/socket/socket.server.js";
import {
  startAutomationWorker,
  stopAutomationWorker,
} from "./modules/automations/automation.module.js";
import { recurrenceSchedulerWorker } from "./modules/recurring-tasks/workers/recurrence-scheduler.worker.js";

let httpServer: Server | null = null;
let isShuttingDown = false;

async function shutdown(signal: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, "Shutting down PulseFlow backend");

  try {
    recurrenceSchedulerWorker.stop();
    stopAutomationWorker();
    await closeSocketServer();
    if (httpServer) {
      await new Promise<void>((resolve) => {
        httpServer?.close(() => resolve());
      });
    }
    await disconnectCache();
    await disconnectDatabase();
  } catch (err) {
    logger.error(
      { err: err instanceof Error ? err.message : String(err) },
      "Error during graceful shutdown"
    );
  } finally {
    process.exit(exitCode);
  }
}

process.on("SIGINT", () => {
  void shutdown("SIGINT", 0);
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM", 0);
});

process.on("unhandledRejection", (reason) => {
  logger.error(
    { err: reason instanceof Error ? reason.message : String(reason) },
    "Unhandled promise rejection"
  );
  void shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  logger.fatal({ err: err.message, stack: err.stack }, "Uncaught exception");
  void shutdown("uncaughtException", 1);
});

async function startServer(): Promise<void> {
  await connectDatabase();
  await initCache();

  const app = createApp();
  httpServer = createServer(app);
  initSocketServer(httpServer);
  startAutomationWorker();
  recurrenceSchedulerWorker.start();

  httpServer.listen(env.PORT, "0.0.0.0", () => {
    logger.info(
      { port: env.PORT, environment: env.NODE_ENV },
      `PulseFlow backend server running on http://localhost:${env.PORT}`
    );
  });
}

void startServer();
