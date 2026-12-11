import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const DASHBOARD_WIDGET_TYPES = [
  "KPI_SUMMARY",
  "TASK_STATUS_BREAKDOWN",
  "PRIORITY_DISTRIBUTION",
  "WORKLOAD_BY_ASSIGNEE",
  "SPRINT_BURNDOWN",
  "TIME_TRACKED",
  "RECENT_ACTIVITY",
] as const;

export type DashboardWidgetType = (typeof DASHBOARD_WIDGET_TYPES)[number];

export interface IWidgetLayout {
  colSpan: 1 | 2 | 3 | 4;
  rowSpan: 1 | 2;
  order: number;
}

export interface IWidgetConfig {
  spaceId?: mongoose.Types.ObjectId;
  listId?: mongoose.Types.ObjectId;
  dateRangeDays?: number;
  showCompleted?: boolean;
  metricLabel?: string;
}

export interface IDashboardWidget {
  id: string;
  dashboardId: string;
  title: string;
  type: DashboardWidgetType;
  layout: IWidgetLayout;
  config: IWidgetConfig;
}

export interface IDashboard {
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  isShared: boolean;
  isPinned: boolean;
  createdById: mongoose.Types.ObjectId;
  widgets: IDashboardWidget[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DashboardDocument extends IDashboard, Document {
  _id: mongoose.Types.ObjectId;
}

export interface WidgetConfigDto {
  spaceId?: string;
  listId?: string;
  dateRangeDays?: number;
  showCompleted?: boolean;
  metricLabel?: string;
}

export interface DashboardWidgetDto {
  id: string;
  dashboardId: string;
  title: string;
  type: DashboardWidgetType;
  layout: IWidgetLayout;
  config: WidgetConfigDto;
}

export interface DashboardDto {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  isShared: boolean;
  isPinned: boolean;
  createdById: string;
  widgets: DashboardWidgetDto[];
  createdAt: string;
  updatedAt: string;
}

const widgetLayoutSchema = new Schema<IWidgetLayout>(
  {
    colSpan: {
      type: Number,
      enum: [1, 2, 3, 4],
      default: 2,
    },
    rowSpan: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const widgetConfigSchema = new Schema<IWidgetConfig>(
  {
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
    },
    listId: {
      type: Schema.Types.ObjectId,
      ref: "List",
    },
    dateRangeDays: {
      type: Number,
      min: 1,
      max: 365,
    },
    showCompleted: {
      type: Boolean,
    },
    metricLabel: {
      type: String,
      trim: true,
      maxlength: 80,
    },
  },
  { _id: false }
);

const dashboardWidgetSchema = new Schema<IDashboardWidget>(
  {
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    dashboardId: {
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
      maxlength: 100,
    },
    type: {
      type: String,
      enum: DASHBOARD_WIDGET_TYPES,
      required: true,
    },
    layout: {
      type: widgetLayoutSchema,
      required: true,
      default: () => ({ colSpan: 2, rowSpan: 1, order: 0 }),
    },
    config: {
      type: widgetConfigSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

const dashboardSchema = new Schema<DashboardDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    isShared: {
      type: Boolean,
      default: true,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    widgets: {
      type: [dashboardWidgetSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 30,
        message: "A dashboard cannot exceed 30 widgets.",
      },
    },
  },
  {
    timestamps: true,
    collection: "dashboards",
  }
);

dashboardSchema.index({ workspaceId: 1, createdById: 1, isShared: 1 });

export const DashboardModel: Model<DashboardDocument> =
  (mongoose.models.Dashboard as Model<DashboardDocument> | undefined) ??
  mongoose.model<DashboardDocument>("Dashboard", dashboardSchema);

export function toDashboardDto(doc: unknown): DashboardDto {
  const dto = serializeDocument<DashboardDto>(doc);
  return {
    ...dto,
    widgets: (dto.widgets ?? []).map((w) => ({
      ...w,
      config: w.config ?? {},
    })),
  };
}
