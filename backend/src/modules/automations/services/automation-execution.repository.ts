import {
  AutomationExecutionModel,
  type AutomationExecutionDocument,
  type AutomationExecutionStatus,
} from "./automation-execution.model.js";

export interface ClaimExecutionInput {
  workspaceId: string;
  ruleId: string;
  ruleName: string;
  eventType: string;
  eventId: string;
  entityType: string;
  entityId: string;
  idempotencyKey: string;
  correlationId: string;
  depth: number;
  maxAttempts?: number;
  payloadSnapshot: Record<string, unknown>;
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

export class AutomationExecutionRepository {
  async tryClaimExecution(
    input: ClaimExecutionInput
  ): Promise<AutomationExecutionDocument | null> {
    try {
      const created = await AutomationExecutionModel.create({
        workspaceId: input.workspaceId,
        ruleId: input.ruleId,
        ruleName: input.ruleName,
        eventType: input.eventType,
        eventId: input.eventId,
        entityType: input.entityType,
        entityId: input.entityId,
        idempotencyKey: input.idempotencyKey,
        correlationId: input.correlationId,
        depth: input.depth,
        status: "RUNNING",
        attempts: 1,
        maxAttempts: input.maxAttempts ?? 3,
        lockedUntil: new Date(Date.now() + 60_000),
        actionSummary: [],
        payloadSnapshot: input.payloadSnapshot,
      });
      return created;
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return null;
      }
      throw err;
    }
  }

  async markSucceeded(
    executionId: string,
    actionSummary: string[]
  ): Promise<void> {
    await AutomationExecutionModel.updateOne(
      { _id: executionId },
      {
        $set: {
          status: "SUCCEEDED" satisfies AutomationExecutionStatus,
          actionSummary,
          payloadSnapshot: {},
          executedAt: new Date(),
          lockedUntil: null,
          nextRetryAt: null,
          errorMessage: undefined,
        },
      }
    ).exec();
  }

  async markSkippedLoop(executionId: string, reason: string): Promise<void> {
    await AutomationExecutionModel.updateOne(
      { _id: executionId },
      {
        $set: {
          status: "SKIPPED_LOOP" satisfies AutomationExecutionStatus,
          actionSummary: [reason],
          payloadSnapshot: {},
          executedAt: new Date(),
          lockedUntil: null,
          nextRetryAt: null,
        },
      }
    ).exec();
  }

  async markRetryOrDeadLetter(
    executionId: string,
    attempts: number,
    maxAttempts: number,
    errorMessage: string
  ): Promise<AutomationExecutionStatus> {
    const canRetry = attempts < maxAttempts;
    const status: AutomationExecutionStatus = canRetry
      ? "RETRY_SCHEDULED"
      : "DEAD_LETTER";

    const backoffMs = Math.min(30_000 * Math.pow(4, Math.max(0, attempts - 1)), 600_000);
    const nextRetryAt = canRetry ? new Date(Date.now() + backoffMs) : null;

    await AutomationExecutionModel.updateOne(
      { _id: executionId },
      {
        $set: {
          status,
          errorMessage: errorMessage.slice(0, 1000),
          nextRetryAt,
          lockedUntil: null,
          ...(canRetry ? {} : { payloadSnapshot: {} }),
        },
      }
    ).exec();

    return status;
  }

  async claimDueRetries(limit = 20): Promise<AutomationExecutionDocument[]> {
    const claimed: AutomationExecutionDocument[] = [];
    const now = new Date();
    const lockUntil = new Date(now.getTime() + 60_000);

    for (let i = 0; i < limit; i += 1) {
      const doc = await AutomationExecutionModel.findOneAndUpdate(
        {
          status: "RETRY_SCHEDULED",
          nextRetryAt: { $lte: now },
          $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
        },
        {
          $set: {
            status: "RUNNING",
            lockedUntil: lockUntil,
          },
          $inc: { attempts: 1 },
        },
        {
          sort: { nextRetryAt: 1 },
          new: true,
        }
      ).exec();

      if (!doc) break;
      claimed.push(doc);
    }

    return claimed;
  }

  async listByWorkspace(
    workspaceId: string,
    filter: { ruleId?: string; status?: AutomationExecutionStatus },
    pagination: { skip: number; limit: number }
  ): Promise<{ items: AutomationExecutionDocument[]; total: number }> {
    const mongoFilter: Record<string, unknown> = { workspaceId };
    if (filter.ruleId) mongoFilter.ruleId = filter.ruleId;
    if (filter.status) mongoFilter.status = filter.status;

    const [items, total] = await Promise.all([
      AutomationExecutionModel.find(mongoFilter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      AutomationExecutionModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async deleteAllInWorkspace(workspaceId: string): Promise<void> {
    await AutomationExecutionModel.deleteMany({ workspaceId }).exec();
  }
}

export const automationExecutionRepository = new AutomationExecutionRepository();
