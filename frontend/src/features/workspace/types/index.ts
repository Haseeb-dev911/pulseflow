import type {
  CustomField,
  CustomFieldOption,
  CustomFieldType,
  CustomStatus,
  Dashboard,
  Document,
  Folder,
  Form,
  Goal,
  List,
  Notification,
  RecurrenceEditScope,
  RecurringTaskSeries,
  Role,
  Space,
  StatusCategory,
  Task,
  TaskChecklistItem,
  TaskPriority,
  Team,
  ViewType,
  Workspace,
  WorkspaceMember,
  WorkspacePlan,
} from "@/types";
import type { CommentWithAuthor, MemberTag } from "@/types/workspace";

export interface CreateWorkspaceInput {
  name: string;
  slug?: string;
  description?: string;
  plan?: WorkspacePlan;
  logoColor?: string;
  initialSpace?: {
    name?: string;
    color?: string;
    icon?: string;
  };
  initialList?: {
    name?: string;
  };
}

export type UpdateWorkspaceInput = Partial<
  Pick<
    Workspace,
    "name" | "description" | "logoColor" | "plan" | "isArchived" | "archivedAt"
  >
>;

export interface CreateSpaceInput {
  workspaceId: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  isPrivate?: boolean;
  memberIds?: string[];
  defaultView?: ViewType;
  enabledViews?: ViewType[];
  statusIds?: string[];
  order?: number;
}

export type UpdateSpaceInput = Partial<
  Pick<
    Space,
    | "name"
    | "description"
    | "color"
    | "icon"
    | "isPrivate"
    | "memberIds"
    | "defaultView"
    | "enabledViews"
    | "statusIds"
    | "order"
    | "isArchived"
    | "archivedAt"
  >
>;

export interface CreateFolderInput {
  workspaceId: string;
  spaceId: string;
  name: string;
  description?: string;
  color?: string;
  isCollapsed?: boolean;
  order?: number;
}

export type UpdateFolderInput = Partial<
  Pick<
    Folder,
    | "name"
    | "description"
    | "color"
    | "spaceId"
    | "isCollapsed"
    | "order"
    | "isArchived"
    | "archivedAt"
  >
>;

export interface CreateListInput {
  workspaceId: string;
  spaceId: string;
  folderId?: string | null;
  name: string;
  description?: string;
  color?: string;
  defaultView?: ViewType;
  enabledViews?: ViewType[];
  statusIds?: string[];
  order?: number;
}

export interface UpdateListInput {
  name?: string;
  description?: string | null;
  color?: string | null;
  spaceId?: string;
  /** Pass `null` explicitly to move a List to the Space root (no parent Folder). */
  folderId?: string | null;
  defaultView?: ViewType;
  enabledViews?: ViewType[];
  statusIds?: string[];
  order?: number;
  isArchived?: boolean;
  archivedAt?: string;
}

export interface CreateCustomStatusInput {
  workspaceId: string;
  spaceId?: string;
  name: string;
  color: string;
  category: StatusCategory;
  order?: number;
  isDefault?: boolean;
}

export type UpdateCustomStatusInput = Partial<
  Pick<CustomStatus, "name" | "color" | "category" | "order" | "isDefault">
> & {
  spaceId?: string | null;
};

export interface CreateCustomFieldInput {
  workspaceId: string;
  spaceId?: string;
  name: string;
  type: CustomFieldType;
  description?: string;
  required?: boolean;
  options?: CustomFieldOption[];
}

export type UpdateCustomFieldInput = Partial<
  Pick<
    CustomField,
    "name" | "type" | "description" | "required" | "options"
  >
> & {
  spaceId?: string | null;
};

export interface CreateTaskInput {
  workspaceId: string;
  spaceId?: string;
  folderId?: string | null;
  listId: string;
  title: string;
  description?: string;
  statusId?: string;
  priority?: TaskPriority;
  assigneeIds?: string[];
  tags?: string[];
  dueDate?: string;
  startDate?: string;
  estimatedMinutes?: number;
  storyPoints?: number;
  checklists?: TaskChecklistItem[];
  order?: number;
}

export type UpdateTaskInput = Partial<
  Pick<
    Task,
    | "title"
    | "description"
    | "statusId"
    | "priority"
    | "assigneeIds"
    | "tags"
    | "estimatedMinutes"
    | "loggedMinutes"
    | "storyPoints"
    | "subtasks"
    | "checklists"
    | "listId"
    | "spaceId"
    | "customFieldValues"
    | "isArchived"
    | "order"
  >
> & {
  folderId?: string | null;
  dueDate?: string | null;
  startDate?: string | null;
  recurrenceEditScope?: RecurrenceEditScope;
};

export interface InviteMemberInput {
  workspaceId: string;
  email: string;
  role: Exclude<Role, "OWNER">;
  teamIds?: string[];
}

export interface CreateTeamInput {
  name: string;
  description?: string;
  color?: string;
  leadId: string;
  memberIds?: string[];
}

export interface UpdateTeamInput {
  name?: string;
  description?: string;
  color?: string;
  leadId?: string;
  memberIds?: string[];
}

export interface ListTimeEntriesQuery {
  userId?: string;
  taskId?: string;
  from?: string;
  to?: string;
  billable?: boolean;
  page?: number;
  limit?: number;
}

export interface StartTimerInput {
  taskId: string;
  description?: string;
  billable?: boolean;
}

export interface CreateManualTimeEntryInput {
  taskId: string;
  description?: string;
  startedAt?: string;
  endedAt?: string;
  durationMinutes?: number;
  billable?: boolean;
}

export interface UpdateTimeEntryInput {
  description?: string;
  startedAt?: string;
  endedAt?: string;
  durationMinutes?: number;
  billable?: boolean;
}

export interface WorkspaceSnapshot {
  workspace: Workspace;
  spaces: Space[];
  folders: Folder[];
  lists: List[];
  tasks: Task[];
  statuses: CustomStatus[];
  customFields: CustomField[];
  members: WorkspaceMember[];
  memberTags?: MemberTag[];
  teams: Team[];
  notifications: Notification[];
  docs: Document[];
  goals: Goal[];
  forms: Form[];
  dashboards: Dashboard[];
  recentComments?: CommentWithAuthor[];
  recurringSeries?: RecurringTaskSeries[];
}
