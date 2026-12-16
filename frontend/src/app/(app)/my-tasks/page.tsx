"use client";

import * as React from "react";
import { CheckSquare, Clock, Play, Plus, Repeat, Square, Timer } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { QuickCreateDialog } from "@/components/layout/quick-create-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermissionCheck } from "@/features/permissions";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import { TaskViewsWorkspace } from "@/features/tasks/components/task-views-workspace";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Task } from "@/types";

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

export default function MyTasksPage() {
  const user = useAuthStore((state) => state.user);
  const { can } = usePermissionCheck();
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const customFields = useWorkspaceStore((state) => state.customFields);
  const lists = useWorkspaceStore((state) => state.lists);
  const members = useWorkspaceStore((state) => state.members);
  const activeTimer = useWorkspaceStore((state) => state.activeTimer);
  const updateTask = useWorkspaceStore((state) => state.updateTask);
  const fetchAssignedTasks = useWorkspaceStore(
    (state) => state.fetchAssignedTasks
  );
  const fetchReportedTasks = useWorkspaceStore(
    (state) => state.fetchReportedTasks
  );
  const fetchActiveTimer = useWorkspaceStore((state) => state.fetchActiveTimer);
  const startTimer = useWorkspaceStore((state) => state.startTimer);
  const stopTimer = useWorkspaceStore((state) => state.stopTimer);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    null
  );
  const [timerBusyTaskId, setTimerBusyTaskId] = React.useState<string | null>(
    null
  );
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const canTrackTime = can("time:track");
  const canUpdateTask = can("task:update");
  const canCreateTask = can("task:create");

  React.useEffect(() => {
    if (!activeWorkspaceId || !user) return;
    void fetchAssignedTasks(user.id, activeWorkspaceId).catch(() => undefined);
    void fetchReportedTasks(user.id, activeWorkspaceId).catch(() => undefined);
    if (canTrackTime) {
      void fetchActiveTimer(activeWorkspaceId).catch(() => undefined);
    }
  }, [
    activeWorkspaceId,
    user,
    canTrackTime,
    fetchAssignedTasks,
    fetchReportedTasks,
    fetchActiveTimer,
  ]);

  React.useEffect(() => {
    if (!activeTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  const closedStatusIds = React.useMemo(
    () =>
      new Set(
        statuses
          .filter((s) => s.category === "DONE" || s.category === "CLOSED")
          .map((s) => s.id)
      ),
    [statuses]
  );

  const doneStatus = React.useMemo(
    () =>
      statuses.find((s) => s.category === "DONE") ??
      statuses[statuses.length - 1],
    [statuses]
  );
  const activeStatus = React.useMemo(
    () => statuses.find((s) => s.category === "ACTIVE") ?? statuses[0],
    [statuses]
  );

  // Deduplicate tasks by id to guarantee unique React keys
  const uniqueTasks = React.useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) {
      if (!t.isArchived) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [tasks]);

  const assignedTasks = React.useMemo(() => {
    if (!user) return [];
    return uniqueTasks.filter((t) => t.assigneeIds.includes(user.id));
  }, [uniqueTasks, user]);

  const createdTasks = React.useMemo(() => {
    if (!user) return [];
    return uniqueTasks.filter((t) => t.reporterId === user.id);
  }, [uniqueTasks, user]);

  const activeTimerTask = activeTimer
    ? uniqueTasks.find((t) => t.id === activeTimer.taskId)
    : undefined;

  const handleStartTaskTimer = async (taskId: string, taskTitle: string) => {
    setTimerBusyTaskId(taskId);
    try {
      setNowMs(Date.now());
      await startTimer({ taskId });
      toast.success(`Timer started for "${taskTitle}"`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start timer."
      );
    } finally {
      setTimerBusyTaskId(null);
    }
  };

  const handleStopTaskTimer = async () => {
    if (!activeTimer) return;
    setTimerBusyTaskId(activeTimer.taskId);
    try {
      const stopped = await stopTimer(activeTimer.id);
      toast.success(
        `Stopped timer (${formatMinutes(stopped.durationMinutes)} logged)`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not stop timer."
      );
    } finally {
      setTimerBusyTaskId(null);
    }
  };

  const renderTaskRows = (
    items: Task[],
    openTask: (taskId: string) => void = setSelectedTaskId
  ) => (
    <div className="divide-y divide-border rounded-xl border border-border bg-card">
      {items.map((task) => {
        const status = statuses.find((s) => s.id === task.statusId);
        const list = lists.find((l) => l.id === task.listId);
        const isDone = closedStatusIds.has(task.statusId);
        const isAssignedToMe = Boolean(
          user && task.assigneeIds.includes(user.id)
        );
        const canChangeThisStatus =
          canUpdateTask &&
          (isAssignedToMe ||
            (task.assigneeIds.length === 0 &&
              Boolean(user && task.reporterId === user.id)));
        const isRunningThisTask = activeTimer?.taskId === task.id;
        const hasOtherActiveTimer = Boolean(activeTimer) && !isRunningThisTask;

        const assignees = Array.from(new Set(task.assigneeIds))
          .map((id) => members.find((m) => m.userId === id)?.user)
          .filter((u): u is NonNullable<typeof u> => Boolean(u));

        return (
          <div
            key={task.id}
            onClick={() => openTask(task.id)}
            className="flex cursor-pointer flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              {canChangeThisStatus && (
                <div onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={isDone}
                    onCheckedChange={async () => {
                      const next = isDone ? activeStatus : doneStatus;
                      if (!next) return;
                      try {
                        await updateTask(task.id, { statusId: next.id });
                        toast.success(
                          `Updated "${task.title}" to ${next.name}`
                        );
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Could not update task status."
                        );
                      }
                    }}
                    aria-label={`Toggle ${task.title}`}
                  />
                </div>
              )}
              <span
                className={cn(
                  "truncate text-sm font-medium text-foreground",
                  isDone && "line-through text-muted-foreground"
                )}
              >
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
              className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0"
              onClick={(e) => e.stopPropagation()}
            >
              {assignees.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1">
                  {assignees.slice(0, 2).map((assignee) => (
                    <Badge
                      key={`${task.id}-assignee-${assignee.id}`}
                      variant="secondary"
                      className="gap-1 py-0.5 pl-1 pr-2 text-[10.5px]"
                    >
                      <Avatar className="size-4">
                        <AvatarFallback
                          className="text-[8px] font-semibold text-white"
                          style={{
                            backgroundColor: assignee.avatarColor ?? "#6366F1",
                          }}
                        >
                          {assignee.initials}
                        </AvatarFallback>
                      </Avatar>
                      <span>{assignee.name}</span>
                    </Badge>
                  ))}
                  {assignees.length > 2 && (
                    <Badge variant="outline" className="text-[10px]">
                      +{assignees.length - 2}
                    </Badge>
                  )}
                </div>
              ) : (
                <Badge
                  variant="outline"
                  className="text-[10.5px] text-muted-foreground"
                >
                  Unassigned
                </Badge>
              )}

              {task.estimatedMinutes !== undefined &&
                task.estimatedMinutes > 0 && (
                  <Badge
                    variant="outline"
                    className="gap-1 font-mono text-[10.5px] text-muted-foreground"
                  >
                    <Clock className="size-3" />
                    <span>Est {formatMinutes(task.estimatedMinutes)}</span>
                  </Badge>
                )}

              {task.loggedMinutes > 0 && (
                <Badge
                  variant="secondary"
                  className="font-mono text-[10.5px]"
                >
                  Logged {formatMinutes(task.loggedMinutes)}
                </Badge>
              )}

              {list && (
                <Badge variant="secondary" className="text-[11px]">
                  {list.name}
                </Badge>
              )}

              {canChangeThisStatus ? (
                <Select
                  value={task.statusId}
                  onValueChange={async (nextStatusId) => {
                    try {
                      await updateTask(task.id, { statusId: nextStatusId });
                      const next = statuses.find((s) => s.id === nextStatusId);
                      toast.success(
                        `Updated "${task.title}" to ${next?.name ?? "status"}`
                      );
                    } catch (err) {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Could not update task status."
                      );
                    }
                  }}
                >
                  <SelectTrigger className="h-7 w-auto gap-1.5 px-2 text-[11px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="size-1.5 rounded-full"
                            style={{ backgroundColor: st.color }}
                          />
                          <span>{st.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                status && (
                  <Badge variant="outline" className="gap-1.5 text-[11px]">
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: status.color }}
                    />
                    <span>{status.name}</span>
                  </Badge>
                )
              )}

              <Badge variant="outline" className="font-mono text-[10.5px]">
                {task.priority}
              </Badge>

              {canTrackTime && isAssignedToMe && !isDone && (
                isRunningThisTask ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    disabled={timerBusyTaskId === task.id}
                    onClick={() => void handleStopTaskTimer()}
                    className="gap-1.5 font-mono"
                  >
                    <Square className="size-3" />
                    <span>
                      {formatElapsedClock(activeTimer.startedAt, nowMs)}
                    </span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={
                      hasOtherActiveTimer || timerBusyTaskId === task.id
                    }
                    title={
                      hasOtherActiveTimer
                        ? "Stop your active timer before starting another"
                        : "Start timer on this task"
                    }
                    onClick={() =>
                      void handleStartTaskTimer(task.id, task.title)
                    }
                    className="gap-1"
                  >
                    <Play className="size-3" />
                    <span>Start timer</span>
                  </Button>
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Tasks"
        description="Manage tasks assigned to you and track tasks you created. Click any task to open full details, change status, or run a timer."
        icon={CheckSquare}
        badge={`${assignedTasks.length} Assigned`}
        actions={
          <PermissionGuard permission="task:create" mode="hide">
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-3.5" />
              <span>New task</span>
            </Button>
          </PermissionGuard>
        }
      />

      {activeTimer && (
        <section className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Timer className="size-4 animate-pulse" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Active Timer
              </p>
              <p className="truncate text-sm font-medium text-foreground">
                {activeTimerTask
                  ? activeTimerTask.title
                  : "Working on assigned task"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 pl-11 sm:pl-0">
            <span className="font-mono text-base font-semibold tabular-nums text-foreground">
              {formatElapsedClock(activeTimer.startedAt, nowMs)}
            </span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={timerBusyTaskId === activeTimer.taskId}
              onClick={() => void handleStopTaskTimer()}
            >
              <Square className="size-3.5" />
              <span>Stop</span>
            </Button>
          </div>
        </section>
      )}

      <Tabs defaultValue="assigned">
        <TabsList>
          <TabsTrigger value="assigned">
            Assigned to Me ({assignedTasks.length})
          </TabsTrigger>
          <TabsTrigger value="created">
            Created by Me ({createdTasks.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="assigned" className="mt-4">
          {assignedTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks assigned to you"
              description="Tasks assigned to you will appear here automatically so you can update progress and start timers."
              actionLabel="Browse Spaces"
              actionHref="/spaces"
            />
          ) : (
            <TaskViewsWorkspace
              scopeKey="my-tasks-assigned"
              tasks={assignedTasks}
              statuses={statuses}
              customFields={customFields}
              members={members}
              initialView="LIST"
              canCreateTask={canCreateTask}
              renderListView={(filtered, openTask) =>
                renderTaskRows(filtered, openTask)
              }
            />
          )}
        </TabsContent>

        <TabsContent value="created" className="mt-4">
          {createdTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="You haven't created any tasks yet"
              description="Tasks you create will appear here with their current status and assignees."
            />
          ) : (
            <TaskViewsWorkspace
              scopeKey="my-tasks-created"
              tasks={createdTasks}
              statuses={statuses}
              customFields={customFields}
              members={members}
              initialView="LIST"
              canCreateTask={canCreateTask}
              renderListView={(filtered, openTask) =>
                renderTaskRows(filtered, openTask)
              }
            />
          )}
        </TabsContent>
      </Tabs>

      <TaskDetailDialog
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />

      <QuickCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultTab="task"
      />
    </div>
  );
}
