import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface ITimeEntry {
  workspaceId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  description: string;
  startedAt: Date;
  endedAt?: Date | null;
  durationMinutes: number;
  billable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TimeEntryDocument extends ITimeEntry, Document {
  _id: mongoose.Types.ObjectId;
}

export interface TimeEntryDto {
  id: string;
  workspaceId: string;
  taskId: string;
  userId: string;
  description: string;
  startedAt: string;
  endedAt?: string;
  durationMinutes: number;
  billable: boolean;
  createdAt: string;
}

/**
 * Pure server-side duration calculator in whole minutes (minimum 1 minute).
 */
export function calculateDurationMinutes(startedAt: Date, endedAt: Date): number {
  const diffMs = endedAt.getTime() - startedAt.getTime();
  return Math.max(1, Math.round(diffMs / 60000));
}

const timeEntrySchema = new Schema<TimeEntryDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    durationMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    billable: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "time_entries",
  }
);

timeEntrySchema.index({ workspaceId: 1, userId: 1, startedAt: -1 });
timeEntrySchema.index({ workspaceId: 1, taskId: 1, startedAt: -1 });
timeEntrySchema.index(
  { workspaceId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { endedAt: null },
  }
);

export const TimeEntryModel: Model<TimeEntryDocument> =
  (mongoose.models.TimeEntry as Model<TimeEntryDocument> | undefined) ??
  mongoose.model<TimeEntryDocument>("TimeEntry", timeEntrySchema);

export function toTimeEntryDto(doc: unknown): TimeEntryDto {
  const serialized = serializeDocument<
    TimeEntryDto & { endedAt?: string | null }
  >(doc, ["updatedAt"]);

  if (serialized.endedAt === null) {
    delete serialized.endedAt;
  }

  return serialized as TimeEntryDto;
}
