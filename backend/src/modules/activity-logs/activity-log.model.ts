import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import type { ActivityEntityType } from "../workspaces/workspace-hooks.port.js";

export const ACTIVITY_ENTITY_TYPES: readonly ActivityEntityType[] = [
  "WORKSPACE",
  "MEMBER",
  "MEMBER_TAG",
  "INVITATION",
  "TEAM",
  "SPACE",
  "FOLDER",
  "LIST",
  "TASK",
  "SUBTASK",
  "COMMENT",
  "ATTACHMENT",
  "TIME_ENTRY",
  "STATUS",
  "CUSTOM_FIELD",
  "DASHBOARD",
  "DOC",
  "GOAL",
  "FORM",
  "WHITEBOARD",
  "AUTOMATION",
  "RECURRING_TASK",
  "TASK_TEMPLATE",
  "PROJECT_TEMPLATE",
] as const;

export interface IActivityLog {
  workspaceId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
  action: string;
  entityType: ActivityEntityType;
  entityId: mongoose.Types.ObjectId;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface ActivityLogDocument extends IActivityLog, Document {
  _id: mongoose.Types.ObjectId;
}

export interface ActivityLogDto {
  id: string;
  workspaceId: string;
  actorId: string;
  action: string;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const activityLogSchema = new Schema<ActivityLogDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    entityType: {
      type: String,
      enum: ACTIVITY_ENTITY_TYPES,
      required: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
    collection: "activity_logs",
  }
);

activityLogSchema.index({ workspaceId: 1, createdAt: -1 });
activityLogSchema.index({ workspaceId: 1, entityType: 1, entityId: 1, createdAt: -1 });

function rejectImmutableMutation(): Error {
  return new Error("ActivityLog records are immutable and cannot be modified or deleted.");
}

const immutableQueryOperations = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
] as const;

for (const op of immutableQueryOperations) {
  activityLogSchema.pre(op, { query: true, document: false }, function () {
    throw rejectImmutableMutation();
  });
}

activityLogSchema.pre("deleteOne", { document: true, query: false }, function () {
  throw rejectImmutableMutation();
});

activityLogSchema.pre("updateOne", { document: true, query: false }, function () {
  throw rejectImmutableMutation();
});

export const ActivityLogModel: Model<ActivityLogDocument> =
  (mongoose.models.ActivityLog as Model<ActivityLogDocument> | undefined) ??
  mongoose.model<ActivityLogDocument>("ActivityLog", activityLogSchema);

export function toActivityLogDto(doc: unknown): ActivityLogDto {
  return serializeDocument<ActivityLogDto>(doc);
}
