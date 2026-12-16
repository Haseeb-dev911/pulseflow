import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface ISubtask {
  workspaceId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  parentSubtaskId?: mongoose.Types.ObjectId | null;
  title: string;
  completed: boolean;
  assigneeId?: mongoose.Types.ObjectId | null;
  dueDate?: Date | null;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SubtaskDocument extends ISubtask, Document {
  _id: mongoose.Types.ObjectId;
}

export interface SubtaskDto {
  id: string;
  workspaceId: string;
  taskId: string;
  parentSubtaskId?: string;
  title: string;
  completed: boolean;
  assigneeId?: string;
  dueDate?: string;
  order: number;
  createdAt: string;
}

const subtaskSchema = new Schema<SubtaskDocument>(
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
    parentSubtaskId: {
      type: Schema.Types.ObjectId,
      ref: "Subtask",
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    assigneeId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    collection: "subtasks",
  }
);

subtaskSchema.index({ workspaceId: 1, taskId: 1, order: 1 });
subtaskSchema.index({
  workspaceId: 1,
  taskId: 1,
  parentSubtaskId: 1,
  order: 1,
});

export const SubtaskModel: Model<SubtaskDocument> =
  (mongoose.models.Subtask as Model<SubtaskDocument> | undefined) ??
  mongoose.model<SubtaskDocument>("Subtask", subtaskSchema);

export function toSubtaskDto(doc: unknown): SubtaskDto {
  const serialized = serializeDocument<
    SubtaskDto & {
      parentSubtaskId?: string | null;
      assigneeId?: string | null;
      dueDate?: string | null;
    }
  >(doc, ["updatedAt"]);

  if (serialized.parentSubtaskId === null) {
    delete serialized.parentSubtaskId;
  }
  if (serialized.assigneeId === null) {
    delete serialized.assigneeId;
  }
  if (serialized.dueDate === null) {
    delete serialized.dueDate;
  }

  return serialized as SubtaskDto;
}
