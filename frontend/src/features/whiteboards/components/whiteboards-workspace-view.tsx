"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Check,
  CheckCircle2,
  Globe,
  History,
  Lock,
  MessageSquare,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermission } from "@/features/permissions";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { getSocketClient } from "@/lib/socket-client";
import { cn } from "@/lib/utils";
import type {
  Whiteboard,
  WhiteboardBackground,
  WhiteboardComment,
  WhiteboardEntityRef,
  WhiteboardObject,
  WhiteboardSnapshot,
  WhiteboardVisibility,
} from "@/types";
import * as whiteboardService from "../services/whiteboard-service";
import {
  PulseFlowCanvasEngine,
  type RemoteCursor,
} from "./pulseflow-canvas-engine";

export function WhiteboardsWorkspaceView() {
  const router = useRouter();
  const currentUser = useAuthStore((s) => s.user);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const spaces = useWorkspaceStore((s) => s.spaces);
  const lists = useWorkspaceStore((s) => s.lists);
  const tasks = useWorkspaceStore((s) => s.tasks);
  const goals = useWorkspaceStore((s) => s.goals);
  const docs = useWorkspaceStore((s) => s.docs);
  const members = useWorkspaceStore((s) => s.members);
  const createTask = useWorkspaceStore((s) => s.createTask);

  const canCreate = usePermission("doc:create");
  const canEdit = usePermission("doc:edit");
  const canComment = usePermission("comment:create");
  const canCreateTask = usePermission("task:create");
  const canManageWorkspace = usePermission("workspace:manage");

  const [boards, setBoards] = React.useState<Whiteboard[]>([]);
  const [loadingBoards, setLoadingBoards] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedBoardId, setSelectedBoardId] = React.useState<string | null>(
    null
  );

  const [activeBoard, setActiveBoard] = React.useState<Whiteboard | null>(null);
  const [objects, setObjects] = React.useState<WhiteboardObject[]>([]);
  const [comments, setComments] = React.useState<WhiteboardComment[]>([]);
  const [loadingCanvas, setLoadingCanvas] = React.useState(false);

  const [remoteCursors, setRemoteCursors] = React.useState<RemoteCursor[]>([]);
  const [presenceUsers, setPresenceUsers] = React.useState<
    Array<{ userId: string; userName: string }>
  >([]);

  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = React.useState(false);
  const [snapshots, setSnapshots] = React.useState<WhiteboardSnapshot[]>([]);
  const [snapshotTitle, setSnapshotTitle] = React.useState("");
  const [commentsOpen, setCommentsOpen] = React.useState(false);
  const [commentBody, setCommentBody] = React.useState("");
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    null
  );

  const cursorEmitTimerRef = React.useRef<number>(0);

  // Load workspace whiteboards
  React.useEffect(() => {
    if (!activeWorkspaceId) return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoadingBoards(true);
        return whiteboardService.listWhiteboards(activeWorkspaceId);
      })
      .then((list) => {
        if (!active) return;
        setBoards(list);
        if (list.length > 0) {
          setSelectedBoardId((prev) =>
            prev && list.some((b) => b.id === prev) ? prev : list[0].id
          );
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingBoards(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId]);

  const loadBoardState = React.useCallback(
    async (wsId: string, boardId: string) => {
      setLoadingCanvas(true);
      try {
        const state = await whiteboardService.getWhiteboardState(wsId, boardId);
        setActiveBoard(state.whiteboard);
        setObjects(state.objects);
        setComments(state.comments);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Oops, sorry! Could not load whiteboard canvas."
        );
      } finally {
        setLoadingCanvas(false);
      }
    },
    []
  );

  // Load selected board & connect Socket.IO real-time room + reconnect recovery
  React.useEffect(() => {
    if (!activeWorkspaceId || !selectedBoardId) return;
    void Promise.resolve().then(() =>
      loadBoardState(activeWorkspaceId, selectedBoardId)
    );

    const socket = getSocketClient();
    const joinBoardRoom = () => {
      socket.emit("whiteboard:join", {
        workspaceId: activeWorkspaceId,
        boardId: selectedBoardId,
      });
    };

    joinBoardRoom();

    const handleReconnect = () => {
      joinBoardRoom();
      void loadBoardState(activeWorkspaceId, selectedBoardId);
    };

    const handleSynced = (payload: {
      boardId?: string;
      actorId?: string;
      version?: number;
      upsertObjects?: WhiteboardObject[];
      deleteClientIds?: string[];
    }) => {
      if (payload?.boardId !== selectedBoardId) return;
      if (payload.actorId && payload.actorId === currentUser?.id) return;

      setObjects((prev) => {
        const delSet = new Set(payload.deleteClientIds ?? []);
        const map = new Map(
          prev
            .filter((o) => !delSet.has(o.clientId))
            .map((o) => [o.clientId, o])
        );
        for (const u of payload.upsertObjects ?? []) {
          map.set(u.clientId, u);
        }
        return Array.from(map.values()).sort((a, b) => a.zIndex - b.zIndex);
      });
    };

    const handleRestored = (payload: {
      boardId?: string;
      whiteboard?: Whiteboard;
      objects?: WhiteboardObject[];
    }) => {
      if (payload?.boardId !== selectedBoardId) return;
      if (payload.whiteboard) setActiveBoard(payload.whiteboard);
      if (payload.objects) setObjects(payload.objects);
    };

    const handleCursor = (payload: {
      boardId?: string;
      userId?: string;
      userName?: string;
      x?: number;
      y?: number;
    }) => {
      if (
        payload?.boardId !== selectedBoardId ||
        !payload.userId ||
        payload.userId === currentUser?.id ||
        typeof payload.x !== "number" ||
        typeof payload.y !== "number"
      ) {
        return;
      }
      setRemoteCursors((prev) => {
        const filtered = prev.filter((c) => c.userId !== payload.userId);
        return [
          ...filtered,
          {
            userId: payload.userId!,
            userName: payload.userName ?? "Collaborator",
            x: payload.x!,
            y: payload.y!,
            lastSeen: 1,
          },
        ];
      });
    };

    const handlePresence = (payload: {
      boardId?: string;
      userId?: string;
      userName?: string;
      status?: "joined" | "left";
    }) => {
      if (
        payload?.boardId !== selectedBoardId ||
        !payload.userId ||
        payload.userId === currentUser?.id
      ) {
        return;
      }
      if (payload.status === "left") {
        setPresenceUsers((prev) =>
          prev.filter((p) => p.userId !== payload.userId)
        );
        setRemoteCursors((prev) =>
          prev.filter((c) => c.userId !== payload.userId)
        );
      } else {
        setPresenceUsers((prev) =>
          prev.some((p) => p.userId === payload.userId)
            ? prev
            : [
                ...prev,
                {
                  userId: payload.userId!,
                  userName: payload.userName ?? "Collaborator",
                },
              ]
        );
      }
    };

    const handleCommented = (payload: {
      boardId?: string;
      comment?: WhiteboardComment;
      commentId?: string;
      action?: "created" | "updated" | "deleted";
    }) => {
      if (payload?.boardId !== selectedBoardId) return;
      if (payload.action === "created" && payload.comment) {
        setComments((prev) =>
          prev.some((c) => c.id === payload.comment!.id)
            ? prev
            : [...prev, payload.comment!]
        );
      } else if (payload.action === "updated" && payload.comment) {
        setComments((prev) =>
          prev.map((c) => (c.id === payload.comment!.id ? payload.comment! : c))
        );
      } else if (payload.action === "deleted" && payload.commentId) {
        setComments((prev) => prev.filter((c) => c.id !== payload.commentId));
      }
    };

    socket.on("connect", handleReconnect);
    socket.on("whiteboard:synced", handleSynced);
    socket.on("whiteboard:restored", handleRestored);
    socket.on("whiteboard:cursor", handleCursor);
    socket.on("whiteboard:presence", handlePresence);
    socket.on("whiteboard:commented", handleCommented);

    return () => {
      socket.emit("whiteboard:leave", selectedBoardId);
      socket.off("connect", handleReconnect);
      socket.off("whiteboard:synced", handleSynced);
      socket.off("whiteboard:restored", handleRestored);
      socket.off("whiteboard:cursor", handleCursor);
      socket.off("whiteboard:presence", handlePresence);
      socket.off("whiteboard:commented", handleCommented);
    };
  }, [activeWorkspaceId, selectedBoardId, currentUser?.id, loadBoardState]);

  const handleCreateBoard = async () => {
    if (!activeWorkspaceId) return;
    try {
      const created = await whiteboardService.createWhiteboard(
        activeWorkspaceId,
        {
          title: `Whiteboard ${boards.length + 1}`,
          background: "DOTS",
          visibility: "WORKSPACE",
        }
      );
      setBoards((prev) => [created, ...prev]);
      setSelectedBoardId(created.id);
      toast.success("Whiteboard created.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not create whiteboard."
      );
    }
  };

  const handleDeleteBoard = async (boardId: string) => {
    if (!activeWorkspaceId) return;
    try {
      await whiteboardService.deleteWhiteboard(activeWorkspaceId, boardId);
      const nextBoards = boards.filter((b) => b.id !== boardId);
      setBoards(nextBoards);
      if (selectedBoardId === boardId) {
        setSelectedBoardId(nextBoards[0]?.id ?? null);
        setActiveBoard(null);
      }
      toast.success("Whiteboard deleted.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not delete whiteboard."
      );
    }
  };

  const handleObjectsCommit = React.useCallback(
    async (
      nextObjects: WhiteboardObject[],
      changed: WhiteboardObject[],
      deletedIds: string[]
    ) => {
      setObjects(nextObjects);
      if (!activeWorkspaceId || !selectedBoardId) return;
      try {
        const res = await whiteboardService.syncWhiteboardObjects(
          activeWorkspaceId,
          selectedBoardId,
          {
            upsertObjects: changed,
            deleteClientIds: deletedIds,
          }
        );
        setActiveBoard(res.whiteboard);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Oops, sorry! Sync failed — reloading latest state."
        );
        void loadBoardState(activeWorkspaceId, selectedBoardId);
      }
    },
    [activeWorkspaceId, selectedBoardId, loadBoardState]
  );

  const handleCursorMove = React.useCallback(
    (x: number, y: number) => {
      if (!selectedBoardId) return;
      const now = performance.now();
      if (now - cursorEmitTimerRef.current < 45) return;
      cursorEmitTimerRef.current = now;
      getSocketClient().emit("whiteboard:cursor", {
        boardId: selectedBoardId,
        x,
        y,
      });
    },
    [selectedBoardId]
  );

  const handleOpenEntity = (ref: WhiteboardEntityRef) => {
    if (ref.kind === "TASK") {
      setSelectedTaskId(ref.entityId);
    } else if (ref.kind === "GOAL") {
      router.push("/goals");
    } else if (ref.kind === "DOC") {
      router.push(`/docs?docId=${ref.entityId}`);
    }
  };

  const handleConvertStickyToTask = async (sticky: WhiteboardObject) => {
    if (!canCreateTask || !activeWorkspaceId) return;
    const defaultList = lists[0];
    if (!defaultList) {
      toast.error("Create a List inside any Space before converting sticky notes.");
      return;
    }
    try {
      const created = await createTask({
        workspaceId: activeWorkspaceId,
        listId: defaultList.id,
        title: (sticky.text || "Whiteboard Idea").slice(0, 180),
        description: `Created from Whiteboard "${activeBoard?.title ?? "Canvas"}"`,
      });
      toast.success(`Converted sticky note into task ${created.key}!`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not convert note into task."
      );
    }
  };

  const handleOpenSnapshots = async () => {
    if (!activeWorkspaceId || !selectedBoardId) return;
    setSnapshotsOpen(true);
    try {
      const list = await whiteboardService.listWhiteboardSnapshots(
        activeWorkspaceId,
        selectedBoardId
      );
      setSnapshots(list);
    } catch {
      // ignore
    }
  };

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedBoardId || !snapshotTitle.trim()) return;
    try {
      const snap = await whiteboardService.createWhiteboardSnapshot(
        activeWorkspaceId,
        selectedBoardId,
        snapshotTitle.trim()
      );
      setSnapshots((prev) => [snap, ...prev]);
      setSnapshotTitle("");
      toast.success("Snapshot saved.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not save snapshot."
      );
    }
  };

  const filteredBoards = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return boards.filter(
      (b) =>
        !b.isArchived &&
        (!q ||
          b.title.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q))
    );
  }, [boards, searchQuery]);

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.userId, m.user])),
    [members]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Whiteboards"
        description="Collaborative infinite spatial canvas connected live to Tasks, Goals, and Docs."
        icon={PenTool}
        badge="Canvas"
        actions={
          <PermissionGuard permission="doc:create" mode="hide">
            <Button size="sm" onClick={() => void handleCreateBoard()}>
              <Plus className="size-3.5" />
              <span>New board</span>
            </Button>
          </PermissionGuard>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left Whiteboard Picker */}
        <aside className="rounded-xl border border-border bg-card p-3 space-y-3 h-fit">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search whiteboards…"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="space-y-1 max-h-[580px] overflow-y-auto">
            {loadingBoards ? (
              <div className="space-y-2">
                <div className="h-12 animate-pulse rounded-lg bg-muted" />
                <div className="h-12 animate-pulse rounded-lg bg-muted" />
              </div>
            ) : filteredBoards.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No whiteboards yet.
              </p>
            ) : (
              filteredBoards.map((board) => {
                const isActive = selectedBoardId === board.id;
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => setSelectedBoardId(board.id)}
                    className={cn(
                      "block w-full rounded-lg border p-2.5 text-left transition-colors",
                      isActive
                        ? "border-primary/40 bg-accent/60"
                        : "border-transparent hover:bg-muted/60"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-foreground">
                        {board.title}
                      </span>
                      {board.visibility === "PRIVATE" ? (
                        <Lock className="size-3 shrink-0 text-amber-500" />
                      ) : (
                        <Globe className="size-3 shrink-0 text-emerald-500" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      v{board.version} ·{" "}
                      {new Date(board.updatedAt).toLocaleDateString()}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Canvas Area */}
        {!activeBoard ? (
          <EmptyState
            icon={PenTool}
            title={loadingCanvas ? "Loading canvas…" : "No whiteboard selected"}
            description="Create a collaborative whiteboard to brainstorm architecture diagrams, sticky notes, and live linked tasks."
            actionLabel={canCreate ? "Create whiteboard" : undefined}
            onAction={canCreate ? () => void handleCreateBoard() : undefined}
          />
        ) : (
          <div className="min-w-0 space-y-3">
            {/* Board Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-base font-semibold text-foreground">
                  {activeBoard.title}
                </h2>
                <Badge variant="outline" className="text-[10px]">
                  {activeBoard.visibility}
                </Badge>
                {presenceUsers.length > 0 && (
                  <Badge
                    variant="secondary"
                    className="gap-1 text-[10px] text-primary"
                  >
                    <Users className="size-2.5" />
                    <span>
                      {presenceUsers.map((p) => p.userName).join(", ")} live
                    </span>
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => void handleOpenSnapshots()}
                >
                  <History className="size-3.5" />
                  <span>Snapshots</span>
                </Button>

                <Button
                  type="button"
                  size="xs"
                  variant={commentsOpen ? "secondary" : "outline"}
                  onClick={() => setCommentsOpen((v) => !v)}
                >
                  <MessageSquare className="size-3.5" />
                  <span>Comments ({comments.length})</span>
                </Button>

                {canEdit && (
                  <>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setSettingsOpen(true)}
                    >
                      <Settings2 className="size-3.5" />
                      <span>Settings</span>
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={async () => {
                        if (!activeWorkspaceId) return;
                        await whiteboardService.updateWhiteboard(
                          activeWorkspaceId,
                          activeBoard.id,
                          { isArchived: true }
                        );
                        setBoards((prev) =>
                          prev.filter((b) => b.id !== activeBoard.id)
                        );
                        setActiveBoard(null);
                        toast.success("Whiteboard archived.");
                      }}
                      title="Archive whiteboard"
                    >
                      <Archive className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleDeleteBoard(activeBoard.id)}
                      title="Delete whiteboard"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div
              className={cn(
                "grid gap-4",
                commentsOpen
                  ? "xl:grid-cols-[minmax(0,1fr)_290px]"
                  : "grid-cols-1"
              )}
            >
              <PulseFlowCanvasEngine
                boardId={activeBoard.id}
                background={activeBoard.background}
                objects={objects}
                editable={canEdit}
                tasks={tasks}
                goals={goals}
                docs={docs}
                members={members}
                remoteCursors={remoteCursors}
                onObjectsCommit={handleObjectsCommit}
                onCursorMove={handleCursorMove}
                onOpenEntity={handleOpenEntity}
                onConvertStickyToTask={
                  canCreateTask ? handleConvertStickyToTask : undefined
                }
              />

              {commentsOpen && (
                <aside className="flex flex-col rounded-xl border border-border bg-card">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <span className="text-xs font-semibold">
                      Canvas Comments ({comments.length})
                    </span>
                  </div>
                  <div className="flex-1 space-y-2 overflow-y-auto p-3 max-h-[500px]">
                    {comments.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        No notes yet on this board.
                      </p>
                    ) : (
                      comments.map((c) => {
                        const author = memberMap.get(c.authorId);
                        const canDelete =
                          c.authorId === currentUser?.id || canManageWorkspace;
                        return (
                          <div
                            key={c.id}
                            className={cn(
                              "rounded-lg border p-2.5 text-xs",
                              c.resolved ? "bg-muted/30 opacity-75" : "bg-background"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {author?.name ?? "Member"}
                              </span>
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="icon-xs"
                                  variant="ghost"
                                  onClick={async () => {
                                    if (!activeWorkspaceId) return;
                                    const updated =
                                      await whiteboardService.updateWhiteboardComment(
                                        activeWorkspaceId,
                                        activeBoard.id,
                                        c.id,
                                        { resolved: !c.resolved }
                                      );
                                    setComments((prev) =>
                                      prev.map((item) =>
                                        item.id === updated.id ? updated : item
                                      )
                                    );
                                  }}
                                >
                                  <CheckCircle2
                                    className={cn(
                                      "size-3.5",
                                      c.resolved
                                        ? "text-emerald-500"
                                        : "text-muted-foreground"
                                    )}
                                  />
                                </Button>
                                {canDelete && (
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    variant="ghost"
                                    className="hover:text-destructive"
                                    onClick={async () => {
                                      if (!activeWorkspaceId) return;
                                      await whiteboardService.deleteWhiteboardComment(
                                        activeWorkspaceId,
                                        activeBoard.id,
                                        c.id
                                      );
                                      setComments((prev) =>
                                        prev.filter((item) => item.id !== c.id)
                                      );
                                    }}
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                )}
                              </div>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-foreground">
                              {c.body}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {canComment && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!activeWorkspaceId || !commentBody.trim()) return;
                        const created =
                          await whiteboardService.createWhiteboardComment(
                            activeWorkspaceId,
                            activeBoard.id,
                            { body: commentBody.trim() }
                          );
                        setComments((prev) =>
                          prev.some((x) => x.id === created.id)
                            ? prev
                            : [...prev, created]
                        );
                        setCommentBody("");
                      }}
                      className="border-t border-border p-3 space-y-2"
                    >
                      <Textarea
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        rows={2}
                        placeholder="Add canvas comment…"
                        className="resize-none text-xs"
                      />
                      <Button
                        type="submit"
                        size="xs"
                        disabled={!commentBody.trim()}
                      >
                        <Send className="size-3" />
                        <span>Post</span>
                      </Button>
                    </form>
                  )}
                </aside>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Board Settings & Sharing Modal */}
      {activeBoard && activeWorkspaceId && (
        <WhiteboardSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          board={activeBoard}
          spaces={spaces}
          members={members}
          onSave={async (updates) => {
            const updated = await whiteboardService.updateWhiteboard(
              activeWorkspaceId,
              activeBoard.id,
              updates
            );
            setActiveBoard(updated);
            setBoards((prev) =>
              prev.map((b) => (b.id === updated.id ? updated : b))
            );
            toast.success("Whiteboard settings updated.");
          }}
        />
      )}

      {/* Snapshots & Restore Sheet */}
      <Sheet open={snapshotsOpen} onOpenChange={setSnapshotsOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Canvas Snapshots</SheetTitle>
            <SheetDescription>
              Save named restore points for this whiteboard and roll back
              anytime.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            {canEdit && (
              <form onSubmit={handleCreateSnapshot} className="flex gap-2">
                <Input
                  value={snapshotTitle}
                  onChange={(e) => setSnapshotTitle(e.target.value)}
                  placeholder="Snapshot name (e.g. Sprint Review)"
                  className="h-8 text-xs"
                />
                <Button type="submit" size="xs" disabled={!snapshotTitle.trim()}>
                  Save
                </Button>
              </form>
            )}

            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {snapshots.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  No snapshots saved yet.
                </p>
              ) : (
                snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold">{snap.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {snap.objectCount} objects ·{" "}
                        {new Date(snap.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {canEdit && activeWorkspaceId && activeBoard && (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={async () => {
                          const res =
                            await whiteboardService.restoreWhiteboardSnapshot(
                              activeWorkspaceId,
                              activeBoard.id,
                              snap.id
                            );
                          setActiveBoard(res.whiteboard);
                          setObjects(res.objects);
                          setSnapshotsOpen(false);
                          toast.success(`Restored "${snap.title}".`);
                        }}
                      >
                        <RotateCcw className="size-3" />
                        <span>Restore</span>
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <TaskDetailDialog
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />
    </div>
  );
}

function WhiteboardSettingsDialog({
  open,
  onOpenChange,
  board,
  spaces,
  members,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  board: Whiteboard;
  spaces: Array<{ id: string; name: string }>;
  members: Array<{
    userId: string;
    role: string;
    user?: { name: string; avatarColor: string; initials: string };
  }>;
  onSave: (updates: whiteboardService.UpdateWhiteboardInput) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <WhiteboardSettingsForm
          key={`${board.id}-${board.updatedAt}`}
          onOpenChange={onOpenChange}
          board={board}
          spaces={spaces}
          members={members}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}

function WhiteboardSettingsForm({
  onOpenChange,
  board,
  spaces,
  members,
  onSave,
}: {
  onOpenChange: (open: boolean) => void;
  board: Whiteboard;
  spaces: Array<{ id: string; name: string }>;
  members: Array<{
    userId: string;
    role: string;
    user?: { name: string; avatarColor: string; initials: string };
  }>;
  onSave: (updates: whiteboardService.UpdateWhiteboardInput) => Promise<void>;
}) {
  const [title, setTitle] = React.useState(board.title);
  const [description, setDescription] = React.useState(board.description);
  const [visibility, setVisibility] = React.useState<WhiteboardVisibility>(
    board.visibility
  );
  const [background, setBackground] = React.useState<WhiteboardBackground>(
    board.background
  );
  const [spaceId, setSpaceId] = React.useState(board.spaceId ?? "NONE");
  const [collaboratorIds, setCollaboratorIds] = React.useState<string[]>(
    board.collaboratorIds ?? []
  );
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        title: title.trim() || board.title,
        description: description.trim(),
        visibility,
        background,
        spaceId: spaceId === "NONE" ? null : spaceId,
        collaboratorIds,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Whiteboard Settings &amp; Sharing</DialogTitle>
        <DialogDescription>
          Configure canvas background, space placement, and collaborators.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-1">
          <Label className="text-xs">Title</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-8 text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Description</Label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="h-8 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Visibility</Label>
            <Select
              value={visibility}
              onValueChange={(v) => setVisibility(v as WhiteboardVisibility)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="WORKSPACE">Workspace</SelectItem>
                <SelectItem value="PRIVATE">Private</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Canvas Background</Label>
            <Select
              value={background}
              onValueChange={(v) => setBackground(v as WhiteboardBackground)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DOTS">Dots</SelectItem>
                <SelectItem value="GRID">Grid</SelectItem>
                <SelectItem value="BLANK">Blank</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Space</Label>
          <Select value={spaceId} onValueChange={setSpaceId}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">Workspace-wide</SelectItem>
              {spaces.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Collaborators</Label>
          <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
            {members.map((m) => {
              const isAuthor = m.userId === board.authorId;
              const checked =
                isAuthor || collaboratorIds.includes(m.userId);
              return (
                <label
                  key={m.userId}
                  className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted/50"
                >
                  <span className="flex items-center gap-2">
                    <Checkbox
                      checked={checked}
                      disabled={isAuthor}
                      onCheckedChange={() =>
                        setCollaboratorIds((prev) =>
                          prev.includes(m.userId)
                            ? prev.filter((id) => id !== m.userId)
                            : [...prev, m.userId]
                        )
                      }
                    />
                    <Avatar className="size-5">
                      <AvatarFallback
                        style={{
                          backgroundColor: m.user?.avatarColor ?? "#6366f1",
                        }}
                        className="text-[9px] text-white"
                      >
                        {m.user?.initials ?? "PF"}
                      </AvatarFallback>
                    </Avatar>
                    <span>{m.user?.name ?? "Member"}</span>
                  </span>
                  {checked && <Check className="size-3 text-primary" />}
                </label>
              );
            })}
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
