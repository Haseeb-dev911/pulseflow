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
  Role,
  Space,
  StatusCategory,
  Task,
  TaskPriority,
  Team,
  ViewType,
  Workspace,
  WorkspaceMember,
  WorkspacePlan,
} from "@/types";

export interface CreateWorkspaceInput {
  name: string;
  description?: string;
  plan?: WorkspacePlan;
  logoColor?: string;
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
  defaultView?: ViewType;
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
  folderId?: string;
  name: string;
  description?: string;
  color?: string;
  defaultView?: ViewType;
}

export interface UpdateListInput {
  name?: string;
  description?: string;
  color?: string;
  spaceId?: string;
  /** Pass `null` explicitly to move a List to the Space root (no parent Folder). */
  folderId?: string | null;
  defaultView?: ViewType;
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
}

export type UpdateCustomStatusInput = Partial<
  Pick<CustomStatus, "name" | "color" | "category" | "order" | "isDefault">
>;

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
    "name" | "type" | "description" | "required" | "options" | "spaceId"
  >
>;

export interface CreateTaskInput {
  workspaceId: string;
  spaceId: string;
  folderId?: string;
  listId: string;
  title: string;
  description?: string;
  statusId?: string;
  priority?: TaskPriority;
  assigneeIds?: string[];
  tags?: string[];
  dueDate?: string;
  estimatedMinutes?: number;
  storyPoints?: number;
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
    | "dueDate"
    | "startDate"
    | "estimatedMinutes"
    | "loggedMinutes"
    | "storyPoints"
    | "subtasks"
    | "listId"
    | "folderId"
    | "isArchived"
    | "order"
  >
>;

export interface InviteMemberInput {
  workspaceId: string;
  userId: string;
  role: Role;
  teamIds?: string[];
  invitedById: string;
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
  teams: Team[];
  notifications: Notification[];
  docs: Document[];
  goals: Goal[];
  forms: Form[];
  dashboards: Dashboard[];
}
