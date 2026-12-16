export type NotificationType =
  | "TASK_ASSIGNED"
  | "TASK_COMMENT"
  | "TASK_STATUS_CHANGED"
  | "MENTION"
  | "DUE_SOON"
  | "WORKSPACE_INVITE"
  | "GOAL_UPDATE"
  | "TASK_RECURRING_GENERATED"
  | "TASK_RECURRING_UPCOMING"
  | "TASK_RECURRING_ENDED"
  | "TASK_RECURRING_UPDATED";

export interface Notification {
  id: string;
  workspaceId: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: "TASK" | "DOC" | "GOAL" | "WORKSPACE" | "RECURRING_TASK";
  entityId: string;
  metadata?: Record<string, unknown>;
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

export type DocVisibility = "WORKSPACE" | "PRIVATE";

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
  linkedTaskIds?: string[];
  lastEditedById?: string;
  versionNumber?: number;
  visibility?: DocVisibility;
  isPinned?: boolean;
  isPublished: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  workspaceId: string;
  docId: string;
  versionNumber: number;
  title: string;
  content: string;
  excerpt: string;
  editorId: string;
  changeSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentComment {
  id: string;
  workspaceId: string;
  docId: string;
  authorId: string;
  body: string;
  quote?: string;
  resolved: boolean;
  resolvedById?: string;
  mentions: string[];
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentMedia {
  id: string;
  workspaceId: string;
  docId: string;
  uploaderId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url: string;
  createdAt: string;
  updatedAt: string;
}

export type GoalStatus = "ON_TRACK" | "AT_RISK" | "OFF_TRACK" | "COMPLETED";
export type GoalVisibility = "WORKSPACE" | "TEAM" | "PRIVATE";
export type GoalTargetType =
  | "NUMBER"
  | "CURRENCY"
  | "PERCENTAGE"
  | "BOOLEAN"
  | "TASK";

export interface GoalKeyResult {
  id: string;
  title: string;
  targetType?: GoalTargetType;
  startValue?: number;
  currentValue: number;
  targetValue: number;
  unit: string;
  currencyCode?: string;
  linkedTaskIds?: string[];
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
  visibility?: GoalVisibility;
  ownerId: string;
  memberIds?: string[];
  teamId?: string;
  startDate?: string;
  dueDate: string;
  isArchived?: boolean;
  keyResults: GoalKeyResult[];
  linkedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GoalProgressHistory {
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

export type FormFieldType =
  | "SHORT_TEXT"
  | "LONG_TEXT"
  | "EMAIL"
  | "NUMBER"
  | "PHONE"
  | "URL"
  | "SELECT"
  | "DROPDOWN"
  | "MULTI_SELECT"
  | "RADIO"
  | "PRIORITY"
  | "DATE"
  | "CHECKBOX"
  | "YES_NO"
  | "FILE_UPLOAD";

export interface FormFieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface FormField {
  id: string;
  label: string;
  description?: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  validation?: FormFieldValidation;
  mapsToTaskProperty?: "title" | "description" | "priority" | "dueDate" | "tags";
}

export interface Form {
  id: string;
  workspaceId: string;
  spaceId: string;
  targetListId: string;
  title: string;
  description: string;
  publicSlug?: string;
  isActive: boolean;
  isPublished?: boolean;
  isArchived?: boolean;
  autoCreateTask?: boolean;
  confirmationMessage?: string;
  accentColor?: string;
  submissionCount: number;
  fields: FormField[];
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicFormSchema {
  id: string;
  publicSlug: string;
  title: string;
  description: string;
  confirmationMessage: string;
  accentColor: string;
  fields: FormField[];
}

export interface FormSubmissionAnswer {
  fieldId: string;
  label: string;
  value: unknown;
}

export interface FormSubmission {
  id: string;
  workspaceId: string;
  formId: string;
  submittedById?: string;
  submitterName?: string;
  submitterEmail?: string;
  source: "WORKSPACE" | "PUBLIC";
  answers: FormSubmissionAnswer[];
  createdTaskId?: string;
  createdAt: string;
}

export type WhiteboardVisibility = "WORKSPACE" | "PRIVATE";
export type WhiteboardBackground = "GRID" | "DOTS" | "BLANK";
export type WhiteboardObjectType =
  | "STICKY"
  | "RECTANGLE"
  | "CIRCLE"
  | "TEXT"
  | "LINE"
  | "ARROW"
  | "CONNECTOR"
  | "FREEHAND"
  | "ENTITY_CARD";
export type WhiteboardEntityKind = "TASK" | "GOAL" | "DOC" | "USER";

export interface WhiteboardPoint {
  x: number;
  y: number;
}

export interface WhiteboardEntityRef {
  kind: WhiteboardEntityKind;
  entityId: string;
}

export interface Whiteboard {
  id: string;
  workspaceId: string;
  spaceId?: string;
  title: string;
  description: string;
  visibility: WhiteboardVisibility;
  background: WhiteboardBackground;
  authorId: string;
  collaboratorIds: string[];
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardObject {
  id?: string;
  workspaceId?: string;
  whiteboardId?: string;
  clientId: string;
  type: WhiteboardObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  x2?: number;
  y2?: number;
  fromObjectId?: string;
  toObjectId?: string;
  points?: WhiteboardPoint[];
  text?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  fontSize?: number;
  groupId?: string;
  zIndex: number;
  entityRef?: WhiteboardEntityRef;
  createdById?: string;
  updatedById?: string;
}

export interface WhiteboardSnapshot {
  id: string;
  workspaceId: string;
  whiteboardId: string;
  title: string;
  createdById: string;
  objectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardComment {
  id: string;
  workspaceId: string;
  whiteboardId: string;
  objectId?: string;
  x?: number;
  y?: number;
  authorId: string;
  body: string;
  resolved: boolean;
  resolvedById?: string;
  createdAt: string;
  updatedAt: string;
}
