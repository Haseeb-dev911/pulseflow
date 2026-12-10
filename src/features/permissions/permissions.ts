import type { Permission, Role, User, WorkspaceMember } from "@/types";

export const ALL_ROLES: readonly Role[] = [
  "OWNER",
  "ADMIN",
  "MANAGER",
  "MEMBER",
  "GUEST",
] as const;

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "Workspace Owner",
  ADMIN: "Admin",
  MANAGER: "Manager / Team Lead",
  MEMBER: "Member",
  GUEST: "Guest",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  OWNER: "Full control over workspace settings, billing, members, and all projects.",
  ADMIN: "Manage members, teams, spaces, dashboards, and workspace configuration.",
  MANAGER: "Lead teams, create spaces and folders, manage sprints, and track team time.",
  MEMBER: "Create and update tasks, collaborate in docs, and log personal time.",
  GUEST: "View shared spaces, tasks, and docs and post comments with limited access.",
};

const GUEST_PERMISSIONS: readonly Permission[] = [
  "workspace:view",
  "space:view",
  "task:view",
  "comment:create",
  "dashboard:view",
  "doc:view",
  "goal:view",
  "settings:view",
] as const;

const MEMBER_PERMISSIONS: readonly Permission[] = [
  ...GUEST_PERMISSIONS,
  "member:view",
  "task:create",
  "task:update",
  "task:assign",
  "time:track",
  "doc:create",
  "doc:edit",
  "form:view",
] as const;

const MANAGER_PERMISSIONS: readonly Permission[] = [
  ...MEMBER_PERMISSIONS,
  "team:manage",
  "space:create",
  "space:update",
  "folder:create",
  "folder:update",
  "folder:delete",
  "list:create",
  "list:update",
  "list:delete",
  "task:delete",
  "time:view_all",
  "dashboard:create",
  "dashboard:manage",
  "goal:manage",
  "form:manage",
] as const;

const ADMIN_PERMISSIONS: readonly Permission[] = [
  ...MANAGER_PERMISSIONS,
  "workspace:manage",
  "member:invite",
  "member:manage",
  "space:delete",
  "settings:manage",
] as const;

const OWNER_PERMISSIONS: readonly Permission[] = [
  ...ADMIN_PERMISSIONS,
  "workspace:delete",
] as const;

/**
 * Centralized RBAC permission matrix keyed by Role.
 * All UI guards, navigation filters, and service checks derive from this map.
 */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  OWNER: OWNER_PERMISSIONS,
  ADMIN: ADMIN_PERMISSIONS,
  MANAGER: MANAGER_PERMISSIONS,
  MEMBER: MEMBER_PERMISSIONS,
  GUEST: GUEST_PERMISSIONS,
};

const ROLE_PERMISSION_SETS: Record<Role, ReadonlySet<Permission>> = {
  OWNER: new Set(OWNER_PERMISSIONS),
  ADMIN: new Set(ADMIN_PERMISSIONS),
  MANAGER: new Set(MANAGER_PERMISSIONS),
  MEMBER: new Set(MEMBER_PERMISSIONS),
  GUEST: new Set(GUEST_PERMISSIONS),
};

export type PermissionSubject =
  | User
  | WorkspaceMember
  | { role: Role }
  | Role
  | null
  | undefined;

function extractRole(subject: PermissionSubject): Role | null {
  if (!subject) return null;
  if (typeof subject === "string") return subject;
  return subject.role;
}

/**
 * Resolve the effective role for a user within the current workspace context.
 * Prefers an explicit workspace membership role when present, falling back to user.role.
 */
export function resolveEffectiveRole(
  user: User | null | undefined,
  membership?: WorkspaceMember | null
): Role | null {
  if (membership) return membership.role;
  if (user) return user.role;
  return null;
}

/**
 * Check whether a user, workspace member, or role has the requested permission.
 */
export function can(subject: PermissionSubject, permission: Permission): boolean {
  const role = extractRole(subject);
  if (!role) return false;
  return ROLE_PERMISSION_SETS[role].has(permission);
}

/**
 * Check whether a subject holds at least one of the specified permissions.
 */
export function canAny(
  subject: PermissionSubject,
  permissions: readonly Permission[]
): boolean {
  if (permissions.length === 0) return true;
  return permissions.some((permission) => can(subject, permission));
}

/**
 * Check whether a subject holds every one of the specified permissions.
 */
export function canAll(
  subject: PermissionSubject,
  permissions: readonly Permission[]
): boolean {
  return permissions.every((permission) => can(subject, permission));
}

/**
 * Return the immutable list of permissions granted to a given role.
 */
export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
