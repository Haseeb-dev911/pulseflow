export type NotificationType =
  | "TASK_ASSIGNED"
  | "TASK_COMMENT"
  | "TASK_STATUS_CHANGED"
  | "MENTION"
  | "DUE_SOON"
  | "WORKSPACE_INVITE"
  | "GOAL_UPDATE";

export interface Notification {
  id: string;
  workspaceId: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: "TASK" | "DOC" | "GOAL" | "WORKSPACE";
  entityId: string;
  isRead: boolean;
  isArchived?: boolean;
  createdAt: string;
}

export type DashboardWidgetType =
  | "KPI_SUMMARY"
  | "TASK_STATUS_BREAKDOWN"
  | "PRIORITY_DISTRIBUTION"
  | "WORKLOAD_BY_ASSIGNEE"
  | "SPRINT_BURNDOWN"
  | "TIME_TRACKED"
  | "RECENT_ACTIVITY";

export interface WidgetLayout {
  colSpan: 1 | 2 | 3 | 4;
  rowSpan: 1 | 2;
  order: number;
}

export interface WidgetConfig {
  spaceId?: string;
  listId?: string;
  dateRangeDays?: number;
  showCompleted?: boolean;
  metricLabel?: string;
}

export interface DashboardWidget {
  id: string;
  dashboardId: string;
  title: string;
  type: DashboardWidgetType;
  layout: WidgetLayout;
  config: WidgetConfig;
}

export interface Dashboard {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  isShared: boolean;
  isPinned?: boolean;
  createdById: string;
  widgets: DashboardWidget[];
  createdAt: string;
  updatedAt: string;
}

export interface Document {
  id: string;
  workspaceId: string;
  spaceId?: string;
  parentDocId?: string;
  title: string;
  excerpt: string;
  content: string;
  icon: string;
  tags: string[];
  authorId: string;
  collaboratorIds: string[];
  isPinned?: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export type GoalStatus = "ON_TRACK" | "AT_RISK" | "OFF_TRACK" | "COMPLETED";

export interface GoalKeyResult {
  id: string;
  title: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  ownerId: string;
}

export interface Goal {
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
  keyResults: GoalKeyResult[];
  linkedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type FormFieldType =
  | "SHORT_TEXT"
  | "LONG_TEXT"
  | "EMAIL"
  | "SELECT"
  | "PRIORITY"
  | "DATE"
  | "CHECKBOX";

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  mapsToTaskProperty?: "title" | "description" | "priority" | "dueDate" | "tags";
}

export interface Form {
  id: string;
  workspaceId: string;
  spaceId: string;
  targetListId: string;
  title: string;
  description: string;
  isActive: boolean;
  submissionCount: number;
  fields: FormField[];
  createdById: string;
  createdAt: string;
  updatedAt: string;
}
