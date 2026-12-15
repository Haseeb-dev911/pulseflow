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

export interface CustomPermissionOverrides {
  grant: Permission[];
  deny: Permission[];
}

export type RbacSubject =
  | Role
  | {
      role: Role;
      customPermissions?: CustomPermissionOverrides | null;
    };

/** Permissions strictly locked to the Workspace Owner and never grantable via overrides. */
export const OWNER_ONLY_PERMISSIONS: readonly Permission[] = [
  "workspace:delete",
] as const;

/** High-privilege permissions that cannot be granted to GUEST or MEMBER base roles. */
export const ELEVATED_MANAGEMENT_PERMISSIONS: readonly Permission[] = [
  "workspace:manage",
  "member:manage",
  "settings:manage",
] as const;

/** Baseline permissions an active workspace member cannot be stripped of via deny overrides. */
export const NON_DENIABLE_PERMISSIONS: readonly Permission[] = [
  "workspace:view",
] as const;

const ALL_PERMISSION_SET: ReadonlySet<string> = new Set(ALL_PERMISSIONS);
const OWNER_ONLY_SET: ReadonlySet<Permission> = new Set(OWNER_ONLY_PERMISSIONS);
const ELEVATED_SET: ReadonlySet<Permission> = new Set(
  ELEVATED_MANAGEMENT_PERMISSIONS
);
const NON_DENIABLE_SET: ReadonlySet<Permission> = new Set(
  NON_DENIABLE_PERMISSIONS
);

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

function extractRoleAndOverrides(subject: RbacSubject): {
  role: Role;
  customPermissions?: CustomPermissionOverrides | null;
} {
  if (typeof subject === "string") {
    return { role: subject, customPermissions: undefined };
  }
  return subject;
}

export function normalizeCustomPermissions(
  overrides?: Partial<CustomPermissionOverrides> | null
): CustomPermissionOverrides {
  const grantSet = new Set<Permission>();
  const denySet = new Set<Permission>();

  for (const p of overrides?.grant ?? []) {
    if (ALL_PERMISSION_SET.has(p)) {
      grantSet.add(p);
    }
  }
  for (const p of overrides?.deny ?? []) {
    if (ALL_PERMISSION_SET.has(p) && !grantSet.has(p)) {
      denySet.add(p);
    }
  }

  return {
    grant: ALL_PERMISSIONS.filter((p) => grantSet.has(p)),
    deny: ALL_PERMISSIONS.filter((p) => denySet.has(p)),
  };
}

export function isPermissionGrantAllowedForRole(
  targetRole: Role,
  permission: Permission
): boolean {
  if (targetRole === "OWNER") return false;
  if (OWNER_ONLY_SET.has(permission)) return false;
  if (
    (targetRole === "GUEST" || targetRole === "MEMBER") &&
    ELEVATED_SET.has(permission)
  ) {
    return false;
  }
  return true;
}

/**
 * Resolves effective permissions using strict precedence:
 * 1. OWNER is immutable (all owner permissions).
 * 2. Start from ROLE_PERMISSIONS[role].
 * 3. Add validated grant overrides (respecting role tier & owner-only locks).
 * 4. Subtract deny overrides (preserving baseline NON_DENIABLE_PERMISSIONS).
 */
export function resolveEffectivePermissions(
  subject: RbacSubject
): Permission[] {
  const { role, customPermissions } = extractRoleAndOverrides(subject);
  const base = ROLE_PERMISSIONS[role];
  if (!base) return [];
  if (role === "OWNER" || !customPermissions) {
    return [...base];
  }

  const effective = new Set<Permission>(base);

  for (const permission of customPermissions.grant ?? []) {
    if (
      ALL_PERMISSION_SET.has(permission) &&
      isPermissionGrantAllowedForRole(role, permission)
    ) {
      effective.add(permission);
    }
  }

  for (const permission of customPermissions.deny ?? []) {
    if (
      ALL_PERMISSION_SET.has(permission) &&
      !NON_DENIABLE_SET.has(permission)
    ) {
      effective.delete(permission);
    }
  }

  return ALL_PERMISSIONS.filter((p) => effective.has(p));
}

export function hasPermission(
  subject: RbacSubject,
  permission: Permission
): boolean {
  const { role, customPermissions } = extractRoleAndOverrides(subject);
  if (role === "OWNER" || !customPermissions) {
    return ROLE_PERMISSION_SETS[role]?.has(permission) ?? false;
  }

  if (NON_DENIABLE_SET.has(permission) && ROLE_PERMISSION_SETS[role]?.has(permission)) {
    return true;
  }

  if (customPermissions.deny?.includes(permission)) {
    return false;
  }

  if (
    customPermissions.grant?.includes(permission) &&
    isPermissionGrantAllowedForRole(role, permission)
  ) {
    return true;
  }

  return ROLE_PERMISSION_SETS[role]?.has(permission) ?? false;
}

export function hasAnyPermission(
  subject: RbacSubject,
  permissions: readonly Permission[]
): boolean {
  if (permissions.length === 0) return true;
  return permissions.some((permission) => hasPermission(subject, permission));
}

export function hasAllPermissions(
  subject: RbacSubject,
  permissions: readonly Permission[]
): boolean {
  return permissions.every((permission) => hasPermission(subject, permission));
}

export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
