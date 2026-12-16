import type {
  CustomPermissionOverrides,
  Permission,
  Role,
  UserStatus,
} from "./auth";

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  title: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
  status: UserStatus;
}

export interface CommentAuthorSummary {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  avatarUrl?: string;
}

export interface CommentWithAuthor {
  id: string;
  workspaceId: string;
  taskId: string;
  authorId: string;
  body: string;
  mentions: string[];
  isEdited?: boolean;
  createdAt: string;
  updatedAt: string;
  author?: CommentAuthorSummary;
  taskKey?: string;
  taskTitle?: string;
}

export type InvitationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "DECLINED"
  | "REVOKED"
  | "EXPIRED";

export interface MemberTag {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  color: string;
  description: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: Exclude<Role, "OWNER">;
  customTagId?: string | null;
  customTag?: MemberTag | null;
  customPermissions?: CustomPermissionOverrides;
  teamIds: string[];
  invitedById: string;
  status: InvitationStatus;
  expiresAt: string;
  respondedAt?: string;
  acceptedByUserId?: string;
  createdAt: string;
  updatedAt: string;
  invitedBy?: UserSummary;
}

export interface InvitationPreview {
  id: string;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  inviterTitle: string;
  role: Exclude<Role, "OWNER">;
  customTag?: Pick<MemberTag, "id" | "name" | "color"> | null;
  customPermissions?: CustomPermissionOverrides;
  maskedEmail: string;
  hasExistingAccount: boolean;
  expiresAt: string;
  status: InvitationStatus;
}

export interface PendingUserInvitation {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  workspaceLogoColor: string;
  workspaceLogoInitials: string;
  role: Exclude<Role, "OWNER">;
  customTag?: Pick<MemberTag, "id" | "name" | "color"> | null;
  customPermissions?: CustomPermissionOverrides;
  inviterName: string;
  inviterTitle: string;
  expiresAt: string;
  createdAt: string;
}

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
  customTagId?: string | null;
  customTag?: MemberTag | null;
  customPermissions?: CustomPermissionOverrides;
  effectivePermissions?: Permission[];
  inviteStatus: MemberInviteStatus;
  teamIds: string[];
  joinedAt: string;
  invitedById?: string;
  user?: UserSummary;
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
  enabledViews?: ViewType[];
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
  enabledViews?: ViewType[];
  statusIds: string[];
  taskCount: number;
  order: number;
  isArchived?: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}
