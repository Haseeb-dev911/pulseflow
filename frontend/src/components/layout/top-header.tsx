"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Square,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getAppRouteMeta } from "@/features/navigation/hooks/use-navigation-state";
import { PermissionGuard } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { NotificationsPopover } from "./notifications-popover";
import { UserProfileMenu } from "./user-profile-menu";

function formatElapsedClock(startedAtIso: string, nowMs: number): string {
  const startMs = new Date(startedAtIso).getTime();
  const totalSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

interface BreadcrumbSegment {
  label: string;
  href?: string;
}

export interface TopHeaderProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onOpenQuickCreate: () => void;
}

export function TopHeader({
  sidebarCollapsed,
  onToggleSidebar,
  onOpenMobileMenu,
  onOpenSearch,
  onOpenQuickCreate,
}: TopHeaderProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const spaces = useWorkspaceStore((state) => state.spaces);
  const lists = useWorkspaceStore((state) => state.lists);
  const tasks = useWorkspaceStore((state) => state.tasks);
  const activeTimer = useWorkspaceStore((state) => state.activeTimer);
  const stopTimer = useWorkspaceStore((state) => state.stopTimer);

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [stoppingTimer, setStoppingTimer] = React.useState(false);

  React.useEffect(() => {
    if (!activeTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  const activeTimerTask = activeTimer
    ? tasks.find((t) => t.id === activeTimer.taskId)
    : undefined;

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId),
    [workspaces, activeWorkspaceId]
  );

  const breadcrumbs = React.useMemo<BreadcrumbSegment[]>(() => {
    const segments: BreadcrumbSegment[] = [];
    if (activeWorkspace) {
      segments.push({ label: activeWorkspace.name, href: "/home" });
    }

    const routeMeta = getAppRouteMeta(pathname);
    if (routeMeta) {
      segments.push({ label: routeMeta.label, href: routeMeta.href });
    } else {
      const slug = pathname.split("/").filter(Boolean)[0] ?? "Workspace";
      segments.push({
        label: slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, " "),
      });
    }

    if (pathname === "/spaces") {
      const spaceId = searchParams.get("spaceId");
      const listId = searchParams.get("listId");
      const activeSpace = spaces.find((s) => s.id === spaceId);
      const activeList = lists.find((l) => l.id === listId);

      if (activeSpace) {
        segments.push({
          label: activeSpace.name,
          href: `/spaces?spaceId=${activeSpace.id}`,
        });
      }
      if (activeList) {
        segments.push({
          label: activeList.name,
          href: `/spaces?spaceId=${activeList.spaceId}&listId=${activeList.id}`,
        });
      }
    }

    return segments;
  }, [activeWorkspace, pathname, searchParams, spaces, lists]);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-3 backdrop-blur-sm sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          className="lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="size-4" />
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onToggleSidebar}
              className="hidden text-muted-foreground hover:text-foreground lg:inline-flex"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          </TooltipContent>
        </Tooltip>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1 text-[13px]"
        >
          {breadcrumbs.map((segment, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <React.Fragment key={`${segment.label}-${index}`}>
                {index > 0 && (
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" />
                )}
                {isLast || !segment.href ? (
                  <span
                    className={
                      isLast
                        ? "truncate font-medium text-foreground"
                        : "hidden truncate text-muted-foreground sm:inline"
                    }
                  >
                    {segment.label}
                  </span>
                ) : (
                  <Link
                    href={segment.href}
                    className="hidden truncate text-muted-foreground transition-colors hover:text-foreground sm:inline"
                  >
                    {segment.label}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {activeTimer && (
          <div className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 py-1 pl-2.5 pr-1 text-xs">
            <Timer className="size-3.5 animate-pulse text-primary" />
            {activeTimerTask && (
              <span className="hidden max-w-28 truncate font-medium text-foreground md:inline">
                {activeTimerTask.title}
              </span>
            )}
            <span className="font-mono font-semibold tabular-nums text-primary">
              {formatElapsedClock(activeTimer.startedAt, nowMs)}
            </span>
            <Button
              type="button"
              size="icon-xs"
              variant="destructive"
              className="size-6 rounded-full"
              disabled={stoppingTimer}
              title="Stop active timer"
              aria-label="Stop active timer"
              onClick={async () => {
                setStoppingTimer(true);
                try {
                  const stopped = await stopTimer(activeTimer.id);
                  toast.success(
                    `Timer stopped (${stopped.durationMinutes}m logged)`
                  );
                } catch (err) {
                  toast.error(
                    err instanceof Error
                      ? err.message
                      : "Could not stop timer."
                  );
                } finally {
                  setStoppingTimer(false);
                }
              }}
            >
              <Square className="size-2.5" />
            </Button>
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenSearch}
          className="h-8 gap-2 border-border bg-card/80 px-2.5 text-xs text-muted-foreground shadow-2xs hover:bg-muted/60 hover:text-foreground sm:w-56 sm:justify-between"
          aria-label="Open global search"
        >
          <span className="inline-flex items-center gap-1.5">
            <Search className="size-3.5" />
            <span className="hidden sm:inline">Search workspace...</span>
          </span>
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
            Ctrl K
          </kbd>
        </Button>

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
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                onClick={onOpenQuickCreate}
                aria-label="Quick create"
                className="size-8"
              >
                <Plus className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Quick create</TooltipContent>
          </Tooltip>
        </PermissionGuard>

        <NotificationsPopover />
        <ThemeToggle variant="menu" />
        <UserProfileMenu />
      </div>
    </header>
  );
}
