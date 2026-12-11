"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/common/error-state";
import { ShellLoadingSkeleton } from "@/components/common/loading-skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getAppRouteMeta,
  useNavigationState,
} from "@/features/navigation/hooks/use-navigation-state";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import { AppSidebar } from "./app-sidebar";
import { GlobalSearchDialog } from "./global-search-dialog";
import { QuickCreateDialog, type QuickCreateTab } from "./quick-create-dialog";
import { TopHeader } from "./top-header";
import { SocketSyncProvider } from "@/components/providers/socket-sync-provider";

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isInitialized = useWorkspaceStore((state) => state.isInitialized);
  const isLoading = useWorkspaceStore((state) => state.isLoading);
  const error = useWorkspaceStore((state) => state.error);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const initializeWorkspaces = useWorkspaceStore(
    (state) => state.initializeWorkspaces
  );
  const spaces = useWorkspaceStore((state) => state.spaces);
  const lists = useWorkspaceStore((state) => state.lists);

  const { sidebarCollapsed, toggleSidebar, recordVisit } = useNavigationState();

  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [quickCreateState, setQuickCreateState] = React.useState<{
    open: boolean;
    tab: QuickCreateTab;
    spaceId?: string;
    listId?: string;
  }>({
    open: false,
    tab: "task",
  });

  React.useEffect(() => {
    if (!isInitialized && !isLoading) {
      void initializeWorkspaces();
    }
  }, [isInitialized, isLoading, initializeWorkspaces]);

  // Global Ctrl+K / Cmd+K search shortcut
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Track recent visits
  React.useEffect(() => {
    const queryListId = searchParams.get("listId");
    const querySpaceId = searchParams.get("spaceId");

    if (pathname === "/spaces" && queryListId) {
      const targetList = lists.find((l) => l.id === queryListId);
      if (targetList) {
        recordVisit({
          id: `${pathname}?spaceId=${targetList.spaceId}&listId=${targetList.id}`,
          label: targetList.name,
          href: `/spaces?spaceId=${targetList.spaceId}&listId=${targetList.id}`,
          category: "List",
        });
        return;
      }
    }

    if (pathname === "/spaces" && querySpaceId) {
      const targetSpace = spaces.find((s) => s.id === querySpaceId);
      if (targetSpace) {
        recordVisit({
          id: `${pathname}?spaceId=${targetSpace.id}`,
          label: targetSpace.name,
          href: `/spaces?spaceId=${targetSpace.id}`,
          category: "Space",
        });
        return;
      }
    }

    const meta = getAppRouteMeta(pathname);
    if (meta) {
      recordVisit({
        id: meta.href,
        label: meta.label,
        href: meta.href,
        category: "Module",
      });
    }
  }, [pathname, searchParams, spaces, lists, recordVisit]);

  const openQuickCreate = React.useCallback(
    (tab: QuickCreateTab = "task", spaceId?: string, listId?: string) => {
      setQuickCreateState({
        open: true,
        tab,
        spaceId,
        listId,
      });
    },
    []
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden h-full shrink-0 border-r border-sidebar-border transition-[width] duration-200 ease-in-out lg:block",
          sidebarCollapsed ? "w-[68px]" : "w-[264px]"
        )}
      >
        <AppSidebar
          collapsed={sidebarCollapsed}
          onOpenQuickCreate={(tab, spaceId) => openQuickCreate(tab, spaceId)}
        />
      </aside>

      {/* Mobile Navigation Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[280px] p-0 sm:max-w-[280px]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Workspace navigation</SheetTitle>
            <SheetDescription>
              Switch workspaces, browse spaces, and navigate PulseFlow modules.
            </SheetDescription>
          </SheetHeader>
          <AppSidebar
            collapsed={false}
            onNavigate={() => setMobileOpen(false)}
            onOpenQuickCreate={(tab, spaceId) => {
              setMobileOpen(false);
              openQuickCreate(tab, spaceId);
            }}
          />
        </SheetContent>
      </Sheet>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopHeader
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={toggleSidebar}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenQuickCreate={() => openQuickCreate("task")}
        />

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto w-full max-w-[1360px]">
            {error && (!isInitialized || !activeWorkspaceId) ? (
              <ErrorState
                title="Could not load workspace"
                description={error}
                onRetry={() => void initializeWorkspaces()}
              />
            ) : (
              children
            )}
          </div>
        </main>
      </div>

      {/* Real-time Socket.IO Sync */}
      <SocketSyncProvider />

      {/* Global Search (Ctrl+K / Cmd+K) */}
      <GlobalSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />

      {/* Quick Create Dialog */}
      <QuickCreateDialog
        open={quickCreateState.open}
        onOpenChange={(open) =>
          setQuickCreateState((prev) => ({ ...prev, open }))
        }
        defaultTab={quickCreateState.tab}
        defaultSpaceId={quickCreateState.spaceId}
        defaultListId={quickCreateState.listId}
      />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <React.Suspense fallback={<ShellLoadingSkeleton />}>
      <AppShellInner>{children}</AppShellInner>
    </React.Suspense>
  );
}
