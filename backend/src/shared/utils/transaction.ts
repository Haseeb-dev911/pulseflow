import mongoose, { type ClientSession } from "mongoose";

function isStandaloneReplicaSetError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const maybeErr = err as { code?: number; message?: string };
  if (maybeErr.code === 20) return true;
  if (
    typeof maybeErr.message === "string" &&
    (maybeErr.message.includes(
      "Transaction numbers are only allowed on a replica set member or mongos"
    ) ||
      maybeErr.message.includes("does not support retryable writes") ||
      maybeErr.message.includes("Retryable writes are not supported"))
  ) {
    return true;
  }
  return false;
}

/**
 * Executes a multi-document atomic unit of work inside a Mongoose transaction.
 * Falls back to non-transactional execution ONLY when running against a standalone
 * local mongod outside test/production environments.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | undefined) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (error) {
    if (
      process.env.NODE_ENV !== "production" &&
      process.env.NODE_ENV !== "test" &&
      isStandaloneReplicaSetError(error)
    ) {
      return await fn(undefined);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
