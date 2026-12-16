import type {
  CustomFieldOption,
  CustomFieldPrimitiveValue,
  CustomFieldType,
  CustomStatus,
  CustomField,
  Folder,
  List,
  Space,
  StatusCategory,
  Task,
  TaskPriority,
  ViewType,
  Attachment,
} from "./index";

export type TemplateVisibility = "WORKSPACE" | "PRIVATE";

export interface TemplateSubtaskNode {
  key: string;
  parentKey?: string;
  title: string;
  completed: boolean;
  assigneeId?: string;
  dueOffsetDays?: number;
  order: number;
}

export interface TemplateChecklistItem {
  title: string;
  completed: boolean;
  order: number;
}

export interface TaskTemplateCustomFieldEntry {
  fieldId?: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: CustomFieldOption[];
  value: CustomFieldPrimitiveValue;
}

export interface TemplateAttachmentRef {
  sourceAttachmentId?: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url?: string;
}

export interface TaskTemplatePayload {
  title: string;
  description: string;
  priority: TaskPriority;
  statusId?: string;
  statusCategory?: StatusCategory;
  tags: string[];
  estimatedMinutes?: number;
  storyPoints?: number;
  startOffsetDays?: number;
  dueOffsetDays?: number;
  assigneeIds: string[];
  watcherIds: string[];
  subtasks: TemplateSubtaskNode[];
  checklistItems: TemplateChecklistItem[];
  customFields: TaskTemplateCustomFieldEntry[];
  dependencyTaskIds: string[];
  attachments: TemplateAttachmentRef[];
}

export interface TaskTemplate {
  id: string;
  workspaceId: string;
  createdById: string;
  visibility: TemplateVisibility;
  name: string;
  description: string;
  category: string;
  tags: string[];
  sourceTaskId?: string;
  template: TaskTemplatePayload;
  usageCount: number;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectTemplateStatus {
  key: string;
  name: string;
  color: string;
  category: StatusCategory;
  order: number;
  isDefault: boolean;
}

export interface ProjectTemplateCustomField {
  key: string;
  name: string;
  type: CustomFieldType;
  description?: string;
  required: boolean;
  options: CustomFieldOption[];
}

export interface ProjectTemplateFolder {
  key: string;
  name: string;
  description?: string;
  color: string;
  isCollapsed: boolean;
  order: number;
}

export interface ProjectTemplateList {
  key: string;
  folderKey?: string;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  enabledViews: ViewType[];
  statusKeys: string[];
  order: number;
}

export interface ProjectTemplateTaskCustomFieldVal {
  fieldKey: string;
  value: CustomFieldPrimitiveValue;
}

export interface ProjectTemplateTask {
  key: string;
  listKey: string;
  title: string;
  description: string;
  priority: TaskPriority;
  statusKey?: string;
  tags: string[];
  estimatedMinutes?: number;
  storyPoints?: number;
  startOffsetDays?: number;
  dueOffsetDays?: number;
  assigneeIds: string[];
  order: number;
  subtasks: TemplateSubtaskNode[];
  checklistItems: TemplateChecklistItem[];
  customFieldValues: ProjectTemplateTaskCustomFieldVal[];
  dependsOnTaskKeys: string[];
}

export interface ProjectTemplateSpaceConfig {
  name: string;
  description: string;
  color: string;
  icon: string;
  defaultView: ViewType;
  enabledViews: ViewType[];
}

export interface ProjectTemplate {
  id: string;
  workspaceId: string;
  createdById: string;
  visibility: TemplateVisibility;
  name: string;
  description: string;
  category: string;
  tags: string[];
  sourceSpaceId?: string;
  spaceConfig: ProjectTemplateSpaceConfig;
  customStatuses: ProjectTemplateStatus[];
  customFields: ProjectTemplateCustomField[];
  folders: ProjectTemplateFolder[];
  lists: ProjectTemplateList[];
  tasks: ProjectTemplateTask[];
  usageCount: number;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApplyTaskTemplateResult {
  task: Task;
  attachments: Attachment[];
}

export interface ApplyProjectTemplateResult {
  space: Space;
  statuses: CustomStatus[];
  customFields: CustomField[];
  folders: Folder[];
  lists: List[];
  tasksCreatedCount: number;
  subtasksCreatedCount: number;
  dependenciesCreatedCount: number;
}
