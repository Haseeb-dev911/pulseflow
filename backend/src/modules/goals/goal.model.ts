import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const GOAL_STATUSES = [
  "ON_TRACK",
  "AT_RISK",
  "OFF_TRACK",
  "COMPLETED",
] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];

export interface IGoalKeyResult {
  id: string;
  title: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  ownerId: mongoose.Types.ObjectId;
}

export interface IGoal {
  workspaceId: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId | null;
  title: string;
  description: string;
  status: GoalStatus;
  progressPercent: number;
  ownerId: mongoose.Types.ObjectId;
  teamId?: mongoose.Types.ObjectId | null;
  dueDate: Date;
  keyResults: IGoalKeyResult[];
  linkedTaskIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface GoalDocument extends IGoal, Document {
  _id: mongoose.Types.ObjectId;
}

export interface GoalKeyResultDto {
  id: string;
  title: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  ownerId: string;
}

export interface GoalDto {
  id: string;
  workspaceId: string;
  spaceId?: string;
  title: string;
  description: string;
  status: GoalStatus;
  progressPercent: number;
  ownerId: string;
  teamId?: string;
  dueDate: string;
  keyResults: GoalKeyResultDto[];
  linkedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

const goalKeyResultSchema = new Schema<IGoalKeyResult>(
  {
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150,
    },
    currentValue: {
      type: Number,
      default: 0,
    },
    targetValue: {
      type: Number,
      required: true,
    },
    unit: {
      type: String,
      default: "%",
      trim: true,
      maxlength: 30,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { _id: false }
);

const goalSchema = new Schema<GoalDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: GOAL_STATUSES,
      default: "ON_TRACK",
    },
    progressPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    keyResults: {
      type: [goalKeyResultSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 20,
        message: "A goal cannot exceed 20 key results.",
      },
    },
    linkedTaskIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "Task",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A goal cannot exceed 50 linked tasks.",
      },
    },
  },
  {
    timestamps: true,
    collection: "goals",
  }
);

goalSchema.index({ workspaceId: 1, spaceId: 1, status: 1 });

export const GoalModel: Model<GoalDocument> =
  (mongoose.models.Goal as Model<GoalDocument> | undefined) ??
  mongoose.model<GoalDocument>("Goal", goalSchema);

export function toGoalDto(doc: unknown): GoalDto {
  const serialized = serializeDocument<
    GoalDto & { spaceId?: string | null; teamId?: string | null }
  >(doc);
  if (serialized.spaceId === null) delete serialized.spaceId;
  if (serialized.teamId === null) delete serialized.teamId;
  return serialized as GoalDto;
}
