import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import type { SubtaskDto } from "../subtasks/subtask.model.js";

export const TASK_PRIORITIES = ["URGENT", "HIGH", "NORMAL", "LOW"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export type CustomFieldPrimitiveValue = string | number | boolean | null;

export interface ITaskChecklistItem {
  id: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface TaskChecklistItemDto {
  id: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface ITaskCustomFieldValue {
  fieldId: mongoose.Types.ObjectId;
  value: CustomFieldPrimitiveValue;
}

export interface CustomFieldValueDto {
  fieldId: string;
  value: CustomFieldPrimitiveValue;
}

export interface ITask {
  key: string;
  workspaceId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  folderId?: mongoose.Types.ObjectId | null;
  listId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  statusId: mongoose.Types.ObjectId;
  priority: TaskPriority;
  assigneeIds: mongoose.Types.ObjectId[];
  watcherIds: mongoose.Types.ObjectId[];
  reporterId: mongoose.Types.ObjectId;
  tags: string[];
  dueDate?: Date | null;
  startDate?: Date | null;
  estimatedMinutes?: number | null;
  loggedMinutes: number;
  storyPoints?: number | null;
  commentCount: number;
  attachmentCount: number;
  customFieldValues: ITaskCustomFieldValue[];
  checklists: ITaskChecklistItem[];
  order: number;
  recurrenceSeriesId?: mongoose.Types.ObjectId | null;
  recurrenceOccurrenceNumber?: number | null;
  recurrenceScheduledFor?: Date | null;
  isRecurrenceDetached?: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskDocument extends ITask, Document {
  _id: mongoose.Types.ObjectId;
}

export interface TaskDto {
  id: string;
  key: string;
  workspaceId: string;
  spaceId: string;
  folderId?: string;
  listId: string;
  title: string;
  description: string;
  statusId: string;
  priority: TaskPriority;
  assigneeIds: string[];
  watcherIds: string[];
  reporterId: string;
  tags: string[];
  dueDate?: string;
  startDate?: string;
  estimatedMinutes?: number;
  loggedMinutes: number;
  storyPoints?: number;
  subtasks: SubtaskDto[];
  commentCount: number;
  attachmentCount: number;
  customFieldValues: CustomFieldValueDto[];
  checklists: TaskChecklistItemDto[];
  dependencyTaskIds: string[];
  order: number;
  recurrenceSeriesId?: string;
  recurrenceOccurrenceNumber?: number;
  recurrenceScheduledFor?: string;
  isRecurrenceDetached?: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

const customFieldValueSchema = new Schema<ITaskCustomFieldValue>(
  {
    fieldId: {
      type: Schema.Types.ObjectId,
      ref: "CustomField",
      required: true,
    },
    value: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  { _id: false }
);

const taskChecklistItemSchema = new Schema<ITaskChecklistItem>(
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
      maxlength: 200,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const taskSchema = new Schema<TaskDocument>(
  {
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      required: true,
    },
    folderId: {
      type: Schema.Types.ObjectId,
      ref: "Folder",
      default: null,
    },
    listId: {
      type: Schema.Types.ObjectId,
      ref: "List",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    description: {
      type: String,
      default: "",
      maxlength: 20000,
    },
    statusId: {
      type: Schema.Types.ObjectId,
      ref: "CustomStatus",
      required: true,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: "NORMAL",
    },
    assigneeIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 25,
        message: "A task cannot exceed 25 assignees.",
      },
    },
    watcherIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A task cannot exceed 50 watchers.",
      },
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 50,
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 25,
        message: "A task cannot exceed 25 tags.",
      },
    },
    dueDate: {
      type: Date,
      default: null,
    },
    startDate: {
      type: Date,
      default: null,
    },
    estimatedMinutes: {
      type: Number,
      min: 0,
      default: null,
    },
    loggedMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    storyPoints: {
      type: Number,
      min: 0,
      default: null,
    },
    commentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    attachmentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    customFieldValues: {
      type: [customFieldValueSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A task cannot exceed 50 custom field values.",
      },
    },
    checklists: {
      type: [taskChecklistItemSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A task cannot exceed 50 checklist items.",
      },
    },
    order: {
      type: Number,
      default: 0,
    },
    recurrenceSeriesId: {
      type: Schema.Types.ObjectId,
      ref: "RecurringTaskSeries",
      default: null,
    },
    recurrenceOccurrenceNumber: {
      type: Number,
      min: 1,
      default: null,
    },
    recurrenceScheduledFor: {
      type: Date,
      default: null,
    },
    isRecurrenceDetached: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "tasks",
  }
);

taskSchema.index({ workspaceId: 1, key: 1 }, { unique: true });
taskSchema.index({
  workspaceId: 1,
  listId: 1,
  isArchived: 1,
  statusId: 1,
  order: 1,
});
taskSchema.index({ workspaceId: 1, spaceId: 1, isArchived: 1 });
taskSchema.index({ workspaceId: 1, assigneeIds: 1, dueDate: 1 });
taskSchema.index({ workspaceId: 1, isArchived: 1, dueDate: 1, startDate: 1 });
taskSchema.index(
  { workspaceId: 1, recurrenceSeriesId: 1, recurrenceOccurrenceNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      recurrenceSeriesId: { $type: "objectId" },
      recurrenceOccurrenceNumber: { $type: "number" },
    },
  }
);
taskSchema.index({ workspaceId: 1, title: "text", key: "text", tags: "text" });

export const TaskModel: Model<TaskDocument> =
  (mongoose.models.Task as Model<TaskDocument> | undefined) ??
  mongoose.model<TaskDocument>("Task", taskSchema);

export function toTaskDto(
  doc: unknown,
  hydration?: {
    subtasks?: SubtaskDto[];
    dependencyTaskIds?: string[];
  }
): TaskDto {
  const serialized = serializeDocument<
    Omit<TaskDto, "subtasks" | "dependencyTaskIds"> & {
      folderId?: string | null;
      dueDate?: string | null;
      startDate?: string | null;
      estimatedMinutes?: number | null;
      storyPoints?: number | null;
      recurrenceSeriesId?: string | null;
      recurrenceOccurrenceNumber?: number | null;
      recurrenceScheduledFor?: string | null;
    }
  >(doc);

  if (serialized.folderId === null) delete serialized.folderId;
  if (serialized.dueDate === null) delete serialized.dueDate;
  if (serialized.startDate === null) delete serialized.startDate;
  if (serialized.estimatedMinutes === null) delete serialized.estimatedMinutes;
  if (serialized.storyPoints === null) delete serialized.storyPoints;
  if (serialized.recurrenceSeriesId === null) delete serialized.recurrenceSeriesId;
  if (serialized.recurrenceOccurrenceNumber === null) {
    delete serialized.recurrenceOccurrenceNumber;
  }
  if (serialized.recurrenceScheduledFor === null) {
    delete serialized.recurrenceScheduledFor;
  }

  return {
    ...(serialized as Omit<TaskDto, "subtasks" | "dependencyTaskIds">),
    watcherIds: Array.isArray(serialized.watcherIds) ? serialized.watcherIds : [],
    checklists: Array.isArray(serialized.checklists) ? serialized.checklists : [],
    subtasks: hydration?.subtasks ?? [],
    dependencyTaskIds: hydration?.dependencyTaskIds ?? [],
  };
}
