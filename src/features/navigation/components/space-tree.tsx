"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Archive,
  ChevronRight,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  Hash,
  Lock,
  MoreHorizontal,
  Plus,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermission } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useNavigationState } from "../hooks/use-navigation-state";

export interface SpaceTreeProps {
  collapsed?: boolean;
  onNavigate?: () => void;
  onQuickCreate?: (tab: "space" | "folder" | "list", spaceId?: string) => void;
}

export function SpaceTree({
  collapsed = false,
  onNavigate,
  onQuickCreate,
}: SpaceTreeProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeQuerySpaceId = searchParams.get("spaceId");
  const activeQueryListId = searchParams.get("listId");

  const user = useAuthStore((state) => state.user);
  const spaces = useWorkspaceStore((state) => state.spaces);
  const folders = useWorkspaceStore((state) => state.folders);
  const lists = useWorkspaceStore((state) => state.lists);
  const setActiveSpace = useWorkspaceStore((state) => state.setActiveSpace);
  const setActiveList = useWorkspaceStore((state) => state.setActiveList);
  const archiveSpace = useWorkspaceStore((state) => state.archiveSpace);
  const archiveFolder = useWorkspaceStore((state) => state.archiveFolder);
  const archiveList = useWorkspaceStore((state) => state.archiveList);

  const canManageWorkspace = usePermission("workspace:manage");
  const canCreateSpace = usePermission("space:create");
  const canUpdateSpace = usePermission("space:update");
  const canCreateFolder = usePermission("folder:create");
  const canUpdateFolder = usePermission("folder:update");
  const canCreateList = usePermission("list:create");
  const canUpdateList = usePermission("list:update");

  const visibleSpaces = React.useMemo(
    () =>
      spaces.filter(
        (space) =>
          !space.isArchived &&
          (!space.isPrivate ||
            canManageWorkspace ||
            (user ? space.memberIds.includes(user.id) : false))
      ),
    [spaces, canManageWorkspace, user]
  );

  const {
    expandedSpaceIds,
    expandedFolderIds,
    toggleSpace,
    toggleFolder,
    toggleFavorite,
    isFavorite,
  } = useNavigationState();

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1.5 px-1">
        {visibleSpaces.map((space) => {
          const isCurrent =
            pathname === "/spaces" && activeQuerySpaceId === space.id;
          return (
            <Tooltip key={space.id}>
              <TooltipTrigger asChild>
                <Link
                  href={`/spaces?spaceId=${space.id}`}
                  onClick={() => {
                    setActiveSpace(space.id);
                    onNavigate?.();
                  }}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg border text-xs font-semibold transition-colors",
                    isCurrent
                      ? "border-primary/40 bg-sidebar-accent text-sidebar-accent-foreground"
                      : "border-transparent hover:bg-muted text-muted-foreground hover:text-foreground"
                  )}
                  aria-label={space.name}
                >
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: space.color }}
                  />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{space.name}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-[11px] font-medium text-muted-foreground">
          Spaces
        </span>
        {canCreateSpace && onQuickCreate && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onQuickCreate("space")}
                aria-label="Create space"
                className="size-5 text-muted-foreground hover:text-foreground"
              >
                <Plus className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">New space</TooltipContent>
          </Tooltip>
        )}
      </div>

      {visibleSpaces.length === 0 ? (
        <p className="px-2 py-2 text-xs text-muted-foreground">
          No active spaces in this workspace.
        </p>
      ) : (
        <div className="space-y-0.5">
          {visibleSpaces.map((space) => {
            const isSpaceExpanded = expandedSpaceIds.includes(space.id);
            const spaceFolders = folders.filter(
              (f) => f.spaceId === space.id && !f.isArchived
            );
            const directLists = lists.filter(
              (l) => l.spaceId === space.id && !l.folderId && !l.isArchived
            );
            const isSpaceActive =
              pathname === "/spaces" &&
              activeQuerySpaceId === space.id &&
              !activeQueryListId;

            return (
              <div key={space.id} className="space-y-0.5">
                <div
                  className={cn(
                    "group flex items-center gap-1 rounded-lg px-1.5 py-1 text-[13px] transition-colors",
                    isSpaceActive
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-muted/70"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleSpace(space.id)}
                    aria-label={
                      isSpaceExpanded
                        ? `Collapse ${space.name}`
                        : `Expand ${space.name}`
                    }
                    className="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <ChevronRight
                      className={cn(
                        "size-3.5 transition-transform duration-150",
                        isSpaceExpanded && "rotate-90"
                      )}
                    />
                  </button>

                  <Link
                    href={`/spaces?spaceId=${space.id}`}
                    onClick={() => {
                      setActiveSpace(space.id);
                      onNavigate?.();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 py-0.5"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-[3px]"
                      style={{ backgroundColor: space.color }}
                    />
                    <span className="truncate">{space.name}</span>
                    {space.isPrivate && (
                      <Lock className="size-3 shrink-0 text-muted-foreground" />
                    )}
                  </Link>

                  <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => {
                        const added = toggleFavorite({
                          id: space.id,
                          type: "SPACE",
                          label: space.name,
                          href: `/spaces?spaceId=${space.id}`,
                          color: space.color,
                        });
                        toast.success(
                          added
                            ? `Added "${space.name}" to favorites`
                            : `Removed "${space.name}" from favorites`
                        );
                      }}
                      aria-label={`Favorite ${space.name}`}
                      className="flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                    >
                      <Star
                        className={cn(
                          "size-3",
                          isFavorite(space.id) &&
                            "fill-amber-400 text-amber-500"
                        )}
                      />
                    </button>
                    {canCreateList && onQuickCreate && (
                      <button
                        type="button"
                        onClick={() => onQuickCreate("list", space.id)}
                        aria-label={`New list in ${space.name}`}
                        className="flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                      >
                        <Plus className="size-3" />
                      </button>
                    )}
                    {(canCreateFolder || canUpdateSpace) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`More actions for ${space.name}`}
                            className="flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                          >
                            <MoreHorizontal className="size-3" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          {canCreateFolder && onQuickCreate && (
                            <DropdownMenuItem
                              onClick={() => onQuickCreate("folder", space.id)}
                              className="gap-2 text-xs cursor-pointer"
                            >
                              <FolderPlus className="size-3.5" />
                              <span>New folder</span>
                            </DropdownMenuItem>
                          )}
                          {canCreateList && onQuickCreate && (
                            <DropdownMenuItem
                              onClick={() => onQuickCreate("list", space.id)}
                              className="gap-2 text-xs cursor-pointer"
                            >
                              <Plus className="size-3.5" />
                              <span>New list</span>
                            </DropdownMenuItem>
                          )}
                          {canUpdateSpace && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={async () => {
                                  await archiveSpace(space.id);
                                  toast.success(`Archived "${space.name}"`);
                                }}
                                className="gap-2 text-xs text-muted-foreground cursor-pointer"
                              >
                                <Archive className="size-3.5" />
                                <span>Archive space</span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>

                {isSpaceExpanded && (
                  <div className="ml-3.5 space-y-0.5 border-l border-border/80 pl-2">
                    {/* Direct Space-level Lists without a parent Folder */}
                    {directLists.map((list) => {
                      const isListActive =
                        pathname === "/spaces" && activeQueryListId === list.id;
                      return (
                        <div
                          key={list.id}
                          className={cn(
                            "group/list flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[12.5px] transition-colors",
                            isListActive
                              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                          )}
                        >
                          <Link
                            href={`/spaces?spaceId=${space.id}&listId=${list.id}`}
                            onClick={() => {
                              setActiveList(list.id);
                              onNavigate?.();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2"
                          >
                            <Hash
                              className="size-3 shrink-0"
                              style={{ color: list.color ?? space.color }}
                            />
                            <span className="truncate">{list.name}</span>
                          </Link>
                          <div className="flex items-center gap-1">
                            {canUpdateList && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await archiveList(list.id);
                                  toast.success(`Archived "${list.name}"`);
                                }}
                                aria-label={`Archive ${list.name}`}
                                className="hidden size-4 items-center justify-center rounded text-muted-foreground hover:text-foreground group-hover/list:flex"
                              >
                                <Archive className="size-2.5" />
                              </button>
                            )}
                            <span className="font-mono text-[11px] tabular-nums text-muted-foreground/80">
                              {list.taskCount}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Folders and their nested Lists */}
                    {spaceFolders.map((folder) => {
                      const isFolderExpanded = expandedFolderIds.includes(
                        folder.id
                      );
                      const folderLists = lists.filter(
                        (l) => l.folderId === folder.id && !l.isArchived
                      );

                      return (
                        <div key={folder.id} className="space-y-0.5">
                          <div className="group/folder flex items-center justify-between gap-1 rounded-md px-1.5 py-1 text-[12.5px] text-sidebar-foreground/90 transition-colors hover:bg-muted/70 hover:text-foreground">
                            <button
                              type="button"
                              onClick={() => toggleFolder(folder.id)}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                            >
                              <ChevronRight
                                className={cn(
                                  "size-3 shrink-0 text-muted-foreground transition-transform duration-150",
                                  isFolderExpanded && "rotate-90"
                                )}
                              />
                              {isFolderExpanded ? (
                                <FolderOpen
                                  className="size-3.5 shrink-0"
                                  style={{ color: folder.color ?? space.color }}
                                />
                              ) : (
                                <FolderIcon
                                  className="size-3.5 shrink-0"
                                  style={{ color: folder.color ?? space.color }}
                                />
                              )}
                              <span className="min-w-0 flex-1 truncate font-medium">
                                {folder.name}
                              </span>
                            </button>
                            {canUpdateFolder && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await archiveFolder(folder.id);
                                  toast.success(`Archived "${folder.name}"`);
                                }}
                                aria-label={`Archive ${folder.name}`}
                                className="hidden size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground group-hover/folder:flex"
                              >
                                <Archive className="size-2.5" />
                              </button>
                            )}
                          </div>

                          {isFolderExpanded && (
                            <div className="ml-3 space-y-0.5 border-l border-border/70 pl-2">
                              {folderLists.length === 0 ? (
                                <p className="px-2 py-1 text-[11px] text-muted-foreground">
                                  Empty folder
                                </p>
                              ) : (
                                folderLists.map((list) => {
                                  const isListActive =
                                    pathname === "/spaces" &&
                                    activeQueryListId === list.id;
                                  return (
                                    <div
                                      key={list.id}
                                      className={cn(
                                        "group/nested flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[12.5px] transition-colors",
                                        isListActive
                                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                                          : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                                      )}
                                    >
                                      <Link
                                        href={`/spaces?spaceId=${space.id}&listId=${list.id}`}
                                        onClick={() => {
                                          setActiveList(list.id);
                                          onNavigate?.();
                                        }}
                                        className="flex min-w-0 flex-1 items-center gap-2"
                                      >
                                        <span
                                          className="size-1.5 shrink-0 rounded-full"
                                          style={{
                                            backgroundColor:
                                              list.color ?? space.color,
                                          }}
                                        />
                                        <span className="truncate">
                                          {list.name}
                                        </span>
                                      </Link>
                                      <div className="flex items-center gap-1">
                                        {canUpdateList && (
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              await archiveList(list.id);
                                              toast.success(
                                                `Archived "${list.name}"`
                                              );
                                            }}
                                            aria-label={`Archive ${list.name}`}
                                            className="hidden size-4 items-center justify-center rounded text-muted-foreground hover:text-foreground group-hover/nested:flex"
                                          >
                                            <Archive className="size-2.5" />
                                          </button>
                                        )}
                                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground/80">
                                          {list.taskCount}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {directLists.length === 0 && spaceFolders.length === 0 && (
                      <p className="px-2 py-1 text-[11px] text-muted-foreground">
                        No lists yet
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
