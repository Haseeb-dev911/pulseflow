import type { Role } from "./auth";

export type WorkspacePlan = "FREE" | "PRO" | "BUSINESS" | "ENTERPRISE";

export type MemberInviteStatus = "ACTIVE" | "PENDING" | "DEACTIVATED";

export type ViewType = "LIST" | "BOARD" | "CALENDAR" | "TIMELINE" | "TABLE";

export type StatusCategory = "NOT_STARTED" | "ACTIVE" | "REVIEW" | "DONE" | "CLOSED";

export interface CustomStatus {
  id: string;
  workspaceId: string;
  spaceId?: string;
  name: string;
  color: string;
  category: StatusCategory;
  order: number;
  isDefault?: boolean;
}

export type CustomFieldType =
  | "TEXT"
  | "NUMBER"
  | "DROPDOWN"
  | "DATE"
  | "CHECKBOX"
  | "URL"
  | "CURRENCY";

export interface CustomFieldOption {
  id: string;
  label: string;
  color: string;
}

export interface CustomField {
  id: string;
  workspaceId: string;
  spaceId?: string;
  name: string;
  type: CustomFieldType;
  description?: string;
  required?: boolean;
  options?: CustomFieldOption[];
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoColor: string;
  logoInitials: string;
  plan: WorkspacePlan;
  ownerId: string;
  defaultStatusIds: string[];
  memberCount: number;
  isArchived?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  role: Role;
  inviteStatus: MemberInviteStatus;
  teamIds: string[];
  joinedAt: string;
  invitedById?: string;
}

export interface Team {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  leadId: string;
  memberIds: string[];
  createdAt: string;
}

export interface Space {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  isPrivate: boolean;
  memberIds: string[];
  defaultView: ViewType;
  statusIds: string[];
  order: number;
  isArchived?: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}

export interface Folder {
  id: string;
  workspaceId: string;
  spaceId: string;
  name: string;
  description?: string;
  color?: string;
  isCollapsed?: boolean;
  order: number;
  isArchived?: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}

export interface List {
  id: string;
  workspaceId: string;
  spaceId: string;
  /** Undefined when the list lives directly at the Space level without a parent Folder. */
  folderId?: string;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  statusIds: string[];
  taskCount: number;
  order: number;
  isArchived?: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}
