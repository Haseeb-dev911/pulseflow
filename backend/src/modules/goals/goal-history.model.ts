import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import type { GoalStatus } from "./goal.model.js";

export interface IGoalProgressHistory {
  workspaceId: mongoose.Types.ObjectId;
  goalId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
  progressPercent: number;
  status: GoalStatus;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface GoalProgressHistoryDocument
  extends IGoalProgressHistory,
    Document {
  _id: mongoose.Types.ObjectId;
}

export interface GoalProgressHistoryDto {
  id: string;
  workspaceId: string;
  goalId: string;
  actorId: string;
  progressPercent: number;
  status: GoalStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}

const goalProgressHistorySchema = new Schema<GoalProgressHistoryDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    goalId: {
      type: Schema.Types.ObjectId,
      ref: "Goal",
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    progressPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    status: {
      type: String,
      enum: ["ON_TRACK", "AT_RISK", "OFF_TRACK", "COMPLETED"],
      required: true,
    },
    note: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
  },
  {
    timestamps: true,
    collection: "goal_progress_history",
  }
);

goalProgressHistorySchema.index({ workspaceId: 1, goalId: 1, createdAt: 1 });

export const GoalProgressHistoryModel: Model<GoalProgressHistoryDocument> =
  (mongoose.models
    .GoalProgressHistory as Model<GoalProgressHistoryDocument> | undefined) ??
  mongoose.model<GoalProgressHistoryDocument>(
    "GoalProgressHistory",
    goalProgressHistorySchema
  );

export function toGoalProgressHistoryDto(doc: unknown): GoalProgressHistoryDto {
  return serializeDocument<GoalProgressHistoryDto>(doc);
}
