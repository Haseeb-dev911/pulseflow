"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Building2,
  Folder as FolderIcon,
  FolderPlus,
  Globe,
  Hash,
  Layers,
  LayoutTemplate,
  Lock,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermission } from "@/features/permissions";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import { TaskViewsWorkspace } from "@/features/tasks/components/task-views-workspace";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import {
  DeleteHierarchyDialog,
  FolderFormDialog,
  ListFormDialog,
  SpaceFormDialog,
  WorkspaceFormDialog,
} from "./hierarchy-dialogs";
import { SpaceCustomizationPanel } from "./space-customization-panel";
import { SpaceMembersPanel } from "./space-members-panel";
import * as templateService from "@/features/templates/services/template-service";
import { ApplyProjectTemplateDialog } from "@/features/templates/components/apply-project-template-dialog";
import { SaveSpaceTemplateDialog } from "@/features/templates/components/save-space-template-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Folder, List, ProjectTemplate, Space } from "@/types";

type DeleteTarget =
  | { type: "workspace"; id: string; name: string }
  | { type: "space"; id: string; name: string }
  | { type: "folder"; id: string; name: string }
  | { type: "list"; id: string; name: string }
  | null;

export function HierarchyWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const querySpaceId = searchParams.get("spaceId");
  const queryListId = searchParams.get("listId");

  const user = useAuthStore((state) => state.user);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const spaces = useWorkspaceStore((state) => state.spaces);
  const folders = useWorkspaceStore((state) => state.folders);
  const lists = useWorkspaceStore((state) => state.lists);
  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const customFields = useWorkspaceStore((state) => state.customFields);
  const members = useWorkspaceStore((state) => state.members);
  const activeTimer = useWorkspaceStore((state) => state.activeTimer);
  const startTimer = useWorkspaceStore((state) => state.startTimer);
  const stopTimer = useWorkspaceStore((state) => state.stopTimer);

  const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace);
  const archiveSpace = useWorkspaceStore((state) => state.archiveSpace);
  const restoreSpace = useWorkspaceStore((state) => state.restoreSpace);
  const deleteSpace = useWorkspaceStore((state) => state.deleteSpace);
  const archiveFolder = useWorkspaceStore((state) => state.archiveFolder);
  const restoreFolder = useWorkspaceStore((state) => state.restoreFolder);
  const deleteFolder = useWorkspaceStore((state) => state.deleteFolder);
  const updateList = useWorkspaceStore((state) => state.updateList);
  const archiveList = useWorkspaceStore((state) => state.archiveList);
  const restoreList = useWorkspaceStore((state) => state.restoreList);
  const deleteList = useWorkspaceStore((state) => state.deleteList);

  const canManageWorkspace = usePermission("workspace:manage");
  const canDeleteWorkspace = usePermission("workspace:delete");
  const canCreateSpace = usePermission("space:create");
  const canUpdateSpace = usePermission("space:update");
  const canDeleteSpace = usePermission("space:delete");
  const canCreateFolder = usePermission("folder:create");
  const canUpdateFolder = usePermission("folder:update");
  const canDeleteFolder = usePermission("folder:delete");
  const canCreateList = usePermission("list:create");
  const canUpdateList = usePermission("list:update");
  const canDeleteList = usePermission("list:delete");
  const canCreateTask = usePermission("task:create");
  const canTrackTime = usePermission("time:track");

  const [hierarchySearch, setHierarchySearch] = React.useState("");
  const [activeTab, setActiveTab] = React.useState("structure");

  // Modal states
  const [wsEditOpen, setWsEditOpen] = React.useState(false);
  const [spaceDialog, setSpaceDialog] = React.useState<{
    open: boolean;
    space?: Space | null;
  }>({ open: false, space: null });
  const [folderDialog, setFolderDialog] = React.useState<{
    open: boolean;
    folder?: Folder | null;
    defaultSpaceId?: string;
  }>({ open: false, folder: null });
  const [listDialog, setListDialog] = React.useState<{
    open: boolean;
    list?: List | null;
    defaultSpaceId?: string;
    defaultFolderId?: string;
  }>({ open: false, list: null });
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteTarget>(null);
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    null
  );
  const [saveSpaceTemplateTarget, setSaveSpaceTemplateTarget] =
    React.useState<Space | null>(null);
  const [projectPickerOpen, setProjectPickerOpen] = React.useState(false);
  const [projectTemplates, setProjectTemplates] = React.useState<
    ProjectTemplate[]
  >([]);
  const [applyProjectTarget, setApplyProjectTarget] =
    React.useState<ProjectTemplate | null>(null);

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  );

  // Respect Public / Private Space visibility rules
  const accessibleActiveSpaces = React.useMemo(() => {
    const q = hierarchySearch.trim().toLowerCase();
    return spaces.filter((sp) => {
      if (sp.isArchived) return false;
      const visible =
        !sp.isPrivate ||
        canManageWorkspace ||
        (user ? sp.memberIds.includes(user.id) : false);
      if (!visible) return false;
      if (!q) return true;
      const spaceMatch = sp.name.toLowerCase().includes(q);
      const folderMatch = folders.some(
        (f) =>
          f.spaceId === sp.id &&
          !f.isArchived &&
          f.name.toLowerCase().includes(q)
      );
      const listMatch = lists.some(
        (l) =>
          l.spaceId === sp.id &&
          !l.isArchived &&
          l.name.toLowerCase().includes(q)
      );
      return spaceMatch || folderMatch || listMatch;
    });
  }, [spaces, folders, lists, hierarchySearch, canManageWorkspace, user]);

  const selectedList = React.useMemo(
    () =>
      queryListId
        ? lists.find((l) => l.id === queryListId && !l.isArchived)
        : undefined,
    [lists, queryListId]
  );

  const selectedSpace = React.useMemo(() => {
    if (selectedList) {
      return spaces.find((s) => s.id === selectedList.spaceId && !s.isArchived);
    }
    if (querySpaceId) {
      return accessibleActiveSpaces.find((s) => s.id === querySpaceId);
    }
    return accessibleActiveSpaces[0];
  }, [selectedList, querySpaceId, spaces, accessibleActiveSpaces]);

  const spaceFolders = React.useMemo(
    () =>
      selectedSpace
        ? folders.filter(
            (f) => f.spaceId === selectedSpace.id && !f.isArchived
          )
        : [],
    [folders, selectedSpace]
  );

  const directLists = React.useMemo(
    () =>
      selectedSpace
        ? lists.filter(
            (l) =>
              l.spaceId === selectedSpace.id && !l.folderId && !l.isArchived
          )
        : [],
    [lists, selectedSpace]
  );

  const archivedSpaces = React.useMemo(
    () => spaces.filter((s) => s.isArchived),
    [spaces]
  );
  const archivedFolders = React.useMemo(
    () => folders.filter((f) => f.isArchived),
    [folders]
  );
  const archivedLists = React.useMemo(
    () => lists.filter((l) => l.isArchived),
    [lists]
  );
  const totalArchived =
    archivedSpaces.length + archivedFolders.length + archivedLists.length;

  const visibleTasks = React.useMemo(() => {
    if (selectedList) {
      return tasks.filter((t) => t.listId === selectedList.id && !t.isArchived);
    }
    if (selectedSpace) {
      return tasks.filter(
        (t) => t.spaceId === selectedSpace.id && !t.isArchived
      );
    }
    return [];
  }, [tasks, selectedList, selectedSpace]);

  const handleConfirmDelete = async (deleteFolderLists: boolean) => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "workspace") {
      await deleteWorkspace(deleteTarget.id);
      toast.success(`Deleted workspace "${deleteTarget.name}"`);
    } else if (deleteTarget.type === "space") {
      await deleteSpace(deleteTarget.id);
      toast.success(`Deleted space "${deleteTarget.name}"`);
      router.push("/spaces");
    } else if (deleteTarget.type === "folder") {
      await deleteFolder(deleteTarget.id, { deleteLists: deleteFolderLists });
      toast.success(
        deleteFolderLists
          ? `Deleted folder "${deleteTarget.name}" and its lists`
          : `Deleted folder "${deleteTarget.name}" (lists moved to space root)`
      );
    } else if (deleteTarget.type === "list") {
      await deleteList(deleteTarget.id);
      toast.success(`Deleted list "${deleteTarget.name}"`);
      if (selectedList?.id === deleteTarget.id && selectedSpace) {
        router.push(`/spaces?spaceId=${selectedSpace.id}`);
      }
    }
  };

  const renderListActionsMenu = (list: List) => {
    if (!canUpdateList && !canDeleteList) return null;
    const siblingFolders = folders.filter(
      (f) => f.spaceId === list.spaceId && !f.isArchived
    );
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Actions for ${list.name}`}
          >
            <MoreHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {canUpdateList && (
            <>
              <DropdownMenuItem
                onClick={() => setListDialog({ open: true, list })}
                className="gap-2 text-xs cursor-pointer"
              >
                <Pencil className="size-3.5" />
                <span>Edit list</span>
              </DropdownMenuItem>

              {list.folderId && (
                <DropdownMenuItem
                  onClick={async () => {
                    await updateList(list.id, { folderId: null });
                    toast.success(`Moved "${list.name}" to space root`);
                  }}
                  className="gap-2 text-xs cursor-pointer"
                >
                  <Hash className="size-3.5" />
                  <span>Move to space root</span>
                </DropdownMenuItem>
              )}

              {siblingFolders.length > 0 && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2 text-xs">
                    <FolderIcon className="size-3.5" />
                    <span>Move to folder</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-44">
                    {siblingFolders.map((fl) => (
                      <DropdownMenuItem
                        key={fl.id}
                        disabled={list.folderId === fl.id}
                        onClick={async () => {
                          await updateList(list.id, { folderId: fl.id });
                          toast.success(`Moved "${list.name}" to "${fl.name}"`);
                        }}
                        className="text-xs cursor-pointer"
                      >
                        {fl.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}

              <DropdownMenuItem
                onClick={async () => {
                  await archiveList(list.id);
                  toast.success(`Archived "${list.name}"`);
                }}
                className="gap-2 text-xs cursor-pointer"
              >
                <Archive className="size-3.5" />
                <span>Archive list</span>
              </DropdownMenuItem>
            </>
          )}

          {canDeleteList && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  setDeleteTarget({
                    type: "list",
                    id: list.id,
                    name: list.name,
                  })
                }
                className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                <span>Delete list</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={selectedList?.name ?? selectedSpace?.name ?? "Spaces"}
        description={
          selectedList?.description ||
          selectedSpace?.description ||
          "Organize workspaces, public or private spaces, folders, and space-level or folder-nested lists."
        }
        icon={Layers}
        iconColor={selectedList?.color ?? selectedSpace?.color}
        badge={
          selectedSpace
            ? selectedSpace.isPrivate
              ? "Private space"
              : "Shared space"
            : "Workspace hierarchy"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PermissionGuard permission="list:create" mode="hide">
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedSpace}
                onClick={() =>
                  setListDialog({
                    open: true,
                    list: null,
                    defaultSpaceId: selectedSpace?.id,
                  })
                }
              >
                <Plus className="size-3.5" />
                <span>New list</span>
              </Button>
            </PermissionGuard>

            <PermissionGuard permission="folder:create" mode="hide">
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedSpace}
                onClick={() =>
                  setFolderDialog({
                    open: true,
                    folder: null,
                    defaultSpaceId: selectedSpace?.id,
                  })
                }
              >
                <FolderPlus className="size-3.5" />
                <span>New folder</span>
              </Button>
            </PermissionGuard>

            <PermissionGuard permission="space:create" mode="hide">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setProjectPickerOpen(true);
                  if (activeWorkspaceId) {
                    templateService
                      .listProjectTemplates(activeWorkspaceId, {
                        isArchived: false,
                        limit: 50,
                      })
                      .then((res) => setProjectTemplates(res.items))
                      .catch(() => setProjectTemplates([]));
                  }
                }}
              >
                <LayoutTemplate className="size-3.5" />
                <span>From template</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setSpaceDialog({ open: true, space: null })}
              >
                <Plus className="size-3.5" />
                <span>New space</span>
              </Button>
            </PermissionGuard>
          </div>
        }
      />

      {/* Active Workspace Context Bar */}
      {activeWorkspace && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
              style={{ backgroundColor: activeWorkspace.logoColor }}
            >
              {activeWorkspace.logoInitials}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-foreground">
                  {activeWorkspace.name}
                </span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {activeWorkspace.plan}
                </Badge>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {activeWorkspace.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManageWorkspace && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setWsEditOpen(true)}
              >
                <Building2 className="size-3.5" />
                <span>Edit workspace</span>
              </Button>
            )}
            {canDeleteWorkspace && workspaces.length > 1 && (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() =>
                  setDeleteTarget({
                    type: "workspace",
                    id: activeWorkspace.id,
                    name: activeWorkspace.name,
                  })
                }
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
                <span>Delete</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Main Split Hierarchy Explorer */}
      <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* Left Explorer Tree */}
        <div className="space-y-3 rounded-xl border border-border bg-card p-3 self-start">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
            <Input
              value={hierarchySearch}
              onChange={(e) => setHierarchySearch(e.target.value)}
              placeholder="Filter spaces, folders, lists..."
              className="h-7.5 pl-8 text-xs"
            />
          </div>

          {accessibleActiveSpaces.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-muted-foreground">
              No matching active spaces.
            </p>
          ) : (
            <div className="space-y-1.5">
              {accessibleActiveSpaces.map((space) => {
                const isSelectedSpace = selectedSpace?.id === space.id;
                const spFolders = folders.filter(
                  (f) => f.spaceId === space.id && !f.isArchived
                );
                const spDirectLists = lists.filter(
                  (l) => l.spaceId === space.id && !l.folderId && !l.isArchived
                );

                return (
                  <div key={space.id} className="space-y-1">
                    <div
                      className={cn(
                        "group flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-[13px] transition-colors",
                        isSelectedSpace && !selectedList
                          ? "bg-accent font-medium text-accent-foreground"
                          : "hover:bg-muted/70 text-foreground"
                      )}
                    >
                      <Link
                        href={`/spaces?spaceId=${space.id}`}
                        className="flex min-w-0 flex-1 items-center gap-2"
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

                      {(canUpdateSpace || canDeleteSpace || canCreateSpace) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Manage ${space.name}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-0.5 text-muted-foreground hover:text-foreground"
                            >
                              <MoreHorizontal className="size-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            {canCreateSpace && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setSaveSpaceTemplateTarget(space)
                                }
                                className="gap-2 text-xs cursor-pointer"
                              >
                                <LayoutTemplate className="size-3.5" />
                                <span>Save as template</span>
                              </DropdownMenuItem>
                            )}
                            {canUpdateSpace && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setSpaceDialog({ open: true, space })
                                }
                                className="gap-2 text-xs cursor-pointer"
                              >
                                <Pencil className="size-3.5" />
                                <span>Edit space</span>
                              </DropdownMenuItem>
                            )}
                            {canCreateFolder && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setFolderDialog({
                                    open: true,
                                    folder: null,
                                    defaultSpaceId: space.id,
                                  })
                                }
                                className="gap-2 text-xs cursor-pointer"
                              >
                                <FolderPlus className="size-3.5" />
                                <span>New folder</span>
                              </DropdownMenuItem>
                            )}
                            {canCreateList && (
                              <DropdownMenuItem
                                onClick={() =>
                                  setListDialog({
                                    open: true,
                                    list: null,
                                    defaultSpaceId: space.id,
                                  })
                                }
                                className="gap-2 text-xs cursor-pointer"
                              >
                                <Plus className="size-3.5" />
                                <span>New direct list</span>
                              </DropdownMenuItem>
                            )}
                            {canUpdateSpace && (
                              <DropdownMenuItem
                                onClick={async () => {
                                  await archiveSpace(space.id);
                                  toast.success(`Archived "${space.name}"`);
                                }}
                                className="gap-2 text-xs cursor-pointer"
                              >
                                <Archive className="size-3.5" />
                                <span>Archive space</span>
                              </DropdownMenuItem>
                            )}
                            {canDeleteSpace && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: "space",
                                      id: space.id,
                                      name: space.name,
                                    })
                                  }
                                  className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
                                >
                                  <Trash2 className="size-3.5" />
                                  <span>Delete space</span>
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>

                    {isSelectedSpace && (
                      <div className="ml-3 space-y-1 border-l border-border pl-2.5">
                        {spDirectLists.map((list) => (
                          <Link
                            key={list.id}
                            href={`/spaces?spaceId=${space.id}&listId=${list.id}`}
                            className={cn(
                              "flex items-center justify-between rounded-md px-2 py-1 text-xs transition-colors",
                              selectedList?.id === list.id
                                ? "bg-accent font-medium text-accent-foreground"
                                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <Hash className="size-3 shrink-0" />
                              <span className="truncate">{list.name}</span>
                            </span>
                            <span className="font-mono text-[10.5px]">
                              {list.taskCount}
                            </span>
                          </Link>
                        ))}

                        {spFolders.map((folder) => {
                          const flLists = lists.filter(
                            (l) => l.folderId === folder.id && !l.isArchived
                          );
                          return (
                            <div key={folder.id} className="space-y-0.5 pt-1">
                              <div className="flex items-center justify-between gap-1 px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground">
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <FolderIcon className="size-3 shrink-0" />
                                  <span className="truncate">
                                    {folder.name}
                                  </span>
                                </span>
                                {(canUpdateFolder || canDeleteFolder) && (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        aria-label={`Manage folder ${folder.name}`}
                                        className="rounded p-0.5 hover:text-foreground"
                                      >
                                        <MoreHorizontal className="size-3" />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                      align="end"
                                      className="w-40"
                                    >
                                      {canCreateList && (
                                        <DropdownMenuItem
                                          onClick={() =>
                                            setListDialog({
                                              open: true,
                                              list: null,
                                              defaultSpaceId: space.id,
                                              defaultFolderId: folder.id,
                                            })
                                          }
                                          className="gap-2 text-xs cursor-pointer"
                                        >
                                          <Plus className="size-3" />
                                          <span>New list</span>
                                        </DropdownMenuItem>
                                      )}
                                      {canUpdateFolder && (
                                        <>
                                          <DropdownMenuItem
                                            onClick={() =>
                                              setFolderDialog({
                                                open: true,
                                                folder,
                                              })
                                            }
                                            className="gap-2 text-xs cursor-pointer"
                                          >
                                            <Pencil className="size-3" />
                                            <span>Edit folder</span>
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            onClick={async () => {
                                              await archiveFolder(folder.id);
                                              toast.success(
                                                `Archived "${folder.name}"`
                                              );
                                            }}
                                            className="gap-2 text-xs cursor-pointer"
                                          >
                                            <Archive className="size-3" />
                                            <span>Archive folder</span>
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                      {canDeleteFolder && (
                                        <>
                                          <DropdownMenuSeparator />
                                          <DropdownMenuItem
                                            onClick={() =>
                                              setDeleteTarget({
                                                type: "folder",
                                                id: folder.id,
                                                name: folder.name,
                                              })
                                            }
                                            className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
                                          >
                                            <Trash2 className="size-3" />
                                            <span>Delete folder</span>
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                )}
                              </div>
                              <div className="ml-2 space-y-0.5 border-l border-border/70 pl-2">
                                {flLists.map((list) => (
                                  <Link
                                    key={list.id}
                                    href={`/spaces?spaceId=${space.id}&listId=${list.id}`}
                                    className={cn(
                                      "flex items-center justify-between rounded-md px-2 py-1 text-xs transition-colors",
                                      selectedList?.id === list.id
                                        ? "bg-accent font-medium text-accent-foreground"
                                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                                    )}
                                  >
                                    <span className="truncate">{list.name}</span>
                                    <span className="font-mono text-[10.5px]">
                                      {list.taskCount}
                                    </span>
                                  </Link>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Hierarchy Details & Tabs */}
        <div className="min-w-0 space-y-4">
          {!selectedSpace ? (
            <div className="space-y-4">
              <EmptyState
                icon={Layers}
                title="No active space selected"
                description={
                  totalArchived > 0
                    ? "All spaces are archived or hidden. Create a new space or restore one below."
                    : "Create a new space to organize folders, lists, and tasks."
                }
                actionLabel={canCreateSpace ? "Create space" : undefined}
                onAction={
                  canCreateSpace
                    ? () => setSpaceDialog({ open: true, space: null })
                    : undefined
                }
              />
              {archivedSpaces.length > 0 && (
                <div className="rounded-xl border border-border bg-card">
                  <div className="border-b border-border px-4 py-2.5 text-xs font-semibold text-foreground">
                    Archived spaces ({archivedSpaces.length})
                  </div>
                  <div className="divide-y divide-border">
                    {archivedSpaces.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="size-2.5 rounded-[3px]"
                            style={{ backgroundColor: sp.color }}
                          />
                          <span className="text-xs font-semibold text-foreground">
                            {sp.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {canUpdateSpace && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={async () => {
                                await restoreSpace(sp.id);
                                toast.success(`Restored "${sp.name}"`);
                              }}
                            >
                              <ArchiveRestore className="size-3.5" />
                              <span>Restore</span>
                            </Button>
                          )}
                          {canDeleteSpace && (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              onClick={() =>
                                setDeleteTarget({
                                  type: "space",
                                  id: sp.id,
                                  name: sp.name,
                                })
                              }
                              className="text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                              <span>Delete</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Space Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Badge variant="outline" className="gap-1.5">
                    {selectedSpace.isPrivate ? (
                      <>
                        <Lock className="size-3 text-amber-500" />
                        <span>Private</span>
                      </>
                    ) : (
                      <>
                        <Globe className="size-3 text-primary" />
                        <span>Public</span>
                      </>
                    )}
                  </Badge>

                  <div className="flex items-center -space-x-1.5">
                    {selectedSpace.memberIds.slice(0, 5).map((uid) => {
                      const member = members.find(
                        (m) => m.userId === uid
                      )?.user;
                      if (!member) return null;
                      return (
                        <Avatar
                          key={uid}
                          className="size-6 border-2 border-card"
                        >
                          <AvatarFallback
                            className="text-[9px] font-semibold text-white"
                            style={{ backgroundColor: member.avatarColor }}
                          >
                            {member.initials}
                          </AvatarFallback>
                        </Avatar>
                      );
                    })}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {selectedSpace.memberIds.length} members ·{" "}
                    {spaceFolders.length} folders ·{" "}
                    {directLists.length +
                      lists.filter(
                        (l) =>
                          l.spaceId === selectedSpace.id &&
                          Boolean(l.folderId) &&
                          !l.isArchived
                      ).length}{" "}
                    lists
                  </span>
                </div>

                {canUpdateSpace && (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        setSpaceDialog({ open: true, space: selectedSpace })
                      }
                    >
                      <Pencil className="size-3" />
                      <span>Edit space</span>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={async () => {
                        await archiveSpace(selectedSpace.id);
                        toast.success(`Archived "${selectedSpace.name}"`);
                      }}
                      className="text-muted-foreground"
                    >
                      <Archive className="size-3" />
                      <span>Archive</span>
                    </Button>
                  </div>
                )}
              </div>

              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList>
                  <TabsTrigger value="structure" className="text-xs">
                    Structure &amp; lists
                  </TabsTrigger>
                  <TabsTrigger value="members" className="text-xs">
                    Members &amp; privacy
                  </TabsTrigger>
                  <TabsTrigger value="customization" className="text-xs">
                    Statuses &amp; fields
                  </TabsTrigger>
                  <TabsTrigger value="archive" className="gap-1.5 text-xs">
                    <span>Archive</span>
                    {totalArchived > 0 && (
                      <Badge variant="secondary" className="h-4 px-1 font-mono text-[10px]">
                        {totalArchived}
                      </Badge>
                    )}
                  </TabsTrigger>
                </TabsList>

                {/* Tab 1: Structure & Lists */}
                <TabsContent value="structure" className="mt-4 space-y-5">
                  {/* Direct Space-Level Lists */}
                  <section className="rounded-xl border border-border bg-card">
                    <div className="flex items-center justify-between border-b border-border px-4 py-3">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Direct lists in {selectedSpace.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Lists living directly inside this space without requiring a folder.
                        </p>
                      </div>
                      {canCreateList && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            setListDialog({
                              open: true,
                              list: null,
                              defaultSpaceId: selectedSpace.id,
                            })
                          }
                        >
                          <Plus className="size-3.5" />
                          <span>Add direct list</span>
                        </Button>
                      )}
                    </div>

                    {directLists.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-muted-foreground">
                        No direct space-level lists yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-border">
                        {directLists.map((list) => (
                          <div
                            key={list.id}
                            className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/40"
                          >
                            <Link
                              href={`/spaces?spaceId=${selectedSpace.id}&listId=${list.id}`}
                              className="flex min-w-0 flex-1 items-center gap-2.5"
                            >
                              <Hash
                                className="size-3.5 shrink-0"
                                style={{
                                  color: list.color ?? selectedSpace.color,
                                }}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {list.name}
                                </p>
                                {list.description && (
                                  <p className="truncate text-[11px] text-muted-foreground">
                                    {list.description}
                                  </p>
                                )}
                              </div>
                            </Link>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px]"
                              >
                                {list.defaultView}
                              </Badge>
                              <span className="font-mono text-xs text-muted-foreground">
                                {list.taskCount} tasks
                              </span>
                              {renderListActionsMenu(list)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Folders & Nested Lists */}
                  <section className="rounded-xl border border-border bg-card">
                    <div className="flex items-center justify-between border-b border-border px-4 py-3">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          Folders ({spaceFolders.length})
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Optional containers grouping related lists inside {selectedSpace.name}.
                        </p>
                      </div>
                      {canCreateFolder && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            setFolderDialog({
                              open: true,
                              folder: null,
                              defaultSpaceId: selectedSpace.id,
                            })
                          }
                        >
                          <FolderPlus className="size-3.5" />
                          <span>New folder</span>
                        </Button>
                      )}
                    </div>

                    {spaceFolders.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-muted-foreground">
                        No folders in this space yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-border">
                        {spaceFolders.map((folder) => {
                          const nestedLists = lists.filter(
                            (l) => l.folderId === folder.id && !l.isArchived
                          );
                          return (
                            <div key={folder.id} className="p-4 space-y-2.5">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <FolderIcon
                                    className="size-4 shrink-0"
                                    style={{
                                      color:
                                        folder.color ?? selectedSpace.color,
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-foreground">
                                      {folder.name}
                                    </p>
                                    {folder.description && (
                                      <p className="truncate text-[11px] text-muted-foreground">
                                        {folder.description}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {canCreateList && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="ghost"
                                      onClick={() =>
                                        setListDialog({
                                          open: true,
                                          list: null,
                                          defaultSpaceId: selectedSpace.id,
                                          defaultFolderId: folder.id,
                                        })
                                      }
                                    >
                                      <Plus className="size-3" />
                                      <span>Add list</span>
                                    </Button>
                                  )}
                                  {canUpdateFolder && (
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      aria-label={`Edit ${folder.name}`}
                                      onClick={() =>
                                        setFolderDialog({ open: true, folder })
                                      }
                                    >
                                      <Pencil className="size-3" />
                                    </Button>
                                  )}
                                  {canUpdateFolder && (
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      aria-label={`Archive ${folder.name}`}
                                      onClick={async () => {
                                        await archiveFolder(folder.id);
                                        toast.success(
                                          `Archived "${folder.name}"`
                                        );
                                      }}
                                    >
                                      <Archive className="size-3" />
                                    </Button>
                                  )}
                                  {canDeleteFolder && (
                                    <Button
                                      type="button"
                                      size="icon-xs"
                                      variant="ghost"
                                      aria-label={`Delete ${folder.name}`}
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: "folder",
                                          id: folder.id,
                                          name: folder.name,
                                        })
                                      }
                                      className="text-muted-foreground hover:text-destructive"
                                    >
                                      <Trash2 className="size-3" />
                                    </Button>
                                  )}
                                </div>
                              </div>

                              {nestedLists.length === 0 ? (
                                <p className="pl-6 text-[11px] text-muted-foreground">
                                  No lists in this folder yet.
                                </p>
                              ) : (
                                <div className="ml-6 divide-y divide-border rounded-lg border border-border bg-muted/20">
                                  {nestedLists.map((list) => (
                                    <div
                                      key={list.id}
                                      className="flex items-center justify-between gap-3 px-3 py-2"
                                    >
                                      <Link
                                        href={`/spaces?spaceId=${selectedSpace.id}&listId=${list.id}`}
                                        className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-foreground hover:text-primary"
                                      >
                                        <span
                                          className="size-1.5 shrink-0 rounded-full"
                                          style={{
                                            backgroundColor:
                                              list.color ?? selectedSpace.color,
                                          }}
                                        />
                                        <span className="truncate">
                                          {list.name}
                                        </span>
                                      </Link>
                                      <div className="flex items-center gap-2">
                                        <Badge
                                          variant="outline"
                                          className="font-mono text-[10px]"
                                        >
                                          {list.defaultView}
                                        </Badge>
                                        <span className="font-mono text-[11px] text-muted-foreground">
                                          {list.taskCount} tasks
                                        </span>
                                        {renderListActionsMenu(list)}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Multi-View Task Engine (List, Kanban, Calendar, Timeline) for Selected Space or List */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-sm font-semibold text-foreground">
                        Tasks in {selectedList ? selectedList.name : selectedSpace.name}
                      </h3>
                      <span className="text-[11px] text-muted-foreground">
                        Switch views or click any task to open details
                      </span>
                    </div>

                    <TaskViewsWorkspace
                      scopeKey={selectedList?.id ?? selectedSpace.id}
                      tasks={visibleTasks}
                      statuses={statuses}
                      customFields={customFields}
                      members={members}
                      initialView={
                        selectedList?.defaultView ?? selectedSpace.defaultView
                      }
                      defaultSpaceId={selectedSpace.id}
                      defaultListId={selectedList?.id}
                      canCreateTask={canCreateTask}
                      emptyTitle={`No tasks in ${selectedList ? selectedList.name : selectedSpace.name}`}
                      emptyDescription="Create a task or adjust your active filters."
                      renderListView={(filteredTasks, openTask) => (
                        <div className="divide-y divide-border rounded-xl border border-border bg-card">
                          {filteredTasks.map((task) => {
                            const status = statuses.find(
                              (s) => s.id === task.statusId
                            );
                            const isAssignedToMe = Boolean(
                              user && task.assigneeIds.includes(user.id)
                            );
                            const isRunningThisTask =
                              activeTimer?.taskId === task.id;
                            const assignees = Array.from(
                              new Set(task.assigneeIds)
                            )
                              .map((id) =>
                                members.find((m) => m.userId === id)?.user
                              )
                              .filter((u): u is NonNullable<typeof u> =>
                                Boolean(u)
                              );

                            return (
                              <div
                                key={task.id}
                                onClick={() => openTask(task.id)}
                                className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-muted/40"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span className="truncate text-xs font-medium text-foreground">
                                    {task.title}
                                  </span>
                                  {task.recurrenceSeriesId && (
                                    <Badge
                                      variant="outline"
                                      className="shrink-0 gap-1 border-primary/30 bg-primary/8 px-1.5 py-0 text-[10px] text-primary"
                                      title={`Recurring task${task.recurrenceOccurrenceNumber ? ` · Occurrence #${task.recurrenceOccurrenceNumber}` : ""}`}
                                    >
                                      <Repeat className="size-2.5" />
                                      <span>
                                        {task.recurrenceOccurrenceNumber
                                          ? `#${task.recurrenceOccurrenceNumber}`
                                          : "Repeat"}
                                      </span>
                                    </Badge>
                                  )}
                                </div>
                                <div
                                  className="flex flex-wrap items-center gap-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {assignees.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {assignees.slice(0, 2).map((assignee) => (
                                        <Badge
                                          key={assignee.id}
                                          variant="secondary"
                                          className="gap-1 py-0.5 pl-1 pr-2 text-[10.5px]"
                                        >
                                          <Avatar className="size-4">
                                            <AvatarFallback
                                              className="text-[8px] font-semibold text-white"
                                              style={{
                                                backgroundColor:
                                                  assignee.avatarColor ??
                                                  "#6366F1",
                                              }}
                                            >
                                              {assignee.initials}
                                            </AvatarFallback>
                                          </Avatar>
                                          <span>{assignee.name}</span>
                                        </Badge>
                                      ))}
                                      {assignees.length > 2 && (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px]"
                                        >
                                          +{assignees.length - 2}
                                        </Badge>
                                      )}
                                    </div>
                                  )}
                                  {task.estimatedMinutes !== undefined &&
                                    task.estimatedMinutes > 0 && (
                                      <Badge
                                        variant="outline"
                                        className="font-mono text-[10px] text-muted-foreground"
                                      >
                                        Est {Math.floor(task.estimatedMinutes / 60)}h{" "}
                                        {task.estimatedMinutes % 60}m
                                      </Badge>
                                    )}
                                  {status && (
                                    <Badge
                                      variant="outline"
                                      className="gap-1.5 text-[10.5px]"
                                    >
                                      <span
                                        className="size-1.5 rounded-full"
                                        style={{ backgroundColor: status.color }}
                                      />
                                      <span>{status.name}</span>
                                    </Badge>
                                  )}
                                  <Badge
                                    variant="secondary"
                                    className="font-mono text-[10px]"
                                  >
                                    {task.priority}
                                  </Badge>
                                  {canTrackTime &&
                                    isAssignedToMe &&
                                    (isRunningThisTask && activeTimer ? (
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="destructive"
                                        onClick={async () => {
                                          try {
                                            await stopTimer(activeTimer.id);
                                            toast.success("Timer stopped");
                                          } catch (err) {
                                            toast.error(
                                              err instanceof Error
                                                ? err.message
                                                : "Could not stop timer."
                                            );
                                          }
                                        }}
                                      >
                                        <Square className="size-3" />
                                        <span>Stop</span>
                                      </Button>
                                    ) : (
                                      <Button
                                        type="button"
                                        size="xs"
                                        variant="outline"
                                        disabled={Boolean(activeTimer)}
                                        title={
                                          activeTimer
                                            ? "Stop your running timer first"
                                            : "Start timer on your assigned task"
                                        }
                                        onClick={async () => {
                                          try {
                                            await startTimer({ taskId: task.id });
                                            toast.success(
                                              `Timer started for "${task.title}"`
                                            );
                                          } catch (err) {
                                            toast.error(
                                              err instanceof Error
                                                ? err.message
                                                : "Could not start timer."
                                            );
                                          }
                                        }}
                                      >
                                        <Play className="size-3" />
                                        <span>Start timer</span>
                                      </Button>
                                    ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    />
                  </section>
                </TabsContent>

                {/* Tab 2: Members & Privacy */}
                <TabsContent value="members" className="mt-4">
                  <SpaceMembersPanel space={selectedSpace} />
                </TabsContent>

                {/* Tab 3: Statuses & Fields */}
                <TabsContent value="customization" className="mt-4">
                  <SpaceCustomizationPanel space={selectedSpace} />
                </TabsContent>

                {/* Tab 4: Archive Manager */}
                <TabsContent value="archive" className="mt-4 space-y-4">
                  {totalArchived === 0 ? (
                    <EmptyState
                      icon={Archive}
                      title="Archive is empty"
                      description="Archived spaces, folders, and lists appear here so you can restore or permanently delete them."
                    />
                  ) : (
                    <div className="space-y-4">
                      {archivedSpaces.length > 0 && (
                        <div className="rounded-xl border border-border bg-card">
                          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold text-foreground">
                            Archived spaces ({archivedSpaces.length})
                          </div>
                          <div className="divide-y divide-border">
                            {archivedSpaces.map((sp) => (
                              <div
                                key={sp.id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="size-2.5 rounded-[3px]"
                                    style={{ backgroundColor: sp.color }}
                                  />
                                  <span className="text-xs font-semibold text-foreground">
                                    {sp.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  {canUpdateSpace && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      onClick={async () => {
                                        await restoreSpace(sp.id);
                                        toast.success(`Restored "${sp.name}"`);
                                      }}
                                    >
                                      <ArchiveRestore className="size-3.5" />
                                      <span>Restore</span>
                                    </Button>
                                  )}
                                  {canDeleteSpace && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="ghost"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: "space",
                                          id: sp.id,
                                          name: sp.name,
                                        })
                                      }
                                      className="text-destructive"
                                    >
                                      <Trash2 className="size-3.5" />
                                      <span>Delete</span>
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {archivedFolders.length > 0 && (
                        <div className="rounded-xl border border-border bg-card">
                          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold text-foreground">
                            Archived folders ({archivedFolders.length})
                          </div>
                          <div className="divide-y divide-border">
                            {archivedFolders.map((fl) => (
                              <div
                                key={fl.id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                                  <FolderIcon className="size-3.5 text-muted-foreground" />
                                  {fl.name}
                                </span>
                                <div className="flex items-center gap-2">
                                  {canUpdateFolder && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      onClick={async () => {
                                        await restoreFolder(fl.id);
                                        toast.success(`Restored "${fl.name}"`);
                                      }}
                                    >
                                      <ArchiveRestore className="size-3.5" />
                                      <span>Restore</span>
                                    </Button>
                                  )}
                                  {canDeleteFolder && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="ghost"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: "folder",
                                          id: fl.id,
                                          name: fl.name,
                                        })
                                      }
                                      className="text-destructive"
                                    >
                                      <Trash2 className="size-3.5" />
                                      <span>Delete</span>
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {archivedLists.length > 0 && (
                        <div className="rounded-xl border border-border bg-card">
                          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold text-foreground">
                            Archived lists ({archivedLists.length})
                          </div>
                          <div className="divide-y divide-border">
                            {archivedLists.map((lst) => (
                              <div
                                key={lst.id}
                                className="flex items-center justify-between gap-3 px-4 py-3"
                              >
                                <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                                  <Hash className="size-3.5 text-muted-foreground" />
                                  {lst.name}
                                </span>
                                <div className="flex items-center gap-2">
                                  {canUpdateList && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      onClick={async () => {
                                        await restoreList(lst.id);
                                        toast.success(`Restored "${lst.name}"`);
                                      }}
                                    >
                                      <ArchiveRestore className="size-3.5" />
                                      <span>Restore</span>
                                    </Button>
                                  )}
                                  {canDeleteList && (
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="ghost"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: "list",
                                          id: lst.id,
                                          name: lst.name,
                                        })
                                      }
                                      className="text-destructive"
                                    >
                                      <Trash2 className="size-3.5" />
                                      <span>Delete</span>
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </div>

      {/* Hierarchy CRUD Dialogs */}
      <WorkspaceFormDialog
        open={wsEditOpen}
        onOpenChange={setWsEditOpen}
        workspace={activeWorkspace}
      />

      <SpaceFormDialog
        open={spaceDialog.open}
        onOpenChange={(open) => setSpaceDialog((prev) => ({ ...prev, open }))}
        space={spaceDialog.space}
      />

      <FolderFormDialog
        open={folderDialog.open}
        onOpenChange={(open) => setFolderDialog((prev) => ({ ...prev, open }))}
        folder={folderDialog.folder}
        defaultSpaceId={folderDialog.defaultSpaceId}
      />

      <ListFormDialog
        open={listDialog.open}
        onOpenChange={(open) => setListDialog((prev) => ({ ...prev, open }))}
        list={listDialog.list}
        defaultSpaceId={listDialog.defaultSpaceId}
        defaultFolderId={listDialog.defaultFolderId}
      />

      <DeleteHierarchyDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityType={deleteTarget?.type ?? "list"}
        entityName={deleteTarget?.name ?? ""}
        onConfirm={handleConfirmDelete}
      />

      <TaskDetailDialog
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />

      {activeWorkspaceId && saveSpaceTemplateTarget && (
        <SaveSpaceTemplateDialog
          open={Boolean(saveSpaceTemplateTarget)}
          onOpenChange={(v) => {
            if (!v) setSaveSpaceTemplateTarget(null);
          }}
          workspaceId={activeWorkspaceId}
          space={saveSpaceTemplateTarget}
        />
      )}

      <Dialog open={projectPickerOpen} onOpenChange={setProjectPickerOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LayoutTemplate className="size-4 text-primary" />
              <span>Create Space from Template</span>
            </DialogTitle>
            <DialogDescription>
              Select a workspace or private project template to provision a new
              Space.
            </DialogDescription>
          </DialogHeader>
          {projectTemplates.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No project templates available yet. Save a Space as a template
              first or create one in Templates Center.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {projectTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setProjectPickerOpen(false);
                    setApplyProjectTarget(tpl);
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{tpl.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {tpl.folders.length} folders · {tpl.lists.length} lists ·{" "}
                      {tpl.tasks.length} tasks
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {tpl.category}
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {activeWorkspaceId && (
        <ApplyProjectTemplateDialog
          open={Boolean(applyProjectTarget)}
          onOpenChange={(v) => {
            if (!v) setApplyProjectTarget(null);
          }}
          workspaceId={activeWorkspaceId}
          template={applyProjectTarget}
          onApplied={(res) => router.push(`/spaces?spaceId=${res.space.id}`)}
        />
      )}
    </div>
  );
}
