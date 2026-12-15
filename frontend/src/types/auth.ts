/**
 * Core role and identity types for PulseFlow.
 * Used across RBAC checks, workspace membership, and dev-session auth.
 */

export type Role = "OWNER" | "ADMIN" | "MANAGER" | "MEMBER" | "GUEST";

export type Permission =
  | "workspace:view"
  | "workspace:manage"
  | "workspace:delete"
  | "member:view"
  | "member:invite"
  | "member:manage"
  | "team:manage"
  | "space:view"
  | "space:create"
  | "space:update"
  | "space:delete"
  | "folder:create"
  | "folder:update"
  | "folder:delete"
  | "list:create"
  | "list:update"
  | "list:delete"
  | "task:view"
  | "task:create"
  | "task:update"
  | "task:delete"
  | "task:assign"
  | "comment:create"
  | "time:track"
  | "time:view_all"
  | "dashboard:view"
  | "dashboard:create"
  | "dashboard:manage"
  | "doc:view"
  | "doc:create"
  | "doc:edit"
  | "goal:view"
  | "goal:manage"
  | "form:view"
  | "form:manage"
  | "settings:view"
  | "settings:manage";

export interface CustomPermissionOverrides {
  grant: Permission[];
  deny: Permission[];
}

export type UserStatus = "ACTIVE" | "INVITED" | "SUSPENDED";

export interface User {
  id: string;
  name: string;
  email: string;
  /** Default / active role associated with the user profile in dev mode. */
  role: Role;
  title: string;
  department?: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
  timezone: string;
  status: UserStatus;
  emailVerified: boolean;
  hasCompletedOnboarding: boolean;
  createdAt: string;
  lastActiveAt: string;
}
