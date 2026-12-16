"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckSquare,
  Clock,
  Download,
  GitBranch,
  LayoutTemplate,
  ListChecks,
  MessageSquare,
  Paperclip,
  Play,
  Plus,
  Repeat,
  Send,
  Square,
  Timer,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import * as workspaceService from "@/features/workspace/services/workspace-service";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { getAttachmentDownloadUrl } from "@/lib/api-client";
import { getSocketClient } from "@/lib/socket-client";
import { cn } from "@/lib/utils";
import type {
  Attachment,
  RecurrenceEditScope,
  Subtask,
  TaskChecklistItem,
  TaskPriority,
} from "@/types";
import type { UpdateTaskInput } from "@/features/workspace/types";
import type { CommentWithAuthor } from "@/types/workspace";
import { RecurrenceEditScopeDialog } from "@/features/recurring-tasks/components/recurrence-edit-scope-dialog";
import { TaskRecurrencePanel } from "@/features/recurring-tasks/components/task-recurrence-panel";
import { SaveTaskTemplateDialog } from "@/features/templates/components/save-task-template-dialog";

export interface TaskDetailDialogProps {
  taskId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatMinutes(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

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

export function TaskDetailDialog({
  taskId,
  open,
  onOpenChange,
}: TaskDetailDialogProps) {
  const user = useAuthStore((state) => state.user);
  const { role, can } = usePermissionCheck();

  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const tasks = useWorkspaceStore((state) => state.tasks);
  const recurringSeries = useWorkspaceStore((state) => state.recurringSeries);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const spaces = useWorkspaceStore((state) => state.spaces);
  const lists = useWorkspaceStore((state) => state.lists);
  const members = useWorkspaceStore((state) => state.members);
  const activeTimer = useWorkspaceStore((state) => state.activeTimer);

  const updateTask = useWorkspaceStore((state) => state.updateTask);
  const deleteTask = useWorkspaceStore((state) => state.deleteTask);
  const toggleSubtask = useWorkspaceStore((state) => state.toggleSubtask);
  const addSubtask = useWorkspaceStore((state) => state.addSubtask);
  const deleteSubtask = useWorkspaceStore((state) => state.deleteSubtask);
  const refreshActiveWorkspace = useWorkspaceStore(
    (state) => state.refreshActiveWorkspace
  );
  const addTaskDependency = useWorkspaceStore(
    (state) => state.addTaskDependency
  );
  const removeTaskDependency = useWorkspaceStore(
    (state) => state.removeTaskDependency
  );
  const startTimer = useWorkspaceStore((state) => state.startTimer);
  const stopTimer = useWorkspaceStore((state) => state.stopTimer);

  const [navigatedOccurrence, setNavigatedOccurrence] = React.useState<{
    rootTaskId: string | null;
    activeId: string;
  } | null>(null);

  const resolvedTaskId =
    open && navigatedOccurrence && navigatedOccurrence.rootTaskId === taskId
      ? navigatedOccurrence.activeId
      : taskId;

  const task = React.useMemo(
    () =>
      resolvedTaskId
        ? tasks.find((t) => t.id === resolvedTaskId) ?? null
        : null,
    [resolvedTaskId, tasks]
  );

  const activeSeries = React.useMemo(
    () =>
      task?.recurrenceSeriesId
        ? recurringSeries.find((s) => s.id === task.recurrenceSeriesId) ?? null
        : null,
    [task, recurringSeries]
  );

  const isOwner = role === "OWNER";
  const isCreator = Boolean(user && task && task.reporterId === user.id);
  const isSeriesCreator = Boolean(
    user && activeSeries && activeSeries.createdById === user.id
  );
  const canEditSeriesTemplate =
    can("task:update") && Boolean(activeSeries) && (isOwner || isSeriesCreator);
  const isAssignedToMe = Boolean(
    user && task && task.assigneeIds.includes(user.id)
  );

  // Strict business rules:
  // - Only task creator (or workspace owner) can edit task details / delete task
  // - Only workspace owner can reassign / change assignees
  // - Only task assignee can change status (or creator/owner when unassigned)
  // - Assignees, creator, and owner can add/view comments
  const canEditTaskFields = can("task:update") && (isCreator || isOwner);
  const canChangeStatus =
    can("task:update") &&
    Boolean(task) &&
    (isAssignedToMe ||
      (task!.assigneeIds.length === 0 && (isCreator || isOwner)));
  const canChangeAssignees = can("task:assign") && isOwner;
  const canDeleteThisTask = can("task:delete") && (isCreator || isOwner);
  const canRunTimer = can("time:track") && isAssignedToMe;
  const canPostComment =
    can("comment:create") && (isAssignedToMe || isCreator || isOwner);

  const isRunningThisTask = Boolean(
    task && activeTimer && activeTimer.taskId === task.id
  );
  const hasOtherActiveTimer = Boolean(activeTimer) && !isRunningThisTask;

  const [draftState, setDraftState] = React.useState<{
    taskId: string;
    title: string;
    desc: string;
    startDate: string;
    dueDate: string;
    estimate: string;
  } | null>(null);
  const [subtaskTitle, setSubtaskTitle] = React.useState("");
  const [replyParentSubtaskId, setReplyParentSubtaskId] = React.useState<
    string | undefined
  >(undefined);
  const [checklistTitle, setChecklistTitle] = React.useState("");
  const [attachmentsState, setAttachmentsState] = React.useState<{
    resolvedForTaskId: string | null;
    items: Attachment[];
  }>({ resolvedForTaskId: null, items: [] });
  const [uploadingAttachment, setUploadingAttachment] = React.useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = React.useState(false);
  const [depTaskToAdd, setDepTaskToAdd] = React.useState("");
  const [depBusy, setDepBusy] = React.useState(false);
  const [commentsState, setCommentsState] = React.useState<{
    taskId: string;
    items: CommentWithAuthor[];
    loading: boolean;
  }>({ taskId: "", items: [], loading: false });
  const [commentBody, setCommentBody] = React.useState("");
  const [savingDetails, setSavingDetails] = React.useState(false);
  const [pendingScopedEdit, setPendingScopedEdit] = React.useState<{
    updates: UpdateTaskInput;
    successMessage: string;
  } | null>(null);
  const [timerBusy, setTimerBusy] = React.useState(false);
  const [deletingTask, setDeletingTask] = React.useState(false);
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const titleDraft =
    task && draftState?.taskId === task.id
      ? draftState.title
      : (task?.title ?? "");
  const descDraft =
    task && draftState?.taskId === task.id
      ? draftState.desc
      : (task?.description ?? "");
  const startDateDraft =
    task && draftState?.taskId === task.id
      ? draftState.startDate
      : task?.startDate
        ? task.startDate.slice(0, 10)
        : "";
  const dueDateDraft =
    task && draftState?.taskId === task.id
      ? draftState.dueDate
      : task?.dueDate
        ? task.dueDate.slice(0, 10)
        : "";
  const estimateDraft =
    task && draftState?.taskId === task.id
      ? draftState.estimate
      : task?.estimatedMinutes !== undefined && task?.estimatedMinutes !== null
        ? String(task.estimatedMinutes)
        : "";

  const updateDraft = (
    patch: Partial<{
      title: string;
      desc: string;
      startDate: string;
      dueDate: string;
      estimate: string;
    }>
  ) => {
    if (!task) return;
    setDraftState({
      taskId: task.id,
      title: patch.title ?? titleDraft,
      desc: patch.desc ?? descDraft,
      startDate: patch.startDate ?? startDateDraft,
      dueDate: patch.dueDate ?? dueDateDraft,
      estimate: patch.estimate ?? estimateDraft,
    });
  };

  const comments =
    task && commentsState.taskId === task.id ? commentsState.items : [];
  const loadingComments =
    Boolean(task) &&
    commentsState.taskId === task?.id &&
    commentsState.loading;

  const activeTaskId = task?.id ?? null;

  // Load comments asynchronously when dialog opens for a task
  React.useEffect(() => {
    if (!open || !activeTaskId || !activeWorkspaceId) {
      return;
    }
    let cancelled = false;
    void workspaceService
      .getTaskComments(activeWorkspaceId, activeTaskId)
      .then((list) => {
        if (!cancelled) {
          setCommentsState({
            taskId: activeTaskId,
            items: list,
            loading: false,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCommentsState({
            taskId: activeTaskId,
            items: [],
            loading: false,
          });
        }
      });

    const socket = getSocketClient();
    const handleLiveComment = (payload: {
      taskId?: string;
      comment?: CommentWithAuthor;
    }) => {
      if (payload?.taskId !== activeTaskId || !payload.comment) return;
      setCommentsState((prev) => {
        const currentItems =
          prev.taskId === activeTaskId ? prev.items : [];
        if (currentItems.some((c) => c.id === payload.comment!.id)) {
          return prev;
        }
        return {
          taskId: activeTaskId,
          items: [...currentItems, payload.comment!],
          loading: false,
        };
      });
    };
    socket.on("task:comment", handleLiveComment);

    return () => {
      cancelled = true;
      socket.off("task:comment", handleLiveComment);
    };
  }, [open, activeTaskId, activeWorkspaceId]);

  const attachments =
    activeTaskId && attachmentsState.resolvedForTaskId === activeTaskId
      ? attachmentsState.items
      : [];
  const attachmentsLoading =
    Boolean(open && activeTaskId) &&
    attachmentsState.resolvedForTaskId !== activeTaskId;

  React.useEffect(() => {
    if (!open || !activeTaskId || !activeWorkspaceId) {
      return;
    }
    let cancelled = false;
    workspaceService
      .listTaskAttachments(activeWorkspaceId, activeTaskId)
      .then((items) => {
        if (!cancelled) {
          setAttachmentsState({ resolvedForTaskId: activeTaskId, items });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAttachmentsState({ resolvedForTaskId: activeTaskId, items: [] });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTaskId, activeWorkspaceId]);

  React.useEffect(() => {
    if (!isRunningThisTask) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isRunningThisTask]);

  if (!task) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Task unavailable</DialogTitle>
            <DialogDescription>
              This task may have been archived or deleted.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    );
  }

  const space = spaces.find((s) => s.id === task.spaceId);
  const list = lists.find((l) => l.id === task.listId);
  const currentStatus = statuses.find((s) => s.id === task.statusId);
  const reporter = members.find((m) => m.userId === task.reporterId)?.user;
  const workspaceUsers = members
    .map((m) => m.user)
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
  const assignedUsers = Array.from(new Set(task.assigneeIds))
    .map((id) => workspaceUsers.find((u) => u.id === id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const handleStatusChange = async (statusId: string) => {
    if (!canChangeStatus) return;
    try {
      await updateTask(task.id, { statusId });
      const next = statuses.find((s) => s.id === statusId);
      toast.success(`Status updated to ${next?.name ?? "selected status"}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update task status."
      );
    }
  };

  const handlePriorityChange = async (priority: TaskPriority) => {
    if (!canEditTaskFields) return;
    const updates: UpdateTaskInput = { priority };
    if (task.recurrenceSeriesId && canEditSeriesTemplate) {
      setPendingScopedEdit({
        updates,
        successMessage: `Priority set to ${priority}`,
      });
      return;
    }
    try {
      await updateTask(task.id, updates);
      toast.success(`Priority set to ${priority}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update priority."
      );
    }
  };

  const handleToggleAssignee = async (memberUserId: string) => {
    if (!canChangeAssignees) return;
    const isAssigned = task.assigneeIds.includes(memberUserId);
    const nextIds = isAssigned
      ? task.assigneeIds.filter((id) => id !== memberUserId)
      : [...task.assigneeIds, memberUserId];
    try {
      await updateTask(task.id, { assigneeIds: nextIds });
      toast.success(isAssigned ? "Assignee removed" : "Assignee added");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update assignees."
      );
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTaskFields) return;
    const trimmedTitle = titleDraft.trim();
    if (!trimmedTitle) {
      toast.error("Task title cannot be empty.");
      return;
    }

    const parsedEstimate = Number.parseInt(estimateDraft, 10);
    const nextEstimated =
      estimateDraft.trim() === ""
        ? undefined
        : Number.isFinite(parsedEstimate) && parsedEstimate >= 0
          ? parsedEstimate
          : undefined;

    const updates: UpdateTaskInput = {
      title: trimmedTitle,
      description: descDraft,
      startDate: startDateDraft
        ? new Date(`${startDateDraft}T09:00:00.000Z`).toISOString()
        : null,
      dueDate: dueDateDraft
        ? new Date(`${dueDateDraft}T17:00:00.000Z`).toISOString()
        : null,
      ...(nextEstimated !== undefined
        ? { estimatedMinutes: nextEstimated }
        : {}),
    };

    if (task.recurrenceSeriesId && canEditSeriesTemplate) {
      setPendingScopedEdit({
        updates,
        successMessage: "Task details saved",
      });
      return;
    }

    setSavingDetails(true);
    try {
      await updateTask(task.id, updates);
      toast.success("Task details saved");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save task details."
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const handleConfirmScopedTaskSave = async (scope: RecurrenceEditScope) => {
    if (!task || !pendingScopedEdit) return;
    setSavingDetails(true);
    try {
      await updateTask(task.id, {
        ...pendingScopedEdit.updates,
        recurrenceEditScope: scope,
      });
      toast.success(pendingScopedEdit.successMessage);
      setPendingScopedEdit(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save recurring task."
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const handleStartTimer = async () => {
    if (!canRunTimer) return;
    setTimerBusy(true);
    try {
      setNowMs(Date.now());
      await startTimer({ taskId: task.id });
      toast.success(`Timer started on "${task.title}"`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start timer."
      );
    } finally {
      setTimerBusy(false);
    }
  };

  const handleStopTimer = async () => {
    if (!activeTimer) return;
    setTimerBusy(true);
    try {
      const stopped = await stopTimer(activeTimer.id);
      toast.success(
        `Timer stopped (${formatMinutes(stopped.durationMinutes)} logged)`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not stop timer."
      );
    } finally {
      setTimerBusy(false);
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTaskFields || !subtaskTitle.trim()) return;
    try {
      await addSubtask(
        task.id,
        subtaskTitle.trim(),
        undefined,
        replyParentSubtaskId
      );
      setSubtaskTitle("");
      setReplyParentSubtaskId(undefined);
      toast.success("Subtask added");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not add subtask."
      );
    }
  };

  const handleAddChecklistItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTaskFields || !checklistTitle.trim()) return;
    const current = task.checklists ?? [];
    const next: TaskChecklistItem[] = [
      ...current,
      {
        id: crypto.randomUUID(),
        title: checklistTitle.trim(),
        completed: false,
        order: current.length,
      },
    ];
    try {
      await updateTask(task.id, { checklists: next });
      setChecklistTitle("");
      toast.success("Checklist item added");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not add checklist item."
      );
    }
  };

  const handleToggleChecklistItem = async (itemId: string) => {
    if (!canEditTaskFields) return;
    const next = (task.checklists ?? []).map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    try {
      await updateTask(task.id, { checklists: next });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update checklist."
      );
    }
  };

  const handleDeleteChecklistItem = async (itemId: string) => {
    if (!canEditTaskFields) return;
    const next = (task.checklists ?? []).filter((item) => item.id !== itemId);
    try {
      await updateTask(task.id, { checklists: next });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete checklist item."
      );
    }
  };

  const handleUploadAttachment = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !activeWorkspaceId) return;
    setUploadingAttachment(true);
    try {
      const uploaded = await workspaceService.uploadTaskAttachment(
        activeWorkspaceId,
        task.id,
        file
      );
      setAttachmentsState((prev) => ({
        resolvedForTaskId: task.id,
        items: [uploaded, ...(prev.resolvedForTaskId === task.id ? prev.items : [])],
      }));
      await refreshActiveWorkspace();
      toast.success(`Uploaded "${uploaded.name}"`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload attachment."
      );
    } finally {
      setUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!activeWorkspaceId) return;
    try {
      await workspaceService.deleteTaskAttachment(
        activeWorkspaceId,
        attachmentId
      );
      setAttachmentsState((prev) => ({
        resolvedForTaskId: task.id,
        items: (prev.resolvedForTaskId === task.id ? prev.items : []).filter(
          (a) => a.id !== attachmentId
        ),
      }));
      await refreshActiveWorkspace();
      toast.success("Attachment deleted");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete attachment."
      );
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPostComment || !activeWorkspaceId || !commentBody.trim()) return;
    try {
      const created = await workspaceService.createTaskComment(
        activeWorkspaceId,
        task.id,
        commentBody.trim()
      );
      setCommentsState((prev) => {
        const currentItems = prev.taskId === task.id ? prev.items : [];
        if (currentItems.some((c) => c.id === created.id)) return prev;
        return {
          taskId: task.id,
          items: [...currentItems, created],
          loading: false,
        };
      });
      setCommentBody("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not post comment."
      );
    }
  };

  const handleDeleteTask = async () => {
    if (!canDeleteThisTask) return;
    setDeletingTask(true);
    try {
      await deleteTask(task.id);
      toast.success(`Deleted "${task.title}"`);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete task."
      );
    } finally {
      setDeletingTask(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {space && <span>{space.name}</span>}
              {list && (
                <>
                  <span>/</span>
                  <span className="font-medium text-foreground">
                    {list.name}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canRunTimer && (
                isRunningThisTask && activeTimer ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={timerBusy}
                    onClick={() => void handleStopTimer()}
                    className="gap-1.5 font-mono"
                  >
                    <Square className="size-3.5" />
                    <span>
                      Stop ({formatElapsedClock(activeTimer.startedAt, nowMs)})
                    </span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={hasOtherActiveTimer || timerBusy}
                    title={
                      hasOtherActiveTimer
                        ? "Stop your running timer before starting another"
                        : "Start timer on this task"
                    }
                    onClick={() => void handleStartTimer()}
                    className="gap-1.5"
                  >
                    <Play className="size-3.5" />
                    <span>Start timer</span>
                  </Button>
                )
              )}

              {can("task:create") && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSaveTemplateOpen(true)}
                  className="gap-1.5"
                >
                  <LayoutTemplate className="size-3.5" />
                  <span className="hidden sm:inline">Save template</span>
                </Button>
              )}

              {canDeleteThisTask && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={deletingTask}
                  aria-label="Delete task"
                  title="Delete task"
                  onClick={() => void handleDeleteTask()}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
          </div>

          <DialogTitle className="flex flex-wrap items-center gap-2 text-lg leading-snug">
            <span>{task.title}</span>
            {task.recurrenceSeriesId && (
              <Badge
                variant="outline"
                className="gap-1 border-primary/30 bg-primary/8 px-2 py-0.5 text-[11px] font-medium text-primary"
              >
                <Repeat className="size-3" />
                <span>
                  {task.recurrenceOccurrenceNumber
                    ? `Recurring #${task.recurrenceOccurrenceNumber}`
                    : "Recurring"}
                </span>
              </Badge>
            )}
            {task.isRecurrenceDetached && (
              <Badge variant="secondary" className="text-[10.5px]">
                Customized
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Created by {reporter?.name ?? "Workspace member"} on{" "}
            {new Date(task.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
            {task.loggedMinutes > 0 &&
              ` · Logged: ${formatMinutes(task.loggedMinutes)}`}
            {task.estimatedMinutes !== undefined &&
              task.estimatedMinutes > 0 &&
              ` · Estimate: ${formatMinutes(task.estimatedMinutes)}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          {/* Status & Priority Controls */}
          <div className="grid gap-3 rounded-xl border border-border bg-muted/25 p-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              {canChangeStatus ? (
                <Select
                  value={task.statusId}
                  onValueChange={(v) => void handleStatusChange(v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: st.color }}
                          />
                          <span>{st.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="flex h-9 items-center">
                  {currentStatus && (
                    <Badge variant="outline" className="gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: currentStatus.color }}
                      />
                      <span>{currentStatus.name}</span>
                    </Badge>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Priority</Label>
              {canEditTaskFields ? (
                <Select
                  value={task.priority}
                  onValueChange={(v) =>
                    void handlePriorityChange(v as TaskPriority)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="URGENT">Urgent</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="NORMAL">Normal</SelectItem>
                    <SelectItem value="LOW">Low</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <div className="flex h-9 items-center">
                  <Badge variant="secondary" className="font-mono">
                    {task.priority}
                  </Badge>
                </div>
              )}
            </div>
          </div>

          {/* Assignees */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs">
                <UserPlus className="size-3.5 text-muted-foreground" />
                <span>Assigned to</span>
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {assignedUsers.length} assigned
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {canChangeAssignees ? (
                workspaceUsers.map((memberUser) => {
                  const selected = task.assigneeIds.includes(memberUser.id);
                  return (
                    <button
                      key={memberUser.id}
                      type="button"
                      onClick={() => void handleToggleAssignee(memberUser.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                        selected
                          ? "border-primary bg-primary/10 font-medium text-foreground"
                          : "border-border bg-card text-muted-foreground hover:bg-muted/60"
                      )}
                    >
                      <Avatar className="size-4">
                        <AvatarFallback
                          className="text-[8px] font-semibold text-white"
                          style={{ backgroundColor: memberUser.avatarColor }}
                        >
                          {memberUser.initials}
                        </AvatarFallback>
                      </Avatar>
                      <span>{memberUser.name}</span>
                    </button>
                  );
                })
              ) : assignedUsers.length === 0 ? (
                <span className="text-xs text-muted-foreground">
                  Unassigned
                </span>
              ) : (
                assignedUsers.map((u) => (
                  <Badge key={u.id} variant="secondary" className="gap-1.5">
                    <Avatar className="size-4">
                      <AvatarFallback
                        className="text-[8px] font-semibold text-white"
                        style={{ backgroundColor: u.avatarColor }}
                      >
                        {u.initials}
                      </AvatarFallback>
                    </Avatar>
                    <span>{u.name}</span>
                  </Badge>
                ))
              )}
            </div>
          </div>

          {/* Editable Title, Description, Due Date & Estimate (Creator or Owner only) */}
          {canEditTaskFields ? (
            <form
              onSubmit={handleSaveDetails}
              className="space-y-3 rounded-xl border border-border p-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="td-title" className="text-xs">
                  Title
                </Label>
                <Input
                  id="td-title"
                  value={titleDraft}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="td-desc" className="text-xs">
                  Description
                </Label>
                <textarea
                  id="td-desc"
                  rows={3}
                  value={descDraft}
                  onChange={(e) => updateDraft({ desc: e.target.value })}
                  placeholder="Add acceptance criteria, links, or notes..."
                  className="flex min-h-[76px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-2xs transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="td-start" className="text-xs">
                    Start date
                  </Label>
                  <Input
                    id="td-start"
                    type="date"
                    value={startDateDraft}
                    onChange={(e) => updateDraft({ startDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="td-due" className="text-xs">
                    Due date
                  </Label>
                  <Input
                    id="td-due"
                    type="date"
                    value={dueDateDraft}
                    onChange={(e) => updateDraft({ dueDate: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="td-est" className="text-xs">
                    Estimated (mins)
                  </Label>
                  <Input
                    id="td-est"
                    type="number"
                    min={0}
                    value={estimateDraft}
                    onChange={(e) => updateDraft({ estimate: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="size-3.5" />
                  <span>Logged: {formatMinutes(task.loggedMinutes)}</span>
                  {isRunningThisTask && activeTimer && (
                    <span className="inline-flex items-center gap-1 font-mono text-primary">
                      <Timer className="size-3 animate-pulse" />
                      running
                    </span>
                  )}
                </span>
                <Button type="submit" size="sm" disabled={savingDetails}>
                  {savingDetails ? "Saving..." : "Save details"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-2 rounded-xl border border-border p-4">
              <p className="text-xs font-medium text-muted-foreground">
                Description
              </p>
              <p className="whitespace-pre-wrap text-sm text-foreground">
                {task.description || "No description provided."}
              </p>
              {task.dueDate && (
                <p className="text-xs text-muted-foreground">
                  Due:{" "}
                  {new Date(task.dueDate).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>
          )}

          {/* Recurring Schedule & Occurrences */}
          <TaskRecurrencePanel
            task={task}
            onSelectOccurrenceTask={(occId) =>
              setNavigatedOccurrence({ rootTaskId: taskId, activeId: occId })
            }
          />

          {/* Subtasks */}
          <div className="space-y-2.5 rounded-xl border border-border p-4">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs">
                <CheckSquare className="size-3.5 text-muted-foreground" />
                <span>
                  Subtasks (
                  {task.subtasks.filter((st) => st.completed).length}/
                  {task.subtasks.length})
                </span>
              </Label>
            </div>

            {task.subtasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">No subtasks yet.</p>
            ) : (
              <div className="space-y-1">
                {(() => {
                  const byParent = new Map<string, Subtask[]>();
                  const knownIds = new Set(task.subtasks.map((s) => s.id));
                  for (const st of task.subtasks) {
                    const pKey =
                      st.parentSubtaskId && knownIds.has(st.parentSubtaskId)
                        ? st.parentSubtaskId
                        : "__root__";
                    const listBucket = byParent.get(pKey) ?? [];
                    listBucket.push(st);
                    byParent.set(pKey, listBucket);
                  }
                  const rows: Array<{ sub: Subtask; depth: number }> = [];
                  const walk = (parentKey: string, depth: number) => {
                    for (const item of byParent.get(parentKey) ?? []) {
                      rows.push({ sub: item, depth });
                      walk(item.id, Math.min(depth + 1, 4));
                    }
                  };
                  walk("__root__", 0);
                  return rows.map(({ sub: st, depth }) => (
                    <div
                      key={st.id}
                      style={{ paddingLeft: `${8 + depth * 18}px` }}
                      className="flex items-center justify-between gap-2 rounded-lg py-1 pr-2 hover:bg-muted/40"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {canEditTaskFields && (
                          <Checkbox
                            checked={st.completed}
                            onCheckedChange={() =>
                              void toggleSubtask(task.id, st.id)
                            }
                            aria-label={`Toggle subtask ${st.title}`}
                          />
                        )}
                        <span
                          className={cn(
                            "truncate text-xs text-foreground",
                            st.completed &&
                              "line-through text-muted-foreground"
                          )}
                        >
                          {st.title}
                        </span>
                      </div>
                      {canEditTaskFields && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={() => setReplyParentSubtaskId(st.id)}
                            className="h-6 px-1.5 text-[10px] text-muted-foreground"
                          >
                            + Sub
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Delete subtask ${st.title}`}
                            onClick={() => void deleteSubtask(task.id, st.id)}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <X className="size-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ));
                })()}
              </div>
            )}

            {canEditTaskFields && (
              <div className="space-y-1.5 pt-1">
                {replyParentSubtaskId && (
                  <div className="flex items-center justify-between rounded bg-muted/60 px-2 py-1 text-[11px] text-muted-foreground">
                    <span>
                      Adding child subtask under:{" "}
                      <strong>
                        {task.subtasks.find((s) => s.id === replyParentSubtaskId)
                          ?.title ?? "parent"}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyParentSubtaskId(undefined)}
                      className="text-foreground underline"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                <form onSubmit={handleAddSubtask} className="flex gap-2">
                  <Input
                    value={subtaskTitle}
                    onChange={(e) => setSubtaskTitle(e.target.value)}
                    placeholder={
                      replyParentSubtaskId
                        ? "Add nested child subtask..."
                        : "Add a subtask..."
                    }
                    className="h-8 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={!subtaskTitle.trim()}
                  >
                    <Plus className="size-3.5" />
                    <span>Add</span>
                  </Button>
                </form>
              </div>
            )}
          </div>

          {/* Checklists */}
          <div className="space-y-2.5 rounded-xl border border-border p-4">
            <Label className="flex items-center gap-1.5 text-xs">
              <ListChecks className="size-3.5 text-muted-foreground" />
              <span>
                Checklist (
                {(task.checklists ?? []).filter((c) => c.completed).length}/
                {(task.checklists ?? []).length})
              </span>
            </Label>

            {(task.checklists ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No checklist items yet.
              </p>
            ) : (
              <div className="space-y-1">
                {(task.checklists ?? []).map((cl) => (
                  <div
                    key={cl.id}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-muted/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {canEditTaskFields && (
                        <Checkbox
                          checked={cl.completed}
                          onCheckedChange={() =>
                            void handleToggleChecklistItem(cl.id)
                          }
                          aria-label={`Toggle checklist item ${cl.title}`}
                        />
                      )}
                      <span
                        className={cn(
                          "truncate text-xs text-foreground",
                          cl.completed && "line-through text-muted-foreground"
                        )}
                      >
                        {cl.title}
                      </span>
                    </div>
                    {canEditTaskFields && (
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        onClick={() => void handleDeleteChecklistItem(cl.id)}
                        aria-label={`Remove checklist item ${cl.title}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <X className="size-3" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canEditTaskFields && (
              <form
                onSubmit={handleAddChecklistItem}
                className="flex gap-2 pt-1"
              >
                <Input
                  value={checklistTitle}
                  onChange={(e) => setChecklistTitle(e.target.value)}
                  placeholder="Add checklist item..."
                  className="h-8 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={!checklistTitle.trim()}
                >
                  <Plus className="size-3.5" />
                  <span>Add</span>
                </Button>
              </form>
            )}
          </div>

          {/* Attachments */}
          <div className="space-y-2.5 rounded-xl border border-border p-4">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs">
                <Paperclip className="size-3.5 text-muted-foreground" />
                <span>Attachments ({attachments.length})</span>
              </Label>
              {can("task:update") && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted/60">
                  <Upload className="size-3.5" />
                  <span>
                    {uploadingAttachment ? "Uploading..." : "Upload file"}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploadingAttachment}
                    onChange={(e) => void handleUploadAttachment(e)}
                  />
                </label>
              )}
            </div>

            {attachmentsLoading ? (
              <p className="text-xs text-muted-foreground">
                Loading attachments...
              </p>
            ) : attachments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No attachments uploaded.
              </p>
            ) : (
              <div className="space-y-1.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium">{att.name}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      {activeWorkspaceId && (
                        <a
                          href={getAttachmentDownloadUrl(
                            activeWorkspaceId,
                            att.id
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-primary hover:underline"
                        >
                          <Download className="size-3" />
                          <span>Download</span>
                        </a>
                      )}
                      {(att.uploadedById === user?.id ||
                        can("task:update")) && (
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => void handleDeleteAttachment(att.id)}
                          aria-label={`Delete ${att.name}`}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Task Dependencies (Blocked by) */}
          <div className="space-y-2.5 rounded-xl border border-border p-4">
            <Label className="flex items-center gap-1.5 text-xs">
              <GitBranch className="size-3.5 text-muted-foreground" />
              <span>Blocked by ({task.dependencyTaskIds.length})</span>
            </Label>

            {task.dependencyTaskIds.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No blocking dependencies linked.
              </p>
            ) : (
              <div className="space-y-1.5">
                {task.dependencyTaskIds.map((depId) => {
                  const depTask = tasks.find((t) => t.id === depId);
                  if (!depTask) return null;
                  const blockerEnd = depTask.dueDate ?? depTask.startDate;
                  const targetStart = task.startDate ?? task.dueDate;
                  const hasConflict = Boolean(
                    blockerEnd &&
                      targetStart &&
                      new Date(blockerEnd).setHours(0, 0, 0, 0) >
                        new Date(targetStart).setHours(0, 0, 0, 0)
                  );
                  return (
                    <div
                      key={depId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-foreground">
                          {depTask.title}
                        </span>
                        {hasConflict && (
                          <Badge
                            variant="outline"
                            className="gap-1 border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                          >
                            <AlertTriangle className="size-2.5" />
                            <span>Schedule overlap</span>
                          </Badge>
                        )}
                      </div>
                      {can("task:update") && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={depBusy}
                          aria-label={`Remove dependency ${depTask.title}`}
                          onClick={async () => {
                            setDepBusy(true);
                            try {
                              await removeTaskDependency(task.id, depId);
                              toast.success("Dependency removed");
                            } catch (err) {
                              toast.error(
                                err instanceof Error
                                  ? err.message
                                  : "Could not remove dependency."
                              );
                            } finally {
                              setDepBusy(false);
                            }
                          }}
                        >
                          <X className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {can("task:update") && (
              <div className="flex gap-2 pt-1">
                <Select value={depTaskToAdd} onValueChange={setDepTaskToAdd}>
                  <SelectTrigger className="h-8 flex-1 text-xs">
                    <SelectValue placeholder="Link blocking task..." />
                  </SelectTrigger>
                  <SelectContent>
                    {tasks
                      .filter(
                        (t) =>
                          t.id !== task.id &&
                          !t.isArchived &&
                          !task.dependencyTaskIds.includes(t.id)
                      )
                      .slice(0, 40)
                      .map((candidate) => (
                        <SelectItem key={candidate.id} value={candidate.id}>
                          {candidate.title}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!depTaskToAdd || depBusy}
                  onClick={async () => {
                    if (!depTaskToAdd) return;
                    setDepBusy(true);
                    try {
                      await addTaskDependency(task.id, depTaskToAdd);
                      setDepTaskToAdd("");
                      toast.success("Blocking dependency linked");
                    } catch (err) {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Could not add dependency."
                      );
                    } finally {
                      setDepBusy(false);
                    }
                  }}
                >
                  <Plus className="size-3.5" />
                  <span>Link</span>
                </Button>
              </div>
            )}
          </div>

          {/* Comments */}
          <div className="space-y-3 rounded-xl border border-border p-4">
            <Label className="flex items-center gap-1.5 text-xs">
              <MessageSquare className="size-3.5 text-muted-foreground" />
              <span>Comments ({comments.length})</span>
            </Label>

            {loadingComments ? (
              <p className="text-xs text-muted-foreground">
                Loading comments...
              </p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-muted-foreground">No comments yet.</p>
            ) : (
              <div className="max-h-48 space-y-2.5 overflow-y-auto pr-1">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start gap-2.5 rounded-lg bg-muted/40 p-2.5"
                  >
                    <Avatar className="size-6 shrink-0">
                      <AvatarFallback
                        className="text-[9.5px] font-semibold text-white"
                        style={{
                          backgroundColor: c.author?.avatarColor ?? "#6366F1",
                        }}
                      >
                        {c.author?.initials ?? "PF"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {c.author?.name ?? "Member"}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(c.createdAt).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-xs text-foreground">
                        {c.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canPostComment && (
              <form onSubmit={handleAddComment} className="flex gap-2">
                <Input
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Write a comment..."
                  className="h-8 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!commentBody.trim()}
                >
                  <Send className="size-3.5" />
                  <span>Post</span>
                </Button>
              </form>
            )}
          </div>
        </div>
      </DialogContent>

      <RecurrenceEditScopeDialog
        open={Boolean(pendingScopedEdit)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingScopedEdit(null);
        }}
        busy={savingDetails}
        title="Save changes to recurring task"
        description="Choose whether to update only this occurrence, this and upcoming open occurrences, or the entire recurring series."
        onConfirm={handleConfirmScopedTaskSave}
      />

      {activeWorkspaceId && (
        <SaveTaskTemplateDialog
          open={saveTemplateOpen}
          onOpenChange={setSaveTemplateOpen}
          workspaceId={activeWorkspaceId}
          task={task}
        />
      )}
    </Dialog>
  );
}
