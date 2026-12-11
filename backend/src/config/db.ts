import mongoose from "mongoose";
import { env, isTest } from "./env.js";
import { logger } from "../infrastructure/logging/logger.js";

const READY_STATE_LABELS: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

export function getDatabaseStatus(): string {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? "unknown";
}

export async function connectDatabase(uriOverride?: string): Promise<typeof mongoose | null> {
  const mongoUri = (uriOverride ?? env.MONGODB_URI).trim();

  if (!mongoUri) {
    logger.warn("MONGODB_URI is not set. Skipping database connection.");
    return null;
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  mongoose.set("strictQuery", true);

  try {
    const isStandardMongoUri = mongoUri.startsWith("mongodb://");
    const hasRetryWritesParam = /[?&]retryWrites=/i.test(mongoUri);
    const hasReplicaSetParam = /[?&]replicaSet=/i.test(mongoUri);

    const conn = await mongoose.connect(mongoUri, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 10000,
      ...(isStandardMongoUri && !hasRetryWritesParam && !hasReplicaSetParam
        ? { retryWrites: false }
        : {}),
    });
    logger.info(
      { host: conn.connection.host, dbName: conn.connection.name },
      "MongoDB connected"
    );
    return conn;
  } catch (error) {
    if (!isTest) {
      console.error("\n[DB ERROR] MongoDB connection failed:", error);
    }
    logger.error(
      { err: error instanceof Error ? error.message : String(error) },
      "MongoDB connection failed"
    );
    throw error;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info("MongoDB disconnected");
  }
}
