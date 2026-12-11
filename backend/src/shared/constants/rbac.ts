export const ALL_ROLES = [
  "OWNER",
  "ADMIN",
  "MANAGER",
  "MEMBER",
  "GUEST",
] as const;

export type Role = (typeof ALL_ROLES)[number];

export const INVITABLE_ROLES = ["ADMIN", "MANAGER", "MEMBER", "GUEST"] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export const ALL_PERMISSIONS = [
  "workspace:view",
  "workspace:manage",
  "workspace:delete",
  "member:view",
  "member:invite",
  "member:manage",
  "team:manage",
  "space:view",
  "space:create",
  "space:update",
  "space:delete",
  "folder:create",
  "folder:update",
  "folder:delete",
  "list:create",
  "list:update",
  "list:delete",
  "task:view",
  "task:create",
  "task:update",
  "task:delete",
  "task:assign",
  "comment:create",
  "time:track",
  "time:view_all",
  "dashboard:view",
  "dashboard:create",
  "dashboard:manage",
  "doc:view",
  "doc:create",
  "doc:edit",
  "goal:view",
  "goal:manage",
  "form:view",
  "form:manage",
  "settings:view",
  "settings:manage",
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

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
 * Exact 1:1 mirror of frontend/src/features/permissions/permissions.ts (5 roles, 37 permissions).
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

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSION_SETS[role]?.has(permission) ?? false;
}

export function hasAnyPermission(
  role: Role,
  permissions: readonly Permission[]
): boolean {
  if (permissions.length === 0) return true;
  return permissions.some((permission) => hasPermission(role, permission));
}

export function hasAllPermissions(
  role: Role,
  permissions: readonly Permission[]
): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
