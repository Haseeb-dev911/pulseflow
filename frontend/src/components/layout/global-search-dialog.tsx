"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  CornerDownLeft,
  FileText,
  Folder,
  Hash,
  Layers,
  Search,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";

type SearchResultGroup =
  | "Tasks"
  | "Spaces"
  | "Folders"
  | "Lists"
  | "Docs"
  | "Members";

interface SearchResultItem {
  id: string;
  group: SearchResultGroup;
  title: string;
  subtitle: string;
  badge?: string;
  href: string;
  color?: string;
}

export interface GlobalSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const GROUP_ICONS: Record<SearchResultGroup, React.ComponentType<{ className?: string }>> = {
  Tasks: CheckSquare,
  Spaces: Layers,
  Folders: Folder,
  Lists: Hash,
  Docs: FileText,
  Members: Users,
};

export function GlobalSearchDialog({
  open,
  onOpenChange,
}: GlobalSearchDialogProps) {
  const router = useRouter();
  const { can } = usePermissionCheck();
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const spaces = useWorkspaceStore((state) => state.spaces);
  const folders = useWorkspaceStore((state) => state.folders);
  const lists = useWorkspaceStore((state) => state.lists);
  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const docs = useWorkspaceStore((state) => state.docs);
  const members = useWorkspaceStore((state) => state.members);
  const setActiveSpace = useWorkspaceStore((state) => state.setActiveSpace);
  const setActiveList = useWorkspaceStore((state) => state.setActiveList);

  const devUsers = React.useMemo(() => getDevUsers(), []);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setQuery("");
        setSelectedIndex(0);
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const results = React.useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const items: SearchResultItem[] = [];

    if (can("task:view")) {
      for (const task of tasks) {
        const matches =
          !q ||
          task.title.toLowerCase().includes(q) ||
          task.key.toLowerCase().includes(q) ||
          task.tags.some((tag) => tag.toLowerCase().includes(q));
        if (matches) {
          const status = statuses.find((s) => s.id === task.statusId);
          const list = lists.find((l) => l.id === task.listId);
          items.push({
            id: `task-${task.id}`,
            group: "Tasks",
            title: task.title,
            subtitle: `${task.key}${list ? ` in ${list.name}` : ""}`,
            badge: status?.name ?? task.priority,
            href: `/spaces?spaceId=${task.spaceId}&listId=${task.listId}&taskId=${task.id}`,
            color: status?.color,
          });
        }
      }
    }

    if (can("space:view")) {
      for (const space of spaces) {
        if (space.isArchived) continue;
        const matches =
          !q ||
          space.name.toLowerCase().includes(q) ||
          space.description.toLowerCase().includes(q);
        if (matches) {
          items.push({
            id: `space-${space.id}`,
            group: "Spaces",
            title: space.name,
            subtitle: space.description || "Workspace space",
            badge: space.isPrivate ? "Private" : "Shared",
            href: `/spaces?spaceId=${space.id}`,
            color: space.color,
          });
        }
      }

      for (const folder of folders) {
        if (folder.isArchived) continue;
        const matches =
          !q ||
          folder.name.toLowerCase().includes(q) ||
          (folder.description?.toLowerCase().includes(q) ?? false);
        if (matches) {
          const parentSpace = spaces.find((s) => s.id === folder.spaceId);
          items.push({
            id: `folder-${folder.id}`,
            group: "Folders",
            title: folder.name,
            subtitle: parentSpace ? `Folder in ${parentSpace.name}` : "Folder",
            href: `/spaces?spaceId=${folder.spaceId}`,
            color: folder.color ?? parentSpace?.color,
          });
        }
      }

      for (const list of lists) {
        if (list.isArchived) continue;
        const matches =
          !q ||
          list.name.toLowerCase().includes(q) ||
          (list.description?.toLowerCase().includes(q) ?? false);
        if (matches) {
          const parentSpace = spaces.find((s) => s.id === list.spaceId);
          items.push({
            id: `list-${list.id}`,
            group: "Lists",
            title: list.name,
            subtitle: parentSpace
              ? `${parentSpace.name} (${list.taskCount} tasks)`
              : `${list.taskCount} tasks`,
            badge: list.defaultView,
            href: `/spaces?spaceId=${list.spaceId}&listId=${list.id}`,
            color: list.color ?? parentSpace?.color,
          });
        }
      }
    }

    if (can("doc:view")) {
      for (const doc of docs) {
        const matches =
          !q ||
          doc.title.toLowerCase().includes(q) ||
          doc.excerpt.toLowerCase().includes(q) ||
          doc.tags.some((t) => t.toLowerCase().includes(q));
        if (matches) {
          items.push({
            id: `doc-${doc.id}`,
            group: "Docs",
            title: doc.title,
            subtitle: doc.excerpt,
            badge: doc.isPinned ? "Pinned" : "Doc",
            href: `/docs?docId=${doc.id}`,
          });
        }
      }
    }

    if (can("member:view")) {
      for (const member of members) {
        const user = devUsers.find((u) => u.id === member.userId);
        if (!user) continue;
        const matches =
          !q ||
          user.name.toLowerCase().includes(q) ||
          user.email.toLowerCase().includes(q) ||
          user.title.toLowerCase().includes(q) ||
          member.role.toLowerCase().includes(q);
        if (matches) {
          items.push({
            id: `member-${member.id}`,
            group: "Members",
            title: user.name,
            subtitle: `${user.title} (${user.email})`,
            badge: member.role,
            href: `/people`,
            color: user.avatarColor,
          });
        }
      }
    }

    // When query is empty, show a concise curated preview across groups
    if (!q) {
      return items.slice(0, 10);
    }
    return items.slice(0, 18);
  }, [query, can, tasks, statuses, lists, spaces, folders, docs, members, devUsers]);

  const handleSelect = (item: SearchResultItem) => {
    if (item.id.startsWith("space-")) {
      setActiveSpace(item.id.replace("space-", ""));
    } else if (item.id.startsWith("list-")) {
      setActiveList(item.id.replace("list-", ""));
    }
    handleOpenChange(false);
    router.push(item.href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = results[selectedIndex];
      if (target) handleSelect(target);
    }
  };

  const groupedResults = React.useMemo(() => {
    const groups = new Map<SearchResultGroup, SearchResultItem[]>();
    for (const item of results) {
      const existing = groups.get(item.group) ?? [];
      existing.push(item);
      groups.set(item.group, existing);
    }
    return Array.from(groups.entries());
  }, [results]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Global workspace search</DialogTitle>
          <DialogDescription>
            Search across tasks, spaces, folders, lists, docs, and members.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search tasks, spaces, folders, lists, docs, or people..."
            className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
          />
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-foreground">
                No matching workspace items
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try searching by task key (e.g. PF-101), space name, doc title, or teammate.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedResults.map(([group, groupItems]) => {
                const Icon = GROUP_ICONS[group];
                return (
                  <div key={group} className="space-y-1">
                    <div className="px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {group}
                    </div>
                    {groupItems.map((item) => {
                      const flatIndex = results.indexOf(item);
                      const isSelected = flatIndex === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => handleSelect(item)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                            isSelected
                              ? "bg-accent text-accent-foreground"
                              : "hover:bg-muted/60"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground"
                              style={
                                item.color
                                  ? {
                                      borderColor: `${item.color}33`,
                                      color: item.color,
                                    }
                                  : undefined
                              }
                            >
                              <Icon className="size-3.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-foreground">
                                {item.title}
                              </div>
                              <div className="truncate text-[11.5px] text-muted-foreground">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {item.badge && (
                              <Badge
                                variant="secondary"
                                className="h-5 px-1.5 text-[10.5px] font-medium"
                              >
                                {item.badge}
                              </Badge>
                            )}
                            {isSelected && (
                              <CornerDownLeft className="size-3.5 text-muted-foreground" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-3.5 py-2 text-[11px] text-muted-foreground">
          <span>Use arrow keys to navigate and Enter to open</span>
          <span className="font-mono">{results.length} results</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
