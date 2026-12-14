"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BookmarkCheck,
  Check,
  ChevronRight,
  Clock,
  FilePlus2,
  FileText,
  FolderOpen,
  Globe,
  History,
  Link2,
  Lock,
  MessageSquare,
  Pin,
  PinOff,
  Plus,
  Search,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermission } from "@/features/permissions";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { getSocketClient } from "@/lib/socket-client";
import { cn } from "@/lib/utils";
import type {
  Document,
  DocumentComment,
  DocumentVersion,
} from "@/types";
import * as docService from "../services/doc-service";
import { DocCommentsPanel } from "./doc-comments-panel";
import { DocHistorySheet } from "./doc-history-sheet";
import { DocRichEditor } from "./doc-rich-editor";
import { DocShareDialog } from "./doc-share-dialog";

type SidebarFilter = "ALL" | "PINNED" | "SHARED" | "ARCHIVED";

interface CollaboratorPresence {
  userId: string;
  userName: string;
}

export function DocsWorkspaceView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryDocId = searchParams.get("docId");

  const currentUser = useAuthStore((s) => s.user);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const storeDocs = useWorkspaceStore((s) => s.docs);
  const spaces = useWorkspaceStore((s) => s.spaces);
  const members = useWorkspaceStore((s) => s.members);
  const tasks = useWorkspaceStore((s) => s.tasks);
  const upsertDocFromSocket = useWorkspaceStore((s) => s.upsertDocFromSocket);
  const removeDocFromSocket = useWorkspaceStore((s) => s.removeDocFromSocket);

  const canCreate = usePermission("doc:create");
  const canEdit = usePermission("doc:edit");
  const canComment = usePermission("comment:create");
  const canManageWorkspace = usePermission("workspace:manage");

  const [filter, setFilter] = React.useState<SidebarFilter>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [archivedDocs, setArchivedDocs] = React.useState<Document[]>([]);
  const [loadingArchived, setLoadingArchived] = React.useState(false);

  const [draftOverride, setDraftOverride] = React.useState<{
    docId: string;
    title: string;
    content: string;
  } | null>(null);
  const [saveStatus, setSaveStatus] = React.useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [remoteSync, setRemoteSync] = React.useState<{
    docId: string;
    html: string;
    seq: number;
  } | null>(null);
  const [presenceList, setPresenceList] = React.useState<
    CollaboratorPresence[]
  >([]);

  const [showComments, setShowComments] = React.useState(false);
  const [comments, setComments] = React.useState<DocumentComment[]>([]);
  const [loadingComments, setLoadingComments] = React.useState(false);

  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [versions, setVersions] = React.useState<DocumentVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = React.useState(false);

  const [shareOpen, setShareOpen] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [newTagText, setNewTagText] = React.useState("");
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);

  const autosaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const syncEmitTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  // Load archived docs when viewing archive tab
  React.useEffect(() => {
    if (!activeWorkspaceId || filter !== "ARCHIVED") return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoadingArchived(true);
        return docService.listDocuments(activeWorkspaceId, { isArchived: true });
      })
      .then((res) => {
        if (active) setArchivedDocs(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingArchived(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId, filter]);

  const combinedDocs = React.useMemo(() => {
    if (filter === "ARCHIVED") return archivedDocs;
    return storeDocs.filter((d) => !d.isArchived);
  }, [filter, archivedDocs, storeDocs]);

  const filteredDocs = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedDocs.filter((doc) => {
      if (filter === "PINNED" && !doc.isPinned) return false;
      if (
        filter === "SHARED" &&
        (!currentUser ||
          doc.authorId === currentUser.id ||
          !doc.collaboratorIds.includes(currentUser.id))
      ) {
        return false;
      }
      if (q) {
        const hay = `${doc.title} ${doc.excerpt} ${doc.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedDocs, filter, searchQuery, currentUser]);

  const selectedDoc = React.useMemo(() => {
    const pool = [...storeDocs, ...archivedDocs];
    if (queryDocId) {
      const exact = pool.find((d) => d.id === queryDocId);
      if (exact) return exact;
    }
    return filteredDocs[0] ?? storeDocs[0] ?? null;
  }, [storeDocs, archivedDocs, queryDocId, filteredDocs]);

  const selectedDocId = selectedDoc?.id ?? null;
  const titleDraft =
    selectedDoc && draftOverride?.docId === selectedDoc.id
      ? draftOverride.title
      : (selectedDoc?.title ?? "");
  const contentDraft =
    selectedDoc && draftOverride?.docId === selectedDoc.id
      ? draftOverride.content
      : (selectedDoc?.content ?? "");
  const activeRemoteSync =
    selectedDoc && remoteSync?.docId === selectedDoc.id
      ? { html: remoteSync.html, seq: remoteSync.seq }
      : null;

  // Keep doc room joined in Socket.IO & listen for live collaborator deltas/comments
  React.useEffect(() => {
    if (!activeWorkspaceId || !selectedDocId) return;
    const socket = getSocketClient();

    socket.emit("doc:join", {
      workspaceId: activeWorkspaceId,
      docId: selectedDocId,
    });

    const onDocSynced = (payload: {
      docId?: string;
      userId?: string;
      userName?: string;
      content?: string;
      title?: string;
    }) => {
      if (payload?.docId !== selectedDocId) return;
      if (payload.userId && payload.userId === currentUser?.id) return;

      if (typeof payload.title === "string" || typeof payload.content === "string") {
        const currentStoreDoc = useWorkspaceStore
          .getState()
          .docs.find((d) => d.id === selectedDocId);
        const nextTitle =
          typeof payload.title === "string"
            ? payload.title
            : (currentStoreDoc?.title ?? "");
        const nextHtml =
          typeof payload.content === "string"
            ? payload.content
            : (currentStoreDoc?.content ?? "");
        setDraftOverride({
          docId: selectedDocId,
          title: nextTitle,
          content: nextHtml,
        });
        if (typeof payload.content === "string") {
          setRemoteSync((prev) => ({
            docId: selectedDocId,
            html: payload.content!,
            seq: (prev?.seq ?? 0) + 1,
          }));
        }
      }
    };

    const onDocPresence = (payload: {
      docId?: string;
      userId?: string;
      userName?: string;
      status?: "joined" | "left";
    }) => {
      if (payload?.docId !== selectedDocId || !payload.userId) return;
      if (payload.userId === currentUser?.id) return;

      setPresenceList((prev) => {
        if (payload.status === "left") {
          return prev.filter((p) => p.userId !== payload.userId);
        }
        if (prev.some((p) => p.userId === payload.userId)) return prev;
        return [
          ...prev,
          {
            userId: payload.userId!,
            userName: payload.userName ?? "Collaborator",
          },
        ];
      });
    };

    const onDocCommented = (payload: {
      docId?: string;
      comment?: DocumentComment;
      commentId?: string;
      action?: "created" | "updated" | "deleted";
    }) => {
      if (payload?.docId !== selectedDocId) return;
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

    socket.on("doc:synced", onDocSynced);
    socket.on("doc:presence", onDocPresence);
    socket.on("doc:commented", onDocCommented);

    return () => {
      socket.emit("doc:leave", selectedDocId);
      socket.off("doc:synced", onDocSynced);
      socket.off("doc:presence", onDocPresence);
      socket.off("doc:commented", onDocCommented);
    };
  }, [activeWorkspaceId, selectedDocId, currentUser?.id]);

  // Fetch comments when panel opened or selected doc changes
  React.useEffect(() => {
    if (!activeWorkspaceId || !selectedDocId || !showComments) return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoadingComments(true);
        return docService.listDocumentComments(activeWorkspaceId, selectedDocId);
      })
      .then((list) => {
        if (active) setComments(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingComments(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId, selectedDocId, showComments]);

  // Fetch versions when history sheet opened
  React.useEffect(() => {
    if (!activeWorkspaceId || !selectedDocId || !historyOpen) return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoadingVersions(true);
        return docService.listDocumentVersions(activeWorkspaceId, selectedDocId);
      })
      .then((list) => {
        if (active) setVersions(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingVersions(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId, selectedDocId, historyOpen]);

  // Cleanup pending timers on unmount
  React.useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      if (syncEmitTimerRef.current) clearTimeout(syncEmitTimerRef.current);
    };
  }, []);

  const persistUpdate = React.useCallback(
    async (
      docId: string,
      updates: docService.UpdateDocInput,
      silent = true
    ) => {
      if (!activeWorkspaceId) return;
      setSaveStatus("saving");
      try {
        const updated = await docService.updateDocument(
          activeWorkspaceId,
          docId,
          updates
        );
        upsertDocFromSocket(updated);
        if (updated.isArchived) {
          setArchivedDocs((prev) =>
            prev.some((d) => d.id === updated.id)
              ? prev.map((d) => (d.id === updated.id ? updated : d))
              : [updated, ...prev]
          );
        } else {
          setArchivedDocs((prev) => prev.filter((d) => d.id !== updated.id));
        }
        setSaveStatus("saved");
        if (!silent) toast.success("Document saved.");
      } catch (err) {
        setSaveStatus("error");
        toast.error(
          err instanceof Error
            ? err.message
            : "Oops, sorry! Could not save document changes."
        );
      }
    },
    [activeWorkspaceId, upsertDocFromSocket]
  );

  const scheduleAutosaveAndBroadcast = React.useCallback(
    (nextTitle: string, nextContent: string) => {
      if (!selectedDoc || !activeWorkspaceId || !canEdit) return;
      const targetDocId = selectedDoc.id;

      // Throttle live socket deltas for smooth multi-user editing
      if (syncEmitTimerRef.current) clearTimeout(syncEmitTimerRef.current);
      syncEmitTimerRef.current = setTimeout(() => {
        getSocketClient().emit("doc:sync", {
          workspaceId: activeWorkspaceId,
          docId: targetDocId,
          title: nextTitle,
          content: nextContent,
        });
      }, 220);

      // Debounce persistent DB autosave
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      setSaveStatus("saving");
      autosaveTimerRef.current = setTimeout(() => {
        const safeTitle = nextTitle.trim() || "Untitled Document";
        void persistUpdate(targetDocId, {
          title: safeTitle,
          content: nextContent,
        });
      }, 900);
    },
    [selectedDoc, activeWorkspaceId, canEdit, persistUpdate]
  );

  const handleCreateDoc = async (parentDocId?: string) => {
    if (!activeWorkspaceId) return;
    try {
      const parentDoc = parentDocId
        ? storeDocs.find((d) => d.id === parentDocId)
        : undefined;
      const created = await docService.createDocument(activeWorkspaceId, {
        title: parentDoc ? `Subpage of ${parentDoc.title}` : "Untitled Document",
        parentDocId: parentDocId ?? null,
        spaceId: parentDoc?.spaceId ?? null,
        content: "<p></p>",
      });
      upsertDocFromSocket(created);
      setFilter("ALL");
      router.push(`/docs?docId=${created.id}`);
      toast.success("Document created.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not create document."
      );
    }
  };

  const handleDeleteDoc = async () => {
    if (!activeWorkspaceId || !selectedDoc) return;
    try {
      const targetId = selectedDoc.id;
      await docService.deleteDocument(activeWorkspaceId, targetId);
      removeDocFromSocket(targetId);
      setArchivedDocs((prev) => prev.filter((d) => d.id !== targetId));
      setDeleteDialogOpen(false);
      toast.success("Document deleted.");
      const remaining = storeDocs.filter((d) => d.id !== targetId);
      if (remaining[0]) {
        router.push(`/docs?docId=${remaining[0].id}`);
      } else {
        router.push("/docs");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not delete document."
      );
    }
  };

  const handleUploadImage = async (file: File): Promise<string> => {
    if (!activeWorkspaceId || !selectedDoc) {
      throw new Error("Select a document before uploading an image.");
    }
    const media = await docService.uploadDocumentImage(
      activeWorkspaceId,
      selectedDoc.id,
      file
    );
    return docService.resolveBackendMediaUrl(media.url);
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !canEdit) return;
    const tag = newTagText.trim();
    if (!tag || selectedDoc.tags.includes(tag)) {
      setNewTagText("");
      return;
    }
    setNewTagText("");
    await persistUpdate(selectedDoc.id, {
      tags: [...selectedDoc.tags, tag],
    });
  };

  const handleRemoveTag = async (tag: string) => {
    if (!selectedDoc || !canEdit) return;
    await persistUpdate(selectedDoc.id, {
      tags: selectedDoc.tags.filter((t) => t !== tag),
    });
  };

  const handleToggleLinkedTask = async (taskId: string) => {
    if (!selectedDoc || !canEdit) return;
    const existing = selectedDoc.linkedTaskIds ?? [];
    const next = existing.includes(taskId)
      ? existing.filter((id) => id !== taskId)
      : [...existing, taskId];
    await persistUpdate(selectedDoc.id, { linkedTaskIds: next });
  };

  // Build hierarchical tree structure for sidebar
  const visibleIds = React.useMemo(
    () => new Set(filteredDocs.map((d) => d.id)),
    [filteredDocs]
  );

  const childrenByParent = React.useMemo(() => {
    const map = new Map<string, Document[]>();
    for (const doc of filteredDocs) {
      const parentKey =
        doc.parentDocId && visibleIds.has(doc.parentDocId)
          ? doc.parentDocId
          : "__ROOT__";
      const list = map.get(parentKey) ?? [];
      list.push(doc);
      map.set(parentKey, list);
    }
    return map;
  }, [filteredDocs, visibleIds]);

  const renderDocTree = (parentKey: string, depth = 0): React.ReactNode => {
    const items = childrenByParent.get(parentKey) ?? [];
    return items.map((doc) => {
      const isActive = selectedDoc?.id === doc.id;
      return (
        <div key={doc.id}>
          <div
            className={cn(
              "group flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 transition-colors",
              isActive
                ? "border-primary/40 bg-accent/60"
                : "border-transparent hover:bg-muted/60"
            )}
            style={{ marginLeft: `${Math.min(depth, 4) * 12}px` }}
          >
            <button
              type="button"
              onClick={() => router.push(`/docs?docId=${doc.id}`)}
              className="min-w-0 flex-1 text-left"
            >
              <div className="flex items-center gap-1.5">
                {doc.visibility === "PRIVATE" ? (
                  <Lock className="size-3 shrink-0 text-amber-500" />
                ) : (
                  <FileText className="size-3.5 shrink-0 text-primary" />
                )}
                <span className="truncate text-xs font-medium text-foreground">
                  {doc.title}
                </span>
                {doc.isPinned && (
                  <Pin className="size-3 shrink-0 text-primary" />
                )}
              </div>
              {doc.excerpt && (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                  {doc.excerpt}
                </p>
              )}
            </button>

            {canCreate && !doc.isArchived && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="h-6 w-6 opacity-0 group-hover:opacity-100"
                title="Create subpage"
                onClick={() => void handleCreateDoc(doc.id)}
              >
                <FilePlus2 className="size-3" />
              </Button>
            )}
          </div>
          {renderDocTree(doc.id, depth + 1)}
        </div>
      );
    });
  };

  // Build breadcrumb path
  const breadcrumbs = React.useMemo(() => {
    if (!selectedDoc) return [];
    const chain: Document[] = [];
    const visited = new Set<string>();
    let cursor: Document | undefined = selectedDoc;
    while (cursor && !visited.has(cursor.id) && chain.length < 10) {
      chain.unshift(cursor);
      visited.add(cursor.id);
      cursor = cursor.parentDocId
        ? storeDocs.find((d) => d.id === cursor!.parentDocId)
        : undefined;
    }
    return chain;
  }, [selectedDoc, storeDocs]);

  const docSpace = React.useMemo(
    () =>
      selectedDoc?.spaceId
        ? spaces.find((s) => s.id === selectedDoc.spaceId)
        : undefined,
    [selectedDoc, spaces]
  );

  const linkedTasks = React.useMemo(
    () =>
      tasks.filter((t) =>
        (selectedDoc?.linkedTaskIds ?? []).includes(t.id)
      ),
    [tasks, selectedDoc?.linkedTaskIds]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Docs"
        description="Collaborative specs, wikis, SOPs, and task-linked knowledge."
        icon={FileText}
        badge="Knowledge Base"
        actions={
          <PermissionGuard permission="doc:create" mode="hide">
            <Button size="sm" onClick={() => void handleCreateDoc()}>
              <Plus className="size-3.5" />
              <span>New doc</span>
            </Button>
          </PermissionGuard>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* Left Document Sidebar */}
        <aside className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 h-fit">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search docs or tags…"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted/60 p-1 text-[11px]">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "PINNED", label: "Pinned" },
                { id: "SHARED", label: "Shared" },
                { id: "ARCHIVED", label: "Archive" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-md py-1 font-medium transition-colors",
                  filter === tab.id
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-1 max-h-[600px] overflow-y-auto pr-0.5">
            {filter === "ARCHIVED" && loadingArchived ? (
              <div className="space-y-2 py-2">
                <div className="h-10 animate-pulse rounded-lg bg-muted" />
                <div className="h-10 animate-pulse rounded-lg bg-muted" />
              </div>
            ) : filteredDocs.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No documents match this view.
              </p>
            ) : (
              renderDocTree("__ROOT__")
            )}
          </div>
        </aside>

        {/* Main Collaborative Doc Canvas */}
        {!selectedDoc ? (
          <EmptyState
            icon={FileText}
            title="No document selected"
            description="Select a document on the left or create a fresh page to start writing."
            actionLabel={canCreate ? "Create first doc" : undefined}
            onAction={canCreate ? () => void handleCreateDoc() : undefined}
          />
        ) : (
          <div
            className={cn(
              "grid gap-5",
              showComments
                ? "xl:grid-cols-[minmax(0,1fr)_310px]"
                : "grid-cols-1"
            )}
          >
            <div className="min-w-0 space-y-4">
              {/* Top Document Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {docSpace && (
                    <>
                      <FolderOpen className="size-3.5 text-primary" />
                      <span>{docSpace.name}</span>
                      <ChevronRight className="size-3" />
                    </>
                  )}
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={crumb.id}>
                      {idx > 0 && <ChevronRight className="size-3" />}
                      <button
                        type="button"
                        onClick={() => router.push(`/docs?docId=${crumb.id}`)}
                        className={cn(
                          "hover:text-foreground",
                          crumb.id === selectedDoc.id &&
                            "font-medium text-foreground"
                        )}
                      >
                        {crumb.title}
                      </button>
                    </React.Fragment>
                  ))}

                  <Badge variant="outline" className="ml-2 text-[10px] gap-1">
                    {selectedDoc.visibility === "PRIVATE" ? (
                      <>
                        <Lock className="size-2.5 text-amber-500" />
                        <span>Private</span>
                      </>
                    ) : (
                      <>
                        <Globe className="size-2.5 text-emerald-500" />
                        <span>Workspace</span>
                      </>
                    )}
                  </Badge>

                  {saveStatus !== "idle" && (
                    <span className="ml-2 inline-flex items-center gap-1 text-[11px]">
                      {saveStatus === "saving" && (
                        <>
                          <Clock className="size-3 animate-spin text-primary" />
                          <span>Saving…</span>
                        </>
                      )}
                      {saveStatus === "saved" && (
                        <>
                          <Check className="size-3 text-emerald-500" />
                          <span>
                            Saved (v{selectedDoc.versionNumber ?? 1})
                          </span>
                        </>
                      )}
                      {saveStatus === "error" && (
                        <span className="text-destructive">Save failed</span>
                      )}
                    </span>
                  )}

                  {presenceList.length > 0 && (
                    <Badge
                      variant="secondary"
                      className="ml-2 gap-1 text-[10px] text-primary"
                    >
                      <Users className="size-2.5" />
                      <span>
                        {presenceList.map((p) => p.userName).join(", ")} editing
                      </span>
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {canEdit && (
                    <>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() =>
                          void persistUpdate(
                            selectedDoc.id,
                            {
                              title: titleDraft.trim() || "Untitled Document",
                              content: contentDraft,
                              saveVersion: true,
                              changeSummary: "Manual version checkpoint",
                            },
                            false
                          )
                        }
                      >
                        <BookmarkCheck className="size-3.5" />
                        <span>Save snapshot</span>
                      </Button>

                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        title={selectedDoc.isPinned ? "Unpin doc" : "Pin doc"}
                        onClick={() =>
                          void persistUpdate(selectedDoc.id, {
                            isPinned: !selectedDoc.isPinned,
                          })
                        }
                      >
                        {selectedDoc.isPinned ? (
                          <PinOff className="size-3.5 text-primary" />
                        ) : (
                          <Pin className="size-3.5" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => setShareOpen(true)}
                      >
                        <Share2 className="size-3.5" />
                        <span>Share</span>
                      </Button>
                    </>
                  )}

                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setHistoryOpen(true)}
                  >
                    <History className="size-3.5" />
                    <span>History</span>
                  </Button>

                  <Button
                    type="button"
                    size="xs"
                    variant={showComments ? "secondary" : "outline"}
                    onClick={() => setShowComments((v) => !v)}
                  >
                    <MessageSquare className="size-3.5" />
                    <span>Comments</span>
                  </Button>

                  {canEdit && (
                    <>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        title={
                          selectedDoc.isArchived ? "Restore doc" : "Archive doc"
                        }
                        onClick={() =>
                          void persistUpdate(
                            selectedDoc.id,
                            { isArchived: !selectedDoc.isArchived },
                            false
                          )
                        }
                      >
                        {selectedDoc.isArchived ? (
                          <ArchiveRestore className="size-3.5" />
                        ) : (
                          <Archive className="size-3.5" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        className="text-muted-foreground hover:text-destructive"
                        title="Delete doc"
                        onClick={() => setDeleteDialogOpen(true)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Title + Metadata + Linked Tasks Bar */}
              <div className="space-y-3 rounded-xl border border-border bg-card p-5">
                <Input
                  value={titleDraft}
                  readOnly={!canEdit}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setDraftOverride({
                      docId: selectedDoc.id,
                      title: nextTitle,
                      content: contentDraft,
                    });
                    scheduleAutosaveAndBroadcast(nextTitle, contentDraft);
                  }}
                  placeholder="Document title…"
                  className="border-none px-0 font-heading text-2xl font-bold shadow-none focus-visible:ring-0"
                />

                {/* Tags & Linked Tasks */}
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="size-3.5 text-muted-foreground" />
                    {selectedDoc.tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                        className="gap-1 text-[11px]"
                      >
                        <span>{tag}</span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveTag(tag)}
                            className="hover:text-destructive"
                          >
                            <X className="size-2.5" />
                          </button>
                        )}
                      </Badge>
                    ))}
                    {canEdit && (
                      <form onSubmit={handleAddTag} className="inline-flex">
                        <Input
                          value={newTagText}
                          onChange={(e) => setNewTagText(e.target.value)}
                          placeholder="+ Add tag"
                          className="h-6 w-24 border-dashed px-2 text-[11px]"
                        />
                      </form>
                    )}
                  </div>

                  <span className="h-3.5 w-px bg-border" />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link2 className="size-3.5 text-muted-foreground" />
                    {linkedTasks.map((t) => (
                      <Button
                        key={t.id}
                        type="button"
                        size="xs"
                        variant="outline"
                        className="h-6 gap-1 px-2 text-[11px]"
                        onClick={() => setSelectedTaskId(t.id)}
                      >
                        <Sparkles className="size-2.5 text-primary" />
                        <span className="max-w-[140px] truncate">{t.title}</span>
                      </Button>
                    ))}

                    {canEdit && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            className="h-6 px-2 text-[11px]"
                          >
                            + Link task
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-2">
                          <p className="mb-1.5 text-xs font-medium">
                            Link Workspace Tasks
                          </p>
                          <div className="max-h-52 space-y-1 overflow-y-auto">
                            {tasks.length === 0 ? (
                              <p className="py-3 text-center text-xs text-muted-foreground">
                                No tasks found in workspace.
                              </p>
                            ) : (
                              tasks.slice(0, 40).map((t) => {
                                const linked = (
                                  selectedDoc.linkedTaskIds ?? []
                                ).includes(t.id);
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() =>
                                      void handleToggleLinkedTask(t.id)
                                    }
                                    className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-muted"
                                  >
                                    <span className="truncate">{t.title}</span>
                                    {linked && (
                                      <Check className="size-3.5 shrink-0 text-primary" />
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                </div>
              </div>

              {/* Tiptap Collaborative Rich-Text Editor */}
              <DocRichEditor
                docId={selectedDoc.id}
                initialContent={selectedDoc.content}
                remoteContent={activeRemoteSync}
                editable={canEdit}
                onChange={(html) => {
                  setDraftOverride({
                    docId: selectedDoc.id,
                    title: titleDraft,
                    content: html,
                  });
                  scheduleAutosaveAndBroadcast(titleDraft, html);
                }}
                onUploadImage={handleUploadImage}
              />
            </div>

            {showComments && (
              <DocCommentsPanel
                comments={comments}
                members={members}
                currentUserId={currentUser?.id ?? ""}
                canComment={canComment}
                canManageWorkspace={canManageWorkspace}
                isLoading={loadingComments}
                onCreateComment={async (body) => {
                  if (!activeWorkspaceId) return;
                  const created = await docService.createDocumentComment(
                    activeWorkspaceId,
                    selectedDoc.id,
                    { body }
                  );
                  setComments((prev) =>
                    prev.some((c) => c.id === created.id)
                      ? prev
                      : [...prev, created]
                  );
                }}
                onToggleResolve={async (comment) => {
                  if (!activeWorkspaceId) return;
                  const updated = await docService.updateDocumentComment(
                    activeWorkspaceId,
                    selectedDoc.id,
                    comment.id,
                    { resolved: !comment.resolved }
                  );
                  setComments((prev) =>
                    prev.map((c) => (c.id === updated.id ? updated : c))
                  );
                }}
                onDeleteComment={async (commentId) => {
                  if (!activeWorkspaceId) return;
                  await docService.deleteDocumentComment(
                    activeWorkspaceId,
                    selectedDoc.id,
                    commentId
                  );
                  setComments((prev) => prev.filter((c) => c.id !== commentId));
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Version History Drawer */}
      {selectedDoc && (
        <DocHistorySheet
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          versions={versions}
          members={members}
          currentVersionNumber={selectedDoc.versionNumber ?? 1}
          canEdit={canEdit}
          isLoading={loadingVersions}
          onRestoreVersion={async (versionId) => {
            if (!activeWorkspaceId) return;
            const restored = await docService.restoreDocumentVersion(
              activeWorkspaceId,
              selectedDoc.id,
              versionId
            );
            upsertDocFromSocket(restored);
            setDraftOverride({
              docId: restored.id,
              title: restored.title,
              content: restored.content,
            });
            setRemoteSync((prev) => ({
              docId: restored.id,
              html: restored.content,
              seq: (prev?.seq ?? 0) + 1,
            }));
          }}
        />
      )}

      {/* Share & Visibility Dialog */}
      {selectedDoc && (
        <DocShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          doc={selectedDoc}
          spaces={spaces}
          members={members}
          onSaveSettings={async (updates) => {
            await persistUpdate(selectedDoc.id, updates, true);
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete document?</DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{selectedDoc?.title}&rdquo;, its
              version history, comments, and embedded media. Child pages will be
              reparented up one level.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDeleteDoc()}
            >
              Delete doc
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Embedded Task Detail Dialog */}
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
