import type {
  CustomPermissionOverrides,
  Role,
} from "../constants/rbac.js";

export type UserStatus = "ACTIVE" | "INVITED" | "SUSPENDED";
export type MemberInviteStatus = "ACTIVE" | "PENDING" | "DEACTIVATED";
export type WorkspacePlan = "FREE" | "PRO" | "BUSINESS" | "ENTERPRISE";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  title: string;
  department?: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
  timezone: string;
  status: UserStatus;
  emailVerified: boolean;
  hasCompletedOnboarding: boolean;
}

export interface WorkspaceContextData {
  id: string;
  name: string;
  slug: string;
  plan: WorkspacePlan;
  ownerId: string;
  isArchived: boolean;
  taskSeq: number;
  memberCount: number;
}

export interface MembershipContextData {
  id: string;
  workspaceId: string;
  userId: string;
  role: Role;
  customTagId?: string | null;
  customPermissions: CustomPermissionOverrides;
  inviteStatus: MemberInviteStatus;
}

export interface PaginationQuery {
  page: number;
  limit: number;
  skip: number;
}
