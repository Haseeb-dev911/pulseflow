import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import {
  TASK_PRIORITIES,
  type CustomFieldValueDto,
  type ITaskCustomFieldValue,
  type TaskPriority,
} from "../tasks/task.model.js";
import {
  RECURRENCE_CUSTOM_UNITS,
  RECURRENCE_END_TYPES,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_MONTHLY_MODES,
  RECURRENCE_STRATEGIES,
  type RecurrenceCustomUnit,
  type RecurrenceEndType,
  type RecurrenceFrequency,
  type RecurrenceGenerationStrategy,
  type RecurrenceMonthlyMode,
} from "./recurrence-schedule.util.js";

export const RECURRENCE_SERIES_STATUSES = [
  "ACTIVE",
  "PAUSED",
  "STOPPED",
  "COMPLETED",
] as const;
export type RecurrenceSeriesStatus = (typeof RECURRENCE_SERIES_STATUSES)[number];

export interface ISubtaskTemplate {
  title: string;
  assigneeId?: mongoose.Types.ObjectId | null;
  order: number;
}

export interface SubtaskTemplateDto {
  title: string;
  assigneeId?: string;
  order: number;
}

export interface IRecurringTaskTemplate {
  title: string;
  description: string;
  statusId: mongoose.Types.ObjectId;
  priority: TaskPriority;
  assigneeIds: mongoose.Types.ObjectId[];
  watcherIds: mongoose.Types.ObjectId[];
  tags: string[];
  estimatedMinutes?: number | null;
  storyPoints?: number | null;
  durationDays?: number | null;
  customFieldValues: ITaskCustomFieldValue[];
  copySubtasks: boolean;
  subtaskTemplates: ISubtaskTemplate[];
}

export interface RecurringTaskTemplateDto {
  title: string;
  description: string;
  statusId: string;
  priority: TaskPriority;
  assigneeIds: string[];
  watcherIds: string[];
  tags: string[];
  estimatedMinutes?: number;
  storyPoints?: number;
  durationDays?: number;
  customFieldValues: CustomFieldValueDto[];
  copySubtasks: boolean;
  subtaskTemplates: SubtaskTemplateDto[];
}

export interface IRecurringTaskSchedule {
  frequency: RecurrenceFrequency;
  customUnit?: RecurrenceCustomUnit | null;
  interval: number;
  weekdays: number[];
  monthlyMode: RecurrenceMonthlyMode;
  daysOfMonth: number[];
  yearlyMonth?: number | null;
  yearlyDay?: number | null;
  startDate: Date;
  timezone: string;
  endType: RecurrenceEndType;
  endDate?: Date | null;
  maxOccurrences?: number | null;
}

export interface RecurringTaskScheduleDto {
  frequency: RecurrenceFrequency;
  customUnit?: RecurrenceCustomUnit;
  interval: number;
  weekdays: number[];
  monthlyMode: RecurrenceMonthlyMode;
  daysOfMonth: number[];
  yearlyMonth?: number;
  yearlyDay?: number;
  startDate: string;
  timezone: string;
  endType: RecurrenceEndType;
  endDate?: string;
  maxOccurrences?: number;
}

export interface IRecurringTaskGeneration {
  strategy: RecurrenceGenerationStrategy;
  daysBeforeDue?: number | null;
}

export interface RecurringTaskGenerationDto {
  strategy: RecurrenceGenerationStrategy;
  daysBeforeDue?: number;
}

export interface IRecurringTaskSeries {
  workspaceId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  folderId?: mongoose.Types.ObjectId | null;
  listId: mongoose.Types.ObjectId;
  createdById: mongoose.Types.ObjectId;
  latestTaskId?: mongoose.Types.ObjectId | null;
  status: RecurrenceSeriesStatus;
  template: IRecurringTaskTemplate;
  schedule: IRecurringTaskSchedule;
  generation: IRecurringTaskGeneration;
  generatedCount: number;
  nextDueDate?: Date | null;
  nextTriggerAt?: Date | null;
  lastGeneratedAt?: Date | null;
  upcomingNotifiedOccurrence: number;
  seriesVersion: number;
  processingLockUntil?: Date | null;
  processingLockId?: string | null;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecurringTaskSeriesDocument extends IRecurringTaskSeries, Document {
  _id: mongoose.Types.ObjectId;
}

export interface RecurringTaskSeriesDto {
  id: string;
  workspaceId: string;
  spaceId: string;
  folderId?: string;
  listId: string;
  createdById: string;
  latestTaskId?: string;
  status: RecurrenceSeriesStatus;
  template: RecurringTaskTemplateDto;
  schedule: RecurringTaskScheduleDto;
  generation: RecurringTaskGenerationDto;
  generatedCount: number;
  nextDueDate?: string;
  nextTriggerAt?: string;
  lastGeneratedAt?: string;
  seriesVersion: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

const subtaskTemplateSchema = new Schema<ISubtaskTemplate>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    assigneeId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const templateCustomFieldSchema = new Schema<ITaskCustomFieldValue>(
  {
    fieldId: { type: Schema.Types.ObjectId, ref: "CustomField", required: true },
    value: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const recurringTaskSeriesSchema = new Schema<RecurringTaskSeriesDocument>(
  {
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
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    latestTaskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },
    status: {
      type: String,
      enum: RECURRENCE_SERIES_STATUSES,
      default: "ACTIVE",
    },
    template: {
      title: { type: String, required: true, trim: true, maxlength: 200 },
      description: { type: String, default: "", maxlength: 20000 },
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
      assigneeIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
      watcherIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
      tags: [{ type: String, trim: true, maxlength: 50 }],
      estimatedMinutes: { type: Number, min: 0, default: null },
      storyPoints: { type: Number, min: 0, default: null },
      durationDays: { type: Number, min: 0, max: 365, default: null },
      customFieldValues: { type: [templateCustomFieldSchema], default: [] },
      copySubtasks: { type: Boolean, default: true },
      subtaskTemplates: { type: [subtaskTemplateSchema], default: [] },
    },
    schedule: {
      frequency: {
        type: String,
        enum: RECURRENCE_FREQUENCIES,
        required: true,
      },
      customUnit: {
        type: String,
        enum: [...RECURRENCE_CUSTOM_UNITS, null],
        default: null,
      },
      interval: { type: Number, min: 1, max: 365, default: 1 },
      weekdays: { type: [Number], default: [] },
      monthlyMode: {
        type: String,
        enum: RECURRENCE_MONTHLY_MODES,
        default: "DAY_OF_MONTH",
      },
      daysOfMonth: { type: [Number], default: [] },
      yearlyMonth: { type: Number, min: 1, max: 12, default: null },
      yearlyDay: { type: Number, min: 1, max: 31, default: null },
      startDate: { type: Date, required: true },
      timezone: { type: String, required: true, trim: true, default: "UTC" },
      endType: {
        type: String,
        enum: RECURRENCE_END_TYPES,
        default: "NEVER",
      },
      endDate: { type: Date, default: null },
      maxOccurrences: { type: Number, min: 1, max: 1000, default: null },
    },
    generation: {
      strategy: {
        type: String,
        enum: RECURRENCE_STRATEGIES,
        default: "ON_SCHEDULE",
      },
      daysBeforeDue: { type: Number, min: 1, max: 365, default: null },
    },
    generatedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    nextDueDate: {
      type: Date,
      default: null,
    },
    nextTriggerAt: {
      type: Date,
      default: null,
    },
    lastGeneratedAt: {
      type: Date,
      default: null,
    },
    upcomingNotifiedOccurrence: {
      type: Number,
      default: 0,
      min: 0,
    },
    seriesVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    processingLockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    processingLockId: {
      type: String,
      default: null,
      select: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "recurring_task_series",
  }
);

recurringTaskSeriesSchema.index({
  status: 1,
  isArchived: 1,
  "generation.strategy": 1,
  nextTriggerAt: 1,
});
recurringTaskSeriesSchema.index({
  workspaceId: 1,
  isArchived: 1,
  status: 1,
  nextDueDate: 1,
});
recurringTaskSeriesSchema.index({
  workspaceId: 1,
  spaceId: 1,
  isArchived: 1,
  createdAt: -1,
});
recurringTaskSeriesSchema.index({
  workspaceId: 1,
  listId: 1,
  isArchived: 1,
});

export const RecurringTaskSeriesModel: Model<RecurringTaskSeriesDocument> =
  (mongoose.models.RecurringTaskSeries as
    | Model<RecurringTaskSeriesDocument>
    | undefined) ??
  mongoose.model<RecurringTaskSeriesDocument>(
    "RecurringTaskSeries",
    recurringTaskSeriesSchema
  );

export function toRecurringTaskSeriesDto(doc: unknown): RecurringTaskSeriesDto {
  const s = serializeDocument<
    RecurringTaskSeriesDto & {
      folderId?: string | null;
      latestTaskId?: string | null;
      nextDueDate?: string | null;
      nextTriggerAt?: string | null;
      lastGeneratedAt?: string | null;
      template: RecurringTaskTemplateDto & {
        estimatedMinutes?: number | null;
        storyPoints?: number | null;
        durationDays?: number | null;
        subtaskTemplates?: Array<SubtaskTemplateDto & { assigneeId?: string | null }>;
      };
      schedule: RecurringTaskScheduleDto & {
        customUnit?: RecurrenceCustomUnit | null;
        yearlyMonth?: number | null;
        yearlyDay?: number | null;
        endDate?: string | null;
        maxOccurrences?: number | null;
      };
      generation: RecurringTaskGenerationDto & {
        daysBeforeDue?: number | null;
      };
    }
  >(doc);

  if (s.folderId === null) delete s.folderId;
  if (s.latestTaskId === null) delete s.latestTaskId;
  if (s.nextDueDate === null) delete s.nextDueDate;
  if (s.nextTriggerAt === null) delete s.nextTriggerAt;
  if (s.lastGeneratedAt === null) delete s.lastGeneratedAt;

  if (s.template.estimatedMinutes === null) delete s.template.estimatedMinutes;
  if (s.template.storyPoints === null) delete s.template.storyPoints;
  if (s.template.durationDays === null) delete s.template.durationDays;
  s.template.subtaskTemplates = (s.template.subtaskTemplates ?? []).map((st) => {
    const clean: SubtaskTemplateDto = {
      title: st.title,
      order: st.order,
    };
    if (st.assigneeId) clean.assigneeId = st.assigneeId;
    return clean;
  });

  if (s.schedule.customUnit === null) delete s.schedule.customUnit;
  if (s.schedule.yearlyMonth === null) delete s.schedule.yearlyMonth;
  if (s.schedule.yearlyDay === null) delete s.schedule.yearlyDay;
  if (s.schedule.endDate === null) delete s.schedule.endDate;
  if (s.schedule.maxOccurrences === null) delete s.schedule.maxOccurrences;
  if (s.generation.daysBeforeDue === null) delete s.generation.daysBeforeDue;

  return s;
}
