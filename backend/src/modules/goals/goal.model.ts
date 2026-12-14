import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const GOAL_STATUSES = [
  "ON_TRACK",
  "AT_RISK",
  "OFF_TRACK",
  "COMPLETED",
] as const;

export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_VISIBILITIES = ["WORKSPACE", "TEAM", "PRIVATE"] as const;
export type GoalVisibility = (typeof GOAL_VISIBILITIES)[number];

export const GOAL_TARGET_TYPES = [
  "NUMBER",
  "CURRENCY",
  "PERCENTAGE",
  "BOOLEAN",
  "TASK",
] as const;
export type GoalTargetType = (typeof GOAL_TARGET_TYPES)[number];

export interface IGoalKeyResult {
  id: string;
  title: string;
  targetType: GoalTargetType;
  startValue: number;
  currentValue: number;
  targetValue: number;
  unit: string;
  currencyCode?: string;
  linkedTaskIds: mongoose.Types.ObjectId[];
  ownerId: mongoose.Types.ObjectId;
}

export interface IGoal {
  workspaceId: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId | null;
  title: string;
  description: string;
  status: GoalStatus;
  progressPercent: number;
  visibility: GoalVisibility;
  ownerId: mongoose.Types.ObjectId;
  memberIds: mongoose.Types.ObjectId[];
  teamId?: mongoose.Types.ObjectId | null;
  startDate?: Date | null;
  dueDate: Date;
  isArchived: boolean;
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
  targetType: GoalTargetType;
  startValue: number;
  currentValue: number;
  targetValue: number;
  unit: string;
  currencyCode?: string;
  linkedTaskIds: string[];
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
  visibility: GoalVisibility;
  ownerId: string;
  memberIds: string[];
  teamId?: string;
  startDate?: string;
  dueDate: string;
  isArchived: boolean;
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
    targetType: {
      type: String,
      enum: GOAL_TARGET_TYPES,
      default: "NUMBER",
    },
    startValue: {
      type: Number,
      default: 0,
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
    currencyCode: {
      type: String,
      trim: true,
      maxlength: 8,
    },
    linkedTaskIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "Task",
        },
      ],
      default: [],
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
    visibility: {
      type: String,
      enum: GOAL_VISIBILITIES,
      default: "WORKSPACE",
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    memberIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A goal cannot exceed 50 assigned members.",
      },
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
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
goalSchema.index({ workspaceId: 1, isArchived: 1, dueDate: 1 });
goalSchema.index({ workspaceId: 1, linkedTaskIds: 1 });

export const GoalModel: Model<GoalDocument> =
  (mongoose.models.Goal as Model<GoalDocument> | undefined) ??
  mongoose.model<GoalDocument>("Goal", goalSchema);

export function toGoalDto(doc: unknown): GoalDto {
  const serialized = serializeDocument<
    GoalDto & {
      spaceId?: string | null;
      teamId?: string | null;
      startDate?: string | null;
    }
  >(doc);
  if (serialized.spaceId === null) delete serialized.spaceId;
  if (serialized.teamId === null) delete serialized.teamId;
  if (serialized.startDate === null) delete serialized.startDate;
  serialized.visibility = serialized.visibility ?? "WORKSPACE";
  serialized.memberIds = serialized.memberIds ?? [];
  serialized.isArchived = Boolean(serialized.isArchived);
  serialized.keyResults = (serialized.keyResults ?? []).map((kr) => ({
    ...kr,
    targetType: kr.targetType ?? "NUMBER",
    startValue: kr.startValue ?? 0,
    linkedTaskIds: kr.linkedTaskIds ?? [],
  }));
  return serialized as GoalDto;
}
