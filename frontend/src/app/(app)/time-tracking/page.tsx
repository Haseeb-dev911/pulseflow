"use client";

import * as React from "react";
import { Clock, Play, Plus, Square, Timer, Trash2, Users } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { ROLE_LABELS, usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Role, TimeEntry } from "@/types";

function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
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

function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function TimeTrackingPage() {
  const user = useAuthStore((state) => state.user);
  const { role, can } = usePermissionCheck();
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const tasks = useWorkspaceStore((state) => state.tasks);
  const members = useWorkspaceStore((state) => state.members);
  const timeEntries = useWorkspaceStore((state) => state.timeEntries);
  const activeTimer = useWorkspaceStore((state) => state.activeTimer);
  const teamWorkload = useWorkspaceStore((state) => state.teamWorkload);

  const fetchTimeEntries = useWorkspaceStore((state) => state.fetchTimeEntries);
  const fetchActiveTimer = useWorkspaceStore((state) => state.fetchActiveTimer);
  const fetchTeamWorkload = useWorkspaceStore(
    (state) => state.fetchTeamWorkload
  );
  const startTimer = useWorkspaceStore((state) => state.startTimer);
  const stopTimer = useWorkspaceStore((state) => state.stopTimer);
  const createManualTimeEntry = useWorkspaceStore(
    (state) => state.createManualTimeEntry
  );
  const deleteTimeEntry = useWorkspaceStore((state) => state.deleteTimeEntry);

  const canTrackTime = can("time:track");
  const isOwner = role === "OWNER";

  const activeTasks = React.useMemo(
    () => tasks.filter((t) => !t.isArchived),
    [tasks]
  );

  // Only tasks assigned to the current user can have a timer started
  const assignedActiveTasks = React.useMemo(
    () =>
      user
        ? activeTasks.filter((t) => t.assigneeIds.includes(user.id))
        : [],
    [activeTasks, user]
  );

  // Live ticker for running timer
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!activeTimer) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  // Fetch entries, active timer, and read-only team workload for everyone with time tracking access
  React.useEffect(() => {
    if (!canTrackTime || !activeWorkspaceId) return;
    void Promise.all([
      fetchTimeEntries(undefined, activeWorkspaceId),
      fetchActiveTimer(activeWorkspaceId),
      fetchTeamWorkload(activeWorkspaceId),
    ]).catch(() => undefined);
  }, [
    canTrackTime,
    activeWorkspaceId,
    fetchTimeEntries,
    fetchActiveTimer,
    fetchTeamWorkload,
  ]);

  // Start Timer Dialog State
  const [startOpen, setStartOpen] = React.useState(false);
  const [startTaskId, setStartTaskId] = React.useState("");
  const [startDescription, setStartDescription] = React.useState("");
  const [startBillable, setStartBillable] = React.useState(true);
  const [isStarting, setIsStarting] = React.useState(false);
  const [isStopping, setIsStopping] = React.useState(false);

  // Manual Log Time Dialog State
  const [manualOpen, setManualOpen] = React.useState(false);
  const [manualTaskId, setManualTaskId] = React.useState("");
  const [manualDescription, setManualDescription] = React.useState("");
  const [manualMode, setManualMode] = React.useState<"duration" | "range">(
    "duration"
  );
  const [manualDuration, setManualDuration] = React.useState("30");
  const [manualStartTime, setManualStartTime] = React.useState("");
  const [manualEndTime, setManualEndTime] = React.useState("");
  const [manualBillable, setManualBillable] = React.useState(true);
  const [isLoggingManual, setIsLoggingManual] = React.useState(false);

  // Delete entry state
  const [deletingEntryId, setDeletingEntryId] = React.useState<string | null>(
    null
  );

  const openStartDialog = () => {
    if (activeTimer) {
      toast.error("Stop your active timer before starting another one.");
      return;
    }
    if (assignedActiveTasks.length === 0) {
      toast.error("No tasks are assigned to you yet.");
      return;
    }
    setStartTaskId(assignedActiveTasks[0]?.id ?? "");
    setStartDescription("");
    setStartBillable(true);
    setStartOpen(true);
  };

  const openManualDialog = () => {
    const manualPool =
      assignedActiveTasks.length > 0 ? assignedActiveTasks : activeTasks;
    const end = new Date();
    const start = new Date(end.getTime() - 30 * 60 * 1000);
    setManualTaskId(manualPool[0]?.id ?? "");
    setManualDescription("");
    setManualMode("duration");
    setManualDuration("30");
    setManualStartTime(toLocalDatetimeInputValue(start));
    setManualEndTime(toLocalDatetimeInputValue(end));
    setManualBillable(true);
    setManualOpen(true);
  };

  const handleStartTimer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTimer) {
      toast.error("An active timer is already running.");
      return;
    }
    if (!startTaskId) {
      toast.error("Please select a task.");
      return;
    }

    setIsStarting(true);
    try {
      setNowMs(Date.now());
      await startTimer({
        taskId: startTaskId,
        description: startDescription.trim() || undefined,
        billable: startBillable,
      });
      toast.success("Timer started");
      setStartOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to start timer."
      );
    } finally {
      setIsStarting(false);
    }
  };

  const handleStopTimer = async () => {
    if (!activeTimer) return;
    setIsStopping(true);
    try {
      const stopped = await stopTimer(activeTimer.id);
      toast.success(
        `Stopped timer (${formatDuration(stopped.durationMinutes)} logged)`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to stop timer.");
    } finally {
      setIsStopping(false);
    }
  };

  const handleCreateManualEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTaskId) {
      toast.error("Please select a task.");
      return;
    }

    setIsLoggingManual(true);
    try {
      if (manualMode === "duration") {
        const mins = Number.parseInt(manualDuration, 10);
        if (!Number.isFinite(mins) || mins < 1 || mins > 10080) {
          toast.error("Enter a valid duration between 1 and 10,080 minutes.");
          setIsLoggingManual(false);
          return;
        }
        await createManualTimeEntry({
          taskId: manualTaskId,
          description: manualDescription.trim() || undefined,
          durationMinutes: mins,
          billable: manualBillable,
        });
      } else {
        const startDate = new Date(manualStartTime);
        const endDate = new Date(manualEndTime);
        if (
          Number.isNaN(startDate.getTime()) ||
          Number.isNaN(endDate.getTime()) ||
          endDate <= startDate
        ) {
          toast.error("End time must be after start time.");
          setIsLoggingManual(false);
          return;
        }
        await createManualTimeEntry({
          taskId: manualTaskId,
          description: manualDescription.trim() || undefined,
          startedAt: startDate.toISOString(),
          endedAt: endDate.toISOString(),
          billable: manualBillable,
        });
      }
      toast.success("Time entry logged");
      setManualOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to log time entry."
      );
    } finally {
      setIsLoggingManual(false);
    }
  };

  const handleDeleteEntry = async (entry: TimeEntry) => {
    setDeletingEntryId(entry.id);
    try {
      await deleteTimeEntry(entry.id);
      toast.success("Time entry deleted");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete time entry."
      );
    } finally {
      setDeletingEntryId(null);
    }
  };

  const totalMinutes = React.useMemo(
    () => timeEntries.reduce((sum, item) => sum + item.durationMinutes, 0),
    [timeEntries]
  );

  if (!canTrackTime) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Time Tracking"
          description="Personal and team time logs across tasks and sprints."
          icon={Clock}
          badge="Timesheets"
        />
        <EmptyState
          icon={Clock}
          title="Time tracking requires Member access or higher"
          description="Guest accounts do not have permission to view or log workspace time entries."
          actionLabel="Return to Home"
          actionHref="/home"
        />
      </div>
    );
  }

  const activeTimerTask = activeTimer
    ? tasks.find((t) => t.id === activeTimer.taskId)
    : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Time Tracking"
        description="Track live task timers and review how team members spend time across tasks."
        icon={Clock}
        badge="Timesheets"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activeTasks.length === 0}
              onClick={openManualDialog}
            >
              <Plus className="size-3.5" />
              <span>Log time</span>
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={
                Boolean(activeTimer) || assignedActiveTasks.length === 0
              }
              title={
                activeTimer
                  ? "Stop the running timer before starting another"
                  : assignedActiveTasks.length === 0
                    ? "Only tasks assigned to you can have a timer started"
                    : "Start timer on one of your assigned tasks"
              }
              onClick={openStartDialog}
            >
              <Play className="size-3.5" />
              <span>Start timer</span>
            </Button>
          </div>
        }
      />

      {/* Live Active Timer Banner */}
      {activeTimer && (
        <section className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Timer className="size-4 animate-pulse" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Timer running
                </span>
                {activeTimerTask && (
                  <Badge variant="outline" className="text-[10.5px]">
                    {activeTimerTask.title}
                  </Badge>
                )}
                <Badge
                  variant={activeTimer.billable ? "secondary" : "outline"}
                  className="text-[10.5px]"
                >
                  {activeTimer.billable ? "Billable" : "Internal"}
                </Badge>
              </div>
              <p className="truncate text-sm font-medium text-foreground">
                {activeTimer.description || "Working on task"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 pl-12 sm:pl-0">
            <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
              {formatElapsedClock(activeTimer.startedAt, nowMs)}
            </span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isStopping}
              onClick={handleStopTimer}
            >
              <Square className="size-3.5" />
              <span>{isStopping ? "Stopping..." : "Stop timer"}</span>
            </Button>
          </div>
        </section>
      )}

      {/* Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-xl font-semibold">
            {formatDuration(totalMinutes)}
          </div>
          <div className="text-xs text-muted-foreground">Total logged</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-xl font-semibold">
            {timeEntries.length}
          </div>
          <div className="text-xs text-muted-foreground">Entries in scope</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-xl font-semibold">
            {timeEntries.filter((e) => e.billable).length}
          </div>
          <div className="text-xs text-muted-foreground">Billable entries</div>
        </div>
      </div>

      {/* Time Logs & Team Workload */}
      <Tabs defaultValue="entries">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="entries">
              Time Logs ({timeEntries.length})
            </TabsTrigger>
            <TabsTrigger value="workload">
              <Users className="mr-1.5 size-3.5" />
              Team Workload ({teamWorkload?.members.length ?? members.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="entries" className="mt-4">
          {timeEntries.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No time entries recorded yet"
              description="Start a live timer on an assigned task or log manual hours."
              actionLabel={activeTasks.length > 0 ? "Log time" : undefined}
              onAction={activeTasks.length > 0 ? openManualDialog : undefined}
            />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-card">
              {timeEntries.map((entry) => {
                const member = members.find((m) => m.userId === entry.userId)?.user;
                const task = tasks.find((t) => t.id === entry.taskId);
                const isRunning = !entry.endedAt;
                const canDelete = isOwner;
                const isDeleting = deletingEntryId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-7 shrink-0">
                        <AvatarFallback
                          className="text-[10.5px] font-semibold text-white"
                          style={{
                            backgroundColor: member?.avatarColor ?? "#6366F1",
                          }}
                        >
                          {member?.initials ?? "PF"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-foreground">
                            {entry.description || task?.title || "Time entry"}
                          </p>
                          {task && entry.description && (
                            <span className="truncate text-xs text-primary">
                              · {task.title}
                            </span>
                          )}
                          {isRunning && (
                            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px]">
                              Running
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {member?.name ?? "Member"} ·{" "}
                          {new Date(entry.startedAt).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-10 sm:pl-0">
                      <Badge variant={entry.billable ? "secondary" : "outline"}>
                        {entry.billable ? "Billable" : "Internal"}
                      </Badge>
                      <span className="min-w-14 text-right font-mono text-xs font-semibold text-foreground">
                        {isRunning
                          ? formatElapsedClock(entry.startedAt, nowMs)
                          : formatDuration(entry.durationMinutes)}
                      </span>
                      {canDelete && !isRunning && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={isDeleting}
                          aria-label="Delete time entry"
                          onClick={() => handleDeleteEntry(entry)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="workload" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3">
            <div className="text-xs text-muted-foreground">
              Read-only breakdown of who is spending time on each task across the workspace.
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() =>
                activeWorkspaceId &&
                void fetchTeamWorkload(activeWorkspaceId)
              }
            >
              Refresh workload
            </Button>
          </div>

          {!teamWorkload || teamWorkload.members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No workload data yet"
              description="Assign tasks with optional time estimates to see member capacity and logged time."
            />
          ) : (
            <div className="space-y-3">
              {teamWorkload.members.map((row) => {
                const pct =
                  row.totalEstimatedMinutes > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (row.totalLoggedMinutes /
                            row.totalEstimatedMinutes) *
                            100
                        )
                      )
                    : 0;

                return (
                  <div
                    key={row.userId}
                    className="rounded-xl border border-border bg-card p-4 space-y-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-9 shrink-0">
                          <AvatarFallback
                            className="text-xs font-semibold text-white"
                            style={{
                              backgroundColor:
                                row.user?.avatarColor ?? "#6366F1",
                            }}
                          >
                            {row.user?.initials ?? "PF"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-foreground">
                              {row.user?.name ?? "Workspace Member"}
                            </span>
                            <Badge
                              variant="outline"
                              className="font-mono text-[10px]"
                            >
                              {ROLE_LABELS[row.role as Role] ?? row.role}
                            </Badge>
                            {row.activeTimer && (
                              <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] gap-1">
                                <Timer className="size-3 animate-pulse" />
                                <span>
                                  Active: {row.activeTimer.taskTitle}
                                </span>
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.user?.email ?? ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <div>
                          <div className="font-mono font-semibold text-foreground">
                            {row.openTaskCount} open / {row.completedTaskCount} done
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Assigned tasks
                          </div>
                        </div>
                        <div>
                          <div className="font-mono font-semibold text-foreground">
                            {formatDuration(row.totalEstimatedMinutes)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Estimated
                          </div>
                        </div>
                        <div>
                          <div className="font-mono font-semibold text-primary">
                            {formatDuration(row.totalLoggedMinutes)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Logged
                          </div>
                        </div>
                      </div>
                    </div>

                    {row.totalEstimatedMinutes > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Logged vs Estimate</span>
                          <span className="font-mono">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {row.tasks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {row.tasks.map((t) => (
                          <Badge
                            key={t.id}
                            variant={t.isDone ? "secondary" : "outline"}
                            className="gap-1.5 text-[11px] font-normal"
                          >
                            <span className="max-w-[200px] truncate">
                              {t.title}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              ({formatDuration(t.loggedMinutes)}
                              {t.estimatedMinutes > 0
                                ? ` / ${formatDuration(t.estimatedMinutes)}`
                                : ""}
                              )
                            </span>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Start Timer Modal */}
      <Dialog open={startOpen} onOpenChange={setStartOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Start timer</DialogTitle>
            <DialogDescription>
              Select a workspace task to begin tracking elapsed time.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStartTimer} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Assigned Task</Label>
              <Select value={startTaskId} onValueChange={setStartTaskId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select an assigned task" />
                </SelectTrigger>
                <SelectContent>
                  {assignedActiveTasks.map((task) => (
                    <SelectItem key={task.id} value={task.id}>
                      {task.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="start-timer-desc">Description (optional)</Label>
              <Input
                id="start-timer-desc"
                placeholder="What are you working on?"
                value={startDescription}
                onChange={(e) => setStartDescription(e.target.value)}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <Checkbox
                checked={startBillable}
                onCheckedChange={(checked) =>
                  setStartBillable(Boolean(checked))
                }
              />
              <span>Billable time</span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStartOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isStarting || !startTaskId}>
                {isStarting ? "Starting..." : "Start timer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Manual Time Modal */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log time</DialogTitle>
            <DialogDescription>
              Record completed work manually by duration or start/end time.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateManualEntry} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Task</Label>
              <Select value={manualTaskId} onValueChange={setManualTaskId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a task" />
                </SelectTrigger>
                <SelectContent>
                  {activeTasks.map((task) => (
                    <SelectItem key={task.id} value={task.id}>
                      {task.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-desc">Description (optional)</Label>
              <Input
                id="manual-desc"
                placeholder="Summary of work completed"
                value={manualDescription}
                onChange={(e) => setManualDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Entry method</Label>
                <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setManualMode("duration")}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
                      manualMode === "duration"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Duration
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualMode("range")}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
                      manualMode === "range"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Start / End
                  </button>
                </div>
              </div>

              {manualMode === "duration" ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      id="manual-duration"
                      type="number"
                      min={1}
                      max={10080}
                      value={manualDuration}
                      onChange={(e) => setManualDuration(e.target.value)}
                      required
                    />
                    <span className="shrink-0 text-xs text-muted-foreground">
                      minutes
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: "15m", value: "15" },
                      { label: "30m", value: "30" },
                      { label: "1h", value: "60" },
                      { label: "2h", value: "120" },
                    ].map((preset) => (
                      <Button
                        key={preset.value}
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => setManualDuration(preset.value)}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="manual-start" className="text-xs">
                      Started at
                    </Label>
                    <Input
                      id="manual-start"
                      type="datetime-local"
                      value={manualStartTime}
                      onChange={(e) => setManualStartTime(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="manual-end" className="text-xs">
                      Ended at
                    </Label>
                    <Input
                      id="manual-end"
                      type="datetime-local"
                      value={manualEndTime}
                      onChange={(e) => setManualEndTime(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <Checkbox
                checked={manualBillable}
                onCheckedChange={(checked) =>
                  setManualBillable(Boolean(checked))
                }
              />
              <span>Billable time</span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isLoggingManual || !manualTaskId}>
                {isLoggingManual ? "Saving..." : "Log time"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
