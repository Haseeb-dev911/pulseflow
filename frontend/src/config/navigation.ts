import { can, type PermissionSubject } from "@/features/permissions/permissions";
import type { Permission } from "@/types";

export type NavSection = "PRIMARY" | "WORKSPACE" | "ADMINISTRATION";

export type NavIconName =
  | "Home"
  | "CheckSquare"
  | "Inbox"
  | "Layers"
  | "LayoutDashboard"
  | "LayoutTemplate"
  | "FileText"
  | "Target"
  | "PenTool"
  | "ClipboardList"
  | "Clock"
  | "Users"
  | "Settings";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconName;
  section: NavSection;
  requiredPermission: Permission;
  description: string;
  badgeKey?: "unreadNotifications" | "myOpenTasks";
}

export interface RouteMeta {
  path: string;
  title: string;
  description: string;
  requiredPermission?: Permission;
  requiresAuth: boolean;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  {
    id: "home",
    label: "Home",
    href: "/home",
    icon: "Home",
    section: "PRIMARY",
    requiredPermission: "workspace:view",
    description: "Daily focus, assigned tasks, and workspace pulse.",
  },
  {
    id: "inbox",
    label: "Inbox",
    href: "/inbox",
    icon: "Inbox",
    section: "PRIMARY",
    requiredPermission: "workspace:view",
    description: "Mentions, status updates, and task notifications.",
    badgeKey: "unreadNotifications",
  },
  {
    id: "my-tasks",
    label: "My Tasks",
    href: "/my-tasks",
    icon: "CheckSquare",
    section: "PRIMARY",
    requiredPermission: "task:view",
    description: "Tasks assigned to you across all spaces and lists.",
    badgeKey: "myOpenTasks",
  },
  {
    id: "spaces",
    label: "Spaces",
    href: "/spaces",
    icon: "Layers",
    section: "PRIMARY",
    requiredPermission: "space:view",
    description: "Hierarchical spaces, folders, and task lists.",
  },
  {
    id: "dashboards",
    label: "Dashboards",
    href: "/dashboards",
    icon: "LayoutDashboard",
    section: "WORKSPACE",
    requiredPermission: "dashboard:view",
    description: "Sprint burndown, workload, and delivery KPIs.",
  },
  {
    id: "templates",
    label: "Templates",
    href: "/templates",
    icon: "LayoutTemplate",
    section: "WORKSPACE",
    requiredPermission: "task:view",
    description: "Reusable task and project blueprints across your workspace.",
  },
  {
    id: "docs",
    label: "Docs",
    href: "/docs",
    icon: "FileText",
    section: "WORKSPACE",
    requiredPermission: "doc:view",
    description: "Shared runbooks, specs, and team knowledge base.",
  },
  {
    id: "goals",
    label: "Goals",
    href: "/goals",
    icon: "Target",
    section: "WORKSPACE",
    requiredPermission: "goal:view",
    description: "OKRs and measurable key results linked to tasks.",
  },
  {
    id: "whiteboards",
    label: "Whiteboards",
    href: "/whiteboards",
    icon: "PenTool",
    section: "WORKSPACE",
    requiredPermission: "doc:view",
    description: "Collaborative spatial canvases and architecture diagrams.",
  },
  {
    id: "forms",
    label: "Forms",
    href: "/forms",
    icon: "ClipboardList",
    section: "WORKSPACE",
    requiredPermission: "form:view",
    description: "Intake forms that route submissions directly into lists.",
  },
  {
    id: "time-tracking",
    label: "Time Tracking",
    href: "/time-tracking",
    icon: "Clock",
    section: "WORKSPACE",
    requiredPermission: "time:track",
    description: "Logged hours, billable entries, and sprint effort.",
  },
  {
    id: "people",
    label: "People",
    href: "/people",
    icon: "Users",
    section: "ADMINISTRATION",
    requiredPermission: "member:view",
    description: "Workspace roster, roles, teams, and invitations.",
  },
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    icon: "Settings",
    section: "ADMINISTRATION",
    requiredPermission: "settings:view",
    description: "Workspace preferences, statuses, and RBAC matrix.",
  },
] as const;

export const AUTH_ROUTES = {
  login: "/login",
  signup: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
  acceptInvitation: "/accept-invitation",
  onboarding: "/onboarding",
} as const;

export const ROUTE_META: readonly RouteMeta[] = [
  {
    path: "/login",
    title: "Sign in",
    description: "Sign in to your PulseFlow workspace.",
    requiresAuth: false,
  },
  {
    path: "/signup",
    title: "Create account",
    description: "Start a new PulseFlow workspace.",
    requiresAuth: false,
  },
  {
    path: "/forgot-password",
    title: "Forgot password",
    description: "Request a mock password reset link.",
    requiresAuth: false,
  },
  {
    path: "/reset-password",
    title: "Reset password",
    description: "Set a new password for your account.",
    requiresAuth: false,
  },
  {
    path: "/verify-email",
    title: "Verify email",
    description: "Confirm your email address to activate your workspace.",
    requiresAuth: false,
  },
  {
    path: "/accept-invitation",
    title: "Accept invitation",
    description: "Join an existing PulseFlow workspace.",
    requiresAuth: false,
  },
  {
    path: "/onboarding",
    title: "Workspace onboarding",
    description: "Configure your role, workspace name, and starter spaces.",
    requiresAuth: true,
  },
  ...PRIMARY_NAV_ITEMS.map((item) => ({
    path: item.href,
    title: item.label,
    description: item.description,
    requiredPermission: item.requiredPermission,
    requiresAuth: true,
  })),
] as const;

/**
 * Filter sidebar navigation items by the subject's RBAC permissions.
 */
export function getVisibleNavItems(
  subject: PermissionSubject,
  section?: NavSection
): NavItem[] {
  return PRIMARY_NAV_ITEMS.filter(
    (item) =>
      (!section || item.section === section) &&
      can(subject, item.requiredPermission)
  );
}

/**
 * Look up route metadata for a pathname.
 */
export function getRouteMeta(pathname: string): RouteMeta | undefined {
  return ROUTE_META.find(
    (route) => pathname === route.path || pathname.startsWith(`${route.path}/`)
  );
}
