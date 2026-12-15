import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../../shared/utils/serializer.js";

export type AutomationExecutionStatus =
  | "RUNNING"
  | "SUCCEEDED"
  | "SKIPPED_LOOP"
  | "RETRY_SCHEDULED"
  | "DEAD_LETTER";

export interface IAutomationExecution {
  workspaceId: mongoose.Types.ObjectId;
  ruleId: string;
  ruleName: string;
  eventType: string;
  eventId: string;
  entityType: string;
  entityId: string;
  idempotencyKey: string;
  correlationId: string;
  depth: number;
  status: AutomationExecutionStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: Date | null;
  lockedUntil?: Date | null;
  errorMessage?: string;
  actionSummary: string[];
  payloadSnapshot: Record<string, unknown>;
  executedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AutomationExecutionDocument extends IAutomationExecution, Document {
  _id: mongoose.Types.ObjectId;
}

export interface AutomationExecutionDto {
  id: string;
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
  status: AutomationExecutionStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: string | null;
  errorMessage?: string;
  actionSummary: string[];
  executedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

const automationExecutionSchema = new Schema<AutomationExecutionDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    ruleId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    ruleName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    eventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    correlationId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    depth: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: [
        "RUNNING",
        "SUCCEEDED",
        "SKIPPED_LOOP",
        "RETRY_SCHEDULED",
        "DEAD_LETTER",
      ],
      default: "RUNNING",
    },
    attempts: {
      type: Number,
      default: 1,
      min: 1,
    },
    maxAttempts: {
      type: Number,
      default: 3,
      min: 1,
    },
    nextRetryAt: {
      type: Date,
      default: null,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    errorMessage: {
      type: String,
      maxlength: 1000,
    },
    actionSummary: {
      type: [String],
      default: [],
    },
    payloadSnapshot: {
      type: Schema.Types.Mixed,
      default: {},
    },
    executedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "automation_executions",
  }
);

automationExecutionSchema.index({ idempotencyKey: 1 }, { unique: true });
automationExecutionSchema.index({ workspaceId: 1, createdAt: -1 });
automationExecutionSchema.index({ workspaceId: 1, ruleId: 1, createdAt: -1 });
automationExecutionSchema.index({ status: 1, nextRetryAt: 1, lockedUntil: 1 });
// Prune execution audit records automatically after 30 days to keep collection bounded.
automationExecutionSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 30 * 24 * 60 * 60 }
);

export const AutomationExecutionModel: Model<AutomationExecutionDocument> =
  (mongoose.models.AutomationExecution as
    | Model<AutomationExecutionDocument>
    | undefined) ??
  mongoose.model<AutomationExecutionDocument>(
    "AutomationExecution",
    automationExecutionSchema
  );

export function toAutomationExecutionDto(doc: unknown): AutomationExecutionDto {
  return serializeDocument<AutomationExecutionDto>(doc, [
    "lockedUntil",
    "payloadSnapshot",
  ]);
}
