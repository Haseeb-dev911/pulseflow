export type TaskPriority = "URGENT" | "HIGH" | "NORMAL" | "LOW";

export type CustomFieldPrimitiveValue = string | number | boolean | null;

export interface CustomFieldValue {
  fieldId: string;
  value: CustomFieldPrimitiveValue;
}

export interface TaskChecklistItem {
  id: string;
  title: string;
  completed: boolean;
  order: number;
}

export interface Subtask {
  id: string;
  taskId: string;
  parentSubtaskId?: string;
  title: string;
  completed: boolean;
  assigneeId?: string;
  dueDate?: string;
  order: number;
  createdAt: string;
}

export interface Attachment {
  id: string;
  taskId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedById: string;
  uploadedAt: string;
}

export interface Comment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  mentions: string[];
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TimeEntry {
  id: string;
  workspaceId: string;
  taskId: string;
  userId: string;
  description: string;
  startedAt: string;
  endedAt?: string | null;
  durationMinutes: number;
  billable: boolean;
  createdAt: string;
}

export interface Task {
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
  reporterId: string;
  tags: string[];
  dueDate?: string;
  startDate?: string;
  estimatedMinutes?: number;
  loggedMinutes: number;
  storyPoints?: number;
  subtasks: Subtask[];
  commentCount: number;
  attachmentCount: number;
  customFieldValues: CustomFieldValue[];
  checklists?: TaskChecklistItem[];
  dependencyTaskIds: string[];
  order: number;
  recurrenceSeriesId?: string;
  recurrenceOccurrenceNumber?: number;
  recurrenceScheduledFor?: string;
  isRecurrenceDetached?: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type RecurrenceFrequency =
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "YEARLY"
  | "CUSTOM";

export type RecurrenceCustomUnit = "DAYS" | "WEEKS" | "MONTHS";
export type RecurrenceMonthlyMode = "DAY_OF_MONTH" | "LAST_DAY";
export type RecurrenceEndType = "NEVER" | "END_DATE" | "AFTER_OCCURRENCES";
export type RecurrenceGenerationStrategy =
  | "ON_SCHEDULE"
  | "WHEN_COMPLETED"
  | "BEFORE_DUE_DATE";
export type RecurrenceSeriesStatus =
  | "ACTIVE"
  | "PAUSED"
  | "STOPPED"
  | "COMPLETED";
export type RecurrenceEditScope =
  | "THIS_ONLY"
  | "THIS_AND_FUTURE"
  | "ENTIRE_SERIES";

export interface SubtaskTemplate {
  title: string;
  assigneeId?: string;
  order: number;
}

export interface RecurringTaskTemplate {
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
  customFieldValues: CustomFieldValue[];
  copySubtasks: boolean;
  subtaskTemplates: SubtaskTemplate[];
}

export interface RecurringTaskSchedule {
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

export interface RecurringTaskGeneration {
  strategy: RecurrenceGenerationStrategy;
  daysBeforeDue?: number;
}

export interface RecurringTaskSeries {
  id: string;
  workspaceId: string;
  spaceId: string;
  folderId?: string;
  listId: string;
  createdById: string;
  latestTaskId?: string;
  status: RecurrenceSeriesStatus;
  template: RecurringTaskTemplate;
  schedule: RecurringTaskSchedule;
  generation: RecurringTaskGeneration;
  generatedCount: number;
  nextDueDate?: string;
  nextTriggerAt?: string;
  lastGeneratedAt?: string;
  seriesVersion: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringSeriesUpcomingDate {
  occurrenceNumber: number;
  dueDate: string;
  triggerAt?: string;
}

export interface RecurringSeriesDetail {
  series: RecurringTaskSeries;
  occurrences: Task[];
  upcomingDates: RecurringSeriesUpcomingDate[];
}

export interface RecurringCalendarPreviewItem {
  seriesId: string;
  title: string;
  priority: TaskPriority;
  spaceId: string;
  listId: string;
  occurrenceNumber: number;
  dueDate: string;
  startDate?: string;
  assigneeIds: string[];
  strategy: RecurrenceGenerationStrategy;
}
