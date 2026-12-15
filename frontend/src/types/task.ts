export type TaskPriority = "URGENT" | "HIGH" | "NORMAL" | "LOW";

export type CustomFieldPrimitiveValue = string | number | boolean | null;

export interface CustomFieldValue {
  fieldId: string;
  value: CustomFieldPrimitiveValue;
}

export interface Subtask {
  id: string;
  taskId: string;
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
  dependencyTaskIds: string[];
  order: number;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}
