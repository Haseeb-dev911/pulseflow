"use client";

import * as React from "react";
import {
  CalendarClock,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type {
  RecurrenceEditScope,
  RecurringSeriesDetail,
  RecurringTaskSeries,
  Task,
} from "@/types";
import * as recurringTasksService from "../services/recurring-tasks-service";
import {
  formatRecurrenceSummary,
  getSeriesStatusBadgeProps,
} from "../utils/recurrence-format";
import {
  buildDefaultRecurrenceDraft,
  RecurrenceConfigForm,
  type RecurrenceConfigDraft,
} from "./recurrence-config-form";
import { RecurrenceEditScopeDialog } from "./recurrence-edit-scope-dialog";

export interface TaskRecurrencePanelProps {
  task: Task;
  onSelectOccurrenceTask?: (taskId: string) => void;
}

function seriesToDraft(series: RecurringTaskSeries): RecurrenceConfigDraft {
  return {
    frequency: series.schedule.frequency,
    customUnit: series.schedule.customUnit ?? "DAYS",
    interval: series.schedule.interval,
    weekdays: series.schedule.weekdays ?? [],
    monthlyMode: series.schedule.monthlyMode ?? "DAY_OF_MONTH",
    daysOfMonth: series.schedule.daysOfMonth ?? [],
    yearlyMonth: series.schedule.yearlyMonth ?? 1,
    yearlyDay: series.schedule.yearlyDay ?? 1,
    startDateYmd: series.schedule.startDate.slice(0, 10),
    timezone: series.schedule.timezone || "UTC",
    endType: series.schedule.endType ?? "NEVER",
    endDateYmd: series.schedule.endDate
      ? series.schedule.endDate.slice(0, 10)
      : "",
    maxOccurrences: series.schedule.maxOccurrences ?? 10,
    strategy: series.generation.strategy ?? "ON_SCHEDULE",
    daysBeforeDue: series.generation.daysBeforeDue ?? 2,
    copySubtasks: series.template.copySubtasks ?? true,
  };
}

function draftToScheduleAndGeneration(draft: RecurrenceConfigDraft) {
  return {
    schedule: {
      frequency: draft.frequency,
      ...(draft.frequency === "CUSTOM" ? { customUnit: draft.customUnit } : {}),
      interval: draft.interval,
      weekdays: draft.weekdays,
      monthlyMode: draft.monthlyMode,
      daysOfMonth: draft.daysOfMonth,
      ...(draft.frequency === "YEARLY"
        ? { yearlyMonth: draft.yearlyMonth, yearlyDay: draft.yearlyDay }
        : {}),
      startDate: new Date(
        `${draft.startDateYmd || new Date().toISOString().slice(0, 10)}T17:00:00.000Z`
      ).toISOString(),
      timezone: draft.timezone || "UTC",
      endType: draft.endType,
      ...(draft.endType === "END_DATE" && draft.endDateYmd
        ? { endDate: new Date(`${draft.endDateYmd}T23:59:59.000Z`).toISOString() }
        : {}),
      ...(draft.endType === "AFTER_OCCURRENCES"
        ? { maxOccurrences: draft.maxOccurrences }
        : {}),
    },
    generation: {
      strategy: draft.strategy,
      ...(draft.strategy === "BEFORE_DUE_DATE"
        ? { daysBeforeDue: draft.daysBeforeDue }
        : {}),
    },
  };
}

export function TaskRecurrencePanel({
  task,
  onSelectOccurrenceTask,
}: TaskRecurrencePanelProps) {
  const user = useAuthStore((s) => s.user);
  const { role, can } = usePermissionCheck();
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const recurringSeriesList = useWorkspaceStore((s) => s.recurringSeries);
  const statuses = useWorkspaceStore((s) => s.statuses);
  const createRecurringSeries = useWorkspaceStore(
    (s) => s.createRecurringSeries
  );
  const updateRecurringSeries = useWorkspaceStore(
    (s) => s.updateRecurringSeries
  );
  const pauseRecurringSeries = useWorkspaceStore((s) => s.pauseRecurringSeries);
  const resumeRecurringSeries = useWorkspaceStore(
    (s) => s.resumeRecurringSeries
  );
  const stopRecurringSeries = useWorkspaceStore((s) => s.stopRecurringSeries);
  const generateRecurringOccurrence = useWorkspaceStore(
    (s) => s.generateRecurringOccurrence
  );
  const deleteRecurringSeries = useWorkspaceStore(
    (s) => s.deleteRecurringSeries
  );

  const series = React.useMemo(
    () =>
      task.recurrenceSeriesId
        ? recurringSeriesList.find((s) => s.id === task.recurrenceSeriesId) ??
          null
        : null,
    [task.recurrenceSeriesId, recurringSeriesList]
  );

  const isOwner = role === "OWNER";
  const isTaskCreator = Boolean(user && task.reporterId === user.id);
  const isSeriesCreator = Boolean(user && series?.createdById === user.id);
  const canCreateRecurrence =
    can("task:create") && (isTaskCreator || isOwner) && !task.recurrenceSeriesId;
  const canManageSeries =
    can("task:update") && (isSeriesCreator || isOwner) && Boolean(series);
  const canDeleteSeries =
    can("task:delete") && (isSeriesCreator || isOwner) && Boolean(series);

  const [detailState, setDetailState] = React.useState<{
    seriesId: string;
    data: RecurringSeriesDetail | null;
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [configOpen, setConfigOpen] = React.useState(false);
  const [scopeOpen, setScopeOpen] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [draft, setDraft] = React.useState<RecurrenceConfigDraft>(() =>
    buildDefaultRecurrenceDraft(task.dueDate?.slice(0, 10), user?.timezone)
  );

  const detail =
    task.recurrenceSeriesId && detailState?.seriesId === task.recurrenceSeriesId
      ? detailState.data
      : null;

  const refreshDetail = React.useCallback(async () => {
    const sid = task.recurrenceSeriesId;
    if (!activeWorkspaceId || !sid) return;
    setLoadingDetail(true);
    try {
      const res = await recurringTasksService.getRecurringSeriesDetail(
        activeWorkspaceId,
        sid
      );
      setDetailState({ seriesId: sid, data: res });
    } catch {
      setDetailState({ seriesId: sid, data: null });
    } finally {
      setLoadingDetail(false);
    }
  }, [activeWorkspaceId, task.recurrenceSeriesId]);

  React.useEffect(() => {
    const sid = task.recurrenceSeriesId;
    if (!activeWorkspaceId || !sid) return;
    let cancelled = false;
    void recurringTasksService
      .getRecurringSeriesDetail(activeWorkspaceId, sid)
      .then((res) => {
        if (!cancelled) {
          setDetailState({ seriesId: sid, data: res });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetailState({ seriesId: sid, data: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeWorkspaceId,
    task.recurrenceSeriesId,
    series?.seriesVersion,
    series?.generatedCount,
  ]);

  const handleOpenConfigure = () => {
    if (series) {
      setDraft(seriesToDraft(series));
    } else {
      setDraft(
        buildDefaultRecurrenceDraft(task.dueDate?.slice(0, 10), user?.timezone)
      );
    }
    setConfigOpen(true);
  };

  const handleCreateForExistingTask = async () => {
    if (!activeWorkspaceId || !canCreateRecurrence) return;
    setBusy(true);
    try {
      const { schedule, generation } = draftToScheduleAndGeneration(draft);
      await createRecurringSeries({
        listId: task.listId,
        spaceId: task.spaceId,
        folderId: task.folderId ?? null,
        sourceTaskId: task.id,
        createInitialOccurrence: false,
        template: {
          title: task.title,
          description: task.description,
          statusId: task.statusId,
          priority: task.priority,
          assigneeIds: task.assigneeIds,
          tags: task.tags,
          estimatedMinutes: task.estimatedMinutes ?? null,
          storyPoints: task.storyPoints ?? null,
          customFieldValues: task.customFieldValues,
          copySubtasks: draft.copySubtasks,
        },
        schedule,
        generation,
      });
      toast.success("Task is now recurring");
      setConfigOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not enable recurrence."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSeriesEditScope = async (scope: RecurrenceEditScope) => {
    if (!series || !canManageSeries) return;
    setBusy(true);
    try {
      const { schedule, generation } = draftToScheduleAndGeneration(draft);
      await updateRecurringSeries(series.id, {
        editScope: scope,
        targetTaskId: task.id,
        template: {
          copySubtasks: draft.copySubtasks,
        },
        schedule,
        generation,
      });
      toast.success("Recurring schedule updated");
      setScopeOpen(false);
      setConfigOpen(false);
      await refreshDetail();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update series."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStatusControl = async (
    action: "pause" | "resume" | "stop" | "generate"
  ) => {
    if (!series) return;
    setBusy(true);
    try {
      if (action === "pause") {
        await pauseRecurringSeries(series.id);
        toast.success("Recurrence paused");
      } else if (action === "resume") {
        await resumeRecurringSeries(series.id);
        toast.success("Recurrence resumed");
      } else if (action === "stop") {
        await stopRecurringSeries(series.id);
        toast.success("Recurrence stopped");
      } else {
        const res = await generateRecurringOccurrence(series.id);
        if (res.created && res.task) {
          toast.success(`Generated ${res.task.key}: "${res.task.title}"`);
        } else {
          toast.info("Series has reached its end condition");
        }
      }
      await refreshDetail();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Action could not be completed."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSeries = async (deleteOccurrences: boolean) => {
    if (!series || !canDeleteSeries) return;
    setBusy(true);
    try {
      await deleteRecurringSeries(series.id, deleteOccurrences);
      toast.success(
        deleteOccurrences
          ? "Deleted recurring series and its occurrences"
          : "Removed recurrence schedule (tasks kept)"
      );
      setDeleteDialogOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete series."
      );
    } finally {
      setBusy(false);
    }
  };

  const activeSeries = detail?.series ?? series;
  const closedStatusIds = React.useMemo(
    () =>
      new Set(
        statuses
          .filter((s) => s.category === "DONE" || s.category === "CLOSED")
          .map((s) => s.id)
      ),
    [statuses]
  );

  // Non-recurring task view
  if (!task.recurrenceSeriesId) {
    if (!canCreateRecurrence) return null;
    return (
      <div className="space-y-2 rounded-xl border border-dashed border-border p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Repeat className="size-3.5" />
            <span>Make this task repeat automatically on schedule or completion</span>
          </div>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleOpenConfigure}
            className="gap-1.5"
          >
            <Repeat className="size-3" />
            <span>Set repeat</span>
          </Button>
        </div>

        <Dialog open={configOpen} onOpenChange={setConfigOpen}>
          <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Repeat className="size-4 text-primary" />
                <span>Configure Recurring Task</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Turn &ldquo;{task.title}&rdquo; into a recurring series.
              </DialogDescription>
            </DialogHeader>

            <RecurrenceConfigForm
              value={draft}
              onChange={setDraft}
              disabled={busy}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setConfigOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void handleCreateForExistingTask()}
              >
                {busy ? "Saving..." : "Enable Recurrence"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  const statusMeta = activeSeries
    ? getSeriesStatusBadgeProps(activeSeries.status)
    : null;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/15 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Repeat className="size-3.5 text-primary" />
            <span className="text-xs font-semibold text-foreground">
              Recurring Series
            </span>
            {task.recurrenceOccurrenceNumber !== undefined && (
              <Badge variant="outline" className="font-mono text-[10px]">
                Occurrence #{task.recurrenceOccurrenceNumber}
              </Badge>
            )}
            {statusMeta && (
              <Badge
                variant="outline"
                className={cn("text-[10px]", statusMeta.className)}
              >
                {statusMeta.label}
              </Badge>
            )}
            {task.isRecurrenceDetached && (
              <Badge variant="secondary" className="text-[10px]">
                Customized occurrence
              </Badge>
            )}
          </div>

          {activeSeries && (
            <p className="text-xs text-muted-foreground">
              {formatRecurrenceSummary(
                activeSeries.schedule,
                activeSeries.generation
              )}
              {activeSeries.nextDueDate
                ? ` · Next: ${new Date(activeSeries.nextDueDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                : ""}
            </p>
          )}
        </div>

        {/* Series Controls (gated cleanly by creator/owner RBAC) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {canManageSeries && activeSeries && (
            <>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={busy}
                onClick={handleOpenConfigure}
              >
                Edit repeat
              </Button>
              {activeSeries.status === "ACTIVE" && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleStatusControl("pause")}
                  className="gap-1"
                >
                  <Pause className="size-3" />
                  <span>Pause</span>
                </Button>
              )}
              {activeSeries.status === "PAUSED" && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleStatusControl("resume")}
                  className="gap-1"
                >
                  <Play className="size-3" />
                  <span>Resume</span>
                </Button>
              )}
              {(activeSeries.status === "ACTIVE" ||
                activeSeries.status === "PAUSED") && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleStatusControl("stop")}
                  className="gap-1"
                >
                  <Square className="size-3" />
                  <span>Stop</span>
                </Button>
              )}
              {activeSeries.status === "ACTIVE" && can("task:create") && (
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void handleStatusControl("generate")}
                  className="gap-1"
                >
                  <Plus className="size-3" />
                  <span>Next now</span>
                </Button>
              )}
            </>
          )}
          {canDeleteSeries && activeSeries && (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={busy}
              aria-label="Delete recurring series"
              onClick={() => setDeleteDialogOpen(true)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Previous Occurrences & Upcoming Preview Tabs */}
      {detail && (
        <Tabs defaultValue="occurrences" className="w-full">
          <TabsList className="h-7 bg-muted/60 p-0.5">
            <TabsTrigger value="occurrences" className="h-6 px-2.5 text-[11px]">
              Occurrences ({detail.occurrences.length})
            </TabsTrigger>
            <TabsTrigger value="upcoming" className="h-6 px-2.5 text-[11px]">
              Upcoming ({detail.upcomingDates.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="occurrences" className="mt-2 space-y-1.5">
            {loadingDetail ? (
              <p className="text-[11px] text-muted-foreground">Loading...</p>
            ) : detail.occurrences.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No occurrences generated yet.
              </p>
            ) : (
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {detail.occurrences.map((occ) => {
                  const st = statuses.find((s) => s.id === occ.statusId);
                  const isDone = closedStatusIds.has(occ.statusId);
                  const isCurrent = occ.id === task.id;
                  return (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() => {
                        if (!isCurrent) onSelectOccurrenceTask?.(occ.id);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] transition-colors",
                        isCurrent
                          ? "border-primary/40 bg-primary/10"
                          : "border-border/70 bg-card hover:bg-muted/40"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <CheckCircle2
                          className={cn(
                            "size-3.5 shrink-0",
                            isDone
                              ? "text-emerald-500"
                              : "text-muted-foreground/50"
                          )}
                        />
                        <span className="font-mono text-[10.5px] text-muted-foreground">
                          #{occ.recurrenceOccurrenceNumber ?? "?"}
                        </span>
                        <span className="truncate font-medium text-foreground">
                          {occ.title}
                        </span>
                        {occ.isRecurrenceDetached && (
                          <Badge variant="outline" className="h-4 px-1 text-[9px]">
                            Edited
                          </Badge>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {occ.dueDate && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {new Date(occ.dueDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        )}
                        {st && (
                          <Badge variant="outline" className="h-4 px-1.5 text-[9.5px]">
                            {st.name}
                          </Badge>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="upcoming" className="mt-2 space-y-1.5">
            {detail.upcomingDates.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No upcoming occurrences scheduled ({activeSeries?.status.toLowerCase()}).
              </p>
            ) : (
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {detail.upcomingDates.map((u) => (
                  <div
                    key={u.occurrenceNumber}
                    className="flex items-center justify-between rounded-lg border border-dashed border-border/80 bg-card/60 px-2.5 py-1.5 text-[11.5px]"
                  >
                    <div className="flex items-center gap-2">
                      <CalendarClock className="size-3.5 text-primary/80" />
                      <span className="font-mono text-[10.5px] text-muted-foreground">
                        #{u.occurrenceNumber}
                      </span>
                      <span className="text-foreground">
                        Due{" "}
                        {new Date(u.dueDate).toLocaleDateString("en-US", {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    {u.triggerAt && (
                      <span className="text-[10px] text-muted-foreground">
                        Creates{" "}
                        {new Date(u.triggerAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      {/* Edit Repeat Modal */}
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Repeat className="size-4 text-primary" />
              <span>Edit Recurring Schedule</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Adjust cadence, generation timing, timezone, or end conditions.
            </DialogDescription>
          </DialogHeader>

          <RecurrenceConfigForm
            value={draft}
            onChange={setDraft}
            disabled={busy}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setConfigOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => setScopeOpen(true)}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3-option Edit Scope Choice */}
      <RecurrenceEditScopeDialog
        open={scopeOpen}
        onOpenChange={setScopeOpen}
        allowThisOnly={false}
        busy={busy}
        title="Apply schedule changes"
        description="Choose whether updated series settings apply from this occurrence forward or across all non-customized occurrences."
        onConfirm={handleConfirmSeriesEditScope}
      />

      {/* Delete Series Confirmation */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Delete recurring schedule?
            </DialogTitle>
            <DialogDescription className="text-xs">
              You can remove only the recurring schedule (keeping generated tasks)
              or delete the series along with all its occurrence tasks.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleDeleteSeries(false)}
            >
              Stop &amp; keep tasks
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => void handleDeleteSeries(true)}
            >
              Delete series &amp; tasks
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
