import type {
  CustomPermissionOverrides,
  Permission,
  Role,
  User,
  WorkspaceMember,
} from "@/types";

export const ALL_ROLES: readonly Role[] = [
  "OWNER",
  "ADMIN",
  "MANAGER",
  "MEMBER",
  "GUEST",
] as const;

export const ALL_PERMISSIONS: readonly Permission[] = [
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

export const OWNER_ONLY_PERMISSIONS: readonly Permission[] = [
  "workspace:delete",
] as const;

export const ELEVATED_MANAGEMENT_PERMISSIONS: readonly Permission[] = [
  "workspace:manage",
  "member:manage",
  "settings:manage",
] as const;

export const NON_DENIABLE_PERMISSIONS: readonly Permission[] = [
  "workspace:view",
] as const;

export interface PermissionCatalogItem {
  permission: Permission;
  label: string;
  description: string;
  group: "Workspace & Settings" | "Members & Teams" | "Spaces & Lists" | "Tasks & Time" | "Docs, Goals, Forms & Dashboards";
}

export const PERMISSION_CATALOG: readonly PermissionCatalogItem[] = [
  { permission: "workspace:view", label: "View workspace", description: "Open workspace overview and navigation.", group: "Workspace & Settings" },
  { permission: "workspace:manage", label: "Manage workspace", description: "Configure workspace profile, private spaces, and automations audit.", group: "Workspace & Settings" },
  { permission: "workspace:delete", label: "Delete workspace", description: "Permanently delete the workspace (Owner only).", group: "Workspace & Settings" },
  { permission: "settings:view", label: "View settings", description: "Browse workspace settings.", group: "Workspace & Settings" },
  { permission: "settings:manage", label: "Manage settings", description: "Edit workspace settings, custom fields, and statuses.", group: "Workspace & Settings" },

  { permission: "member:view", label: "View directory", description: "See workspace members and custom tags.", group: "Members & Teams" },
  { permission: "member:invite", label: "Invite members", description: "Send and revoke workspace invitations.", group: "Members & Teams" },
  { permission: "member:manage", label: "Manage members & tags", description: "Update roles, custom tags, and member permission overrides.", group: "Members & Teams" },
  { permission: "team:manage", label: "Manage teams", description: "Create, update, and delete functional teams.", group: "Members & Teams" },

  { permission: "space:view", label: "View spaces", description: "Access shared and assigned spaces.", group: "Spaces & Lists" },
  { permission: "space:create", label: "Create spaces", description: "Add new spaces to the workspace.", group: "Spaces & Lists" },
  { permission: "space:update", label: "Edit spaces", description: "Modify space details and members.", group: "Spaces & Lists" },
  { permission: "space:delete", label: "Delete spaces", description: "Delete spaces and nested items.", group: "Spaces & Lists" },
  { permission: "folder:create", label: "Create folders", description: "Add folders inside spaces.", group: "Spaces & Lists" },
  { permission: "folder:update", label: "Edit folders", description: "Rename or move folders.", group: "Spaces & Lists" },
  { permission: "folder:delete", label: "Delete folders", description: "Delete folders.", group: "Spaces & Lists" },
  { permission: "list:create", label: "Create lists", description: "Add task lists.", group: "Spaces & Lists" },
  { permission: "list:update", label: "Edit lists", description: "Update list properties.", group: "Spaces & Lists" },
  { permission: "list:delete", label: "Delete lists", description: "Delete task lists.", group: "Spaces & Lists" },

  { permission: "task:view", label: "View tasks", description: "Browse tasks across permitted lists.", group: "Tasks & Time" },
  { permission: "task:create", label: "Create tasks", description: "Create new tasks and subtasks.", group: "Tasks & Time" },
  { permission: "task:update", label: "Update tasks", description: "Edit task status, dates, attachments, and subtasks.", group: "Tasks & Time" },
  { permission: "task:delete", label: "Delete tasks", description: "Delete tasks.", group: "Tasks & Time" },
  { permission: "task:assign", label: "Assign tasks", description: "Assign members to tasks.", group: "Tasks & Time" },
  { permission: "comment:create", label: "Post comments", description: "Comment on tasks, docs, and whiteboards.", group: "Tasks & Time" },
  { permission: "time:track", label: "Track personal time", description: "Run timers and log personal time entries.", group: "Tasks & Time" },
  { permission: "time:view_all", label: "View team workload", description: "Inspect team time tracking and workload.", group: "Tasks & Time" },

  { permission: "doc:view", label: "View docs & whiteboards", description: "Read docs and view whiteboards.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "doc:create", label: "Create docs & whiteboards", description: "Create new documents and whiteboards.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "doc:edit", label: "Edit docs & whiteboards", description: "Edit rich-text docs and canvas items.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "goal:view", label: "View goals", description: "Browse workspace and team OKRs.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "goal:manage", label: "Manage goals", description: "Create, edit, and delete goals and targets.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "form:view", label: "View forms", description: "Browse forms and submissions.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "form:manage", label: "Manage forms", description: "Build, publish, and convert form submissions.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "dashboard:view", label: "View dashboards", description: "View analytics dashboards.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "dashboard:create", label: "Create dashboards", description: "Create custom dashboards.", group: "Docs, Goals, Forms & Dashboards" },
  { permission: "dashboard:manage", label: "Manage dashboards", description: "Configure and delete dashboards.", group: "Docs, Goals, Forms & Dashboards" },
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

const OWNER_ONLY_SET: ReadonlySet<Permission> = new Set(OWNER_ONLY_PERMISSIONS);
const ELEVATED_SET: ReadonlySet<Permission> = new Set(
  ELEVATED_MANAGEMENT_PERMISSIONS
);
const NON_DENIABLE_SET: ReadonlySet<Permission> = new Set(
  NON_DENIABLE_PERMISSIONS
);

export type PermissionSubject =
  | User
  | WorkspaceMember
  | {
      role: Role;
      customPermissions?: CustomPermissionOverrides | null;
      effectivePermissions?: readonly Permission[];
    }
  | Role
  | null
  | undefined;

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

export function isPermissionDeniable(permission: Permission): boolean {
  return !NON_DENIABLE_SET.has(permission);
}

export function resolveEffectivePermissions(
  subject: PermissionSubject
): Permission[] {
  if (!subject) return [];
  if (typeof subject === "string") {
    return [...ROLE_PERMISSIONS[subject]];
  }
  if (
    "effectivePermissions" in subject &&
    Array.isArray(subject.effectivePermissions) &&
    subject.effectivePermissions.length > 0
  ) {
    return [...subject.effectivePermissions];
  }

  const base = ROLE_PERMISSIONS[subject.role];
  if (!base) return [];
  if (subject.role === "OWNER") return [...base];

  const overrides =
    "customPermissions" in subject ? subject.customPermissions : undefined;
  if (!overrides) return [...base];

  const effective = new Set<Permission>(base);
  for (const p of overrides.grant ?? []) {
    if (isPermissionGrantAllowedForRole(subject.role, p)) {
      effective.add(p);
    }
  }
  for (const p of overrides.deny ?? []) {
    if (!NON_DENIABLE_SET.has(p)) {
      effective.delete(p);
    }
  }

  return ALL_PERMISSIONS.filter((p) => effective.has(p));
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
  if (!subject) return false;
  if (typeof subject === "string") {
    return ROLE_PERMISSION_SETS[subject].has(permission);
  }
  if (
    "effectivePermissions" in subject &&
    Array.isArray(subject.effectivePermissions) &&
    subject.effectivePermissions.length > 0
  ) {
    return subject.effectivePermissions.includes(permission);
  }
  if ("customPermissions" in subject && subject.customPermissions) {
    return resolveEffectivePermissions(subject).includes(permission);
  }
  return ROLE_PERMISSION_SETS[subject.role].has(permission);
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
