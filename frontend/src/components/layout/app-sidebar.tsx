"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckSquare,
  ClipboardList,
  Clock,
  FileText,
  History,
  Home,
  Inbox,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  PenTool,
  Plus,
  Settings,
  Star,
  Target,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/common/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { SpaceTree } from "@/features/navigation/components/space-tree";
import {
  type AppNavIconName,
  type AppNavSection,
  useNavigationState,
} from "@/features/navigation/hooks/use-navigation-state";
import {
  PermissionGuard,
  ROLE_LABELS,
  useRole,
} from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { QuickCreateTab } from "./quick-create-dialog";
import { WorkspaceSwitcher } from "./workspace-switcher";

const NAV_ICON_MAP: Record<
  AppNavIconName,
  React.ComponentType<{ className?: string }>
> = {
  Home,
  Inbox,
  CheckSquare,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  FileText,
  Target,
  PenTool,
  ClipboardList,
  Clock,
  Users,
  Settings,
};

const SECTION_META: readonly { key: AppNavSection; label: string }[] = [
  { key: "PRIMARY", label: "Core" },
  { key: "WORKSPACE", label: "Workspace" },
  { key: "ADMINISTRATION", label: "Administration" },
];

export interface AppSidebarProps {
  collapsed?: boolean;
  onNavigate?: () => void;
  onOpenQuickCreate: (tab?: QuickCreateTab, spaceId?: string) => void;
}

export function AppSidebar({
  collapsed = false,
  onNavigate,
  onOpenQuickCreate,
}: AppSidebarProps) {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const role = useRole() ?? user?.role ?? "MEMBER";

  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const notifications = useWorkspaceStore((state) => state.notifications);

  const {
    visibleNavItems,
    favorites,
    recentVisits,
    toggleFavorite,
  } = useNavigationState();

  const unreadNotifications = React.useMemo(
    () =>
      notifications.filter(
        (n) => (!user || n.recipientId === user.id) && !n.isRead
      ).length,
    [notifications, user]
  );

  const myOpenTasks = React.useMemo(() => {
    if (!user) return 0;
    const closedStatusIds = new Set(
      statuses
        .filter((s) => s.category === "DONE" || s.category === "CLOSED")
        .map((s) => s.id)
    );
    return tasks.filter(
      (t) =>
        t.assigneeIds.includes(user.id) && !closedStatusIds.has(t.statusId)
    ).length;
  }, [tasks, statuses, user]);

  const getBadgeCount = (
    badgeKey?: "unreadNotifications" | "myOpenTasks"
  ): number => {
    if (badgeKey === "unreadNotifications") return unreadNotifications;
    if (badgeKey === "myOpenTasks") return myOpenTasks;
    return 0;
  };

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand + Workspace Switcher */}
      <div className={cn("space-y-3 p-3", collapsed && "px-2")}>
        <div
          className={cn(
            "flex items-center",
            collapsed ? "justify-center" : "justify-between px-1"
          )}
        >
          <Link
            href="/home"
            onClick={onNavigate}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <BrandLogo size="sm" collapsed={collapsed} />
          </Link>
        </div>

        <WorkspaceSwitcher collapsed={collapsed} />

        <PermissionGuard
          permissions={[
            "task:create",
            "list:create",
            "folder:create",
            "space:create",
          ]}
          requireAll={false}
          mode="hide"
        >
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  onClick={() => onOpenQuickCreate("task")}
                  className="mx-auto flex size-9"
                  aria-label="Quick create"
                >
                  <Plus className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Quick create</TooltipContent>
            </Tooltip>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => onOpenQuickCreate("task")}
              className="w-full justify-start gap-2 shadow-2xs"
            >
              <Plus className="size-4" />
              <span>Quick create</span>
            </Button>
          )}
        </PermissionGuard>
      </div>

      {/* Scrollable Navigation Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-2.5 pb-4">
        {SECTION_META.map((section) => {
          const sectionItems = visibleNavItems.filter(
            (item) => item.section === section.key
          );
          if (sectionItems.length === 0) return null;

          return (
            <div key={section.key} className="space-y-0.5">
              {!collapsed && (
                <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                  {section.label}
                </div>
              )}

              {sectionItems.map((item) => {
                const Icon = NAV_ICON_MAP[item.icon];
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                const badgeCount = getBadgeCount(item.badgeKey);

                const linkContent = (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                      collapsed && "justify-center px-0 py-2",
                      isActive
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/85 hover:bg-muted/70 hover:text-foreground"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={cn(
                          "size-4 shrink-0",
                          isActive
                            ? "text-sidebar-primary"
                            : "text-muted-foreground"
                        )}
                      />
                      {!collapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>
                    {!collapsed && badgeCount > 0 && (
                      <Badge
                        variant={isActive ? "default" : "secondary"}
                        className="h-4.5 min-w-4.5 justify-center px-1.5 font-mono text-[10px]"
                      >
                        {badgeCount}
                      </Badge>
                    )}
                  </Link>
                );

                if (collapsed) {
                  return (
                    <Tooltip key={item.id}>
                      <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                      <TooltipContent side="right">
                        {item.label}
                        {badgeCount > 0 ? ` (${badgeCount})` : ""}
                      </TooltipContent>
                    </Tooltip>
                  );
                }

                return <React.Fragment key={item.id}>{linkContent}</React.Fragment>;
              })}
            </div>
          );
        })}

        <Separator />

        {/* Favorites */}
        {!collapsed && favorites.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 py-0.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                Favorites
              </span>
            </div>
            <div className="space-y-0.5">
              {favorites.map((fav) => (
                <div
                  key={fav.id}
                  className="group flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[12.5px] text-sidebar-foreground/85 hover:bg-muted/70"
                >
                  <Link
                    href={fav.href}
                    onClick={onNavigate}
                    className="flex min-w-0 flex-1 items-center gap-2"
                  >
                    <Star
                      className="size-3 shrink-0 fill-amber-400 text-amber-500"
                    />
                    <span className="truncate">{fav.label}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(fav)}
                    aria-label={`Remove ${fav.label} from favorites`}
                    className="hidden size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground group-hover:flex"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recently Visited */}
        {!collapsed && recentVisits.length > 0 && (
          <div className="space-y-1">
            <div className="px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              Recently visited
            </div>
            <div className="space-y-0.5">
              {recentVisits.slice(0, 4).map((visit) => (
                <Link
                  key={visit.id}
                  href={visit.href}
                  onClick={onNavigate}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-[12.5px] text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <History className="size-3 shrink-0" />
                    <span className="truncate">{visit.label}</span>
                  </span>
                  <span className="shrink-0 text-[10.5px] text-muted-foreground/75">
                    {visit.category}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Hierarchical Spaces -> Folders -> Lists */}
        <SpaceTree
          collapsed={collapsed}
          onNavigate={onNavigate}
          onQuickCreate={(tab, spaceId) => onOpenQuickCreate(tab, spaceId)}
        />
      </div>

      {/* Footer Role Pill */}
      <div
        className={cn(
          "border-t border-sidebar-border p-2.5",
          collapsed && "flex justify-center px-1"
        )}
      >
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href="/settings"
                onClick={onNavigate}
                className="flex size-8 items-center justify-center rounded-md border border-border bg-card font-mono text-[10px] font-semibold text-foreground"
              >
                {role.slice(0, 2)}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">
              Role: {ROLE_LABELS[role]}
            </TooltipContent>
          </Tooltip>
        ) : (
          <Link
            href="/settings"
            onClick={onNavigate}
            className="flex items-center justify-between rounded-lg border border-border bg-card/80 px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/70"
          >
            <span className="truncate text-muted-foreground">Active role</span>
            <Badge variant="outline" className="h-4.5 font-mono text-[10px]">
              {role}
            </Badge>
          </Link>
        )}
      </div>
    </div>
  );
}
