"use client";

import * as React from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  isToday,
  startOfDay,
  subDays,
} from "date-fns";
import {
  AlertTriangle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  GanttChart,
  GitBranch,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { CustomStatus, Task, WorkspaceMember } from "@/types";
import {
  canUserEditTaskFields,
  getDependencyScheduleConflicts,
  resolveTaskAssignees,
} from "../utils/task-view-utils";

export type TimelineZoom = "day" | "week" | "month";

const ZOOM_CONFIG: Record<
  TimelineZoom,
  { dayWidthPx: number; spanDays: number; stepDays: number }
> = {
  day: { dayWidthPx: 44, spanDays: 35, stepDays: 7 },
  week: { dayWidthPx: 22, spanDays: 84, stepDays: 14 },
  month: { dayWidthPx: 10, spanDays: 180, stepDays: 30 },
};

const ROW_HEIGHT = 46;

export interface TimelineGanttViewProps {
  tasks: readonly Task[];
  statuses: readonly CustomStatus[];
  members: readonly WorkspaceMember[];
  canCreateTask: boolean;
  onOpenTask: (taskId: string) => void;
  onQuickCreateWithDates: (startYmd: string, dueYmd: string) => void;
}

interface ActiveDragState {
  taskId: string;
  mode: "move" | "resize-start" | "resize-end";
  startClientX: number;
  origStart: Date;
  origEnd: Date;
  deltaDays: number;
}

function resolveBarSpan(task: Task): { start: Date; end: Date } | null {
  const startRaw = task.startDate ? startOfDay(new Date(task.startDate)) : null;
  const dueRaw = task.dueDate ? startOfDay(new Date(task.dueDate)) : null;

  if (startRaw && dueRaw) {
    return startRaw <= dueRaw
      ? { start: startRaw, end: dueRaw }
      : { start: dueRaw, end: startRaw };
  }
  if (dueRaw) return { start: dueRaw, end: dueRaw };
  if (startRaw) return { start: startRaw, end: startRaw };
  return null;
}

export function TimelineGanttView({
  tasks,
  statuses,
  members,
  canCreateTask,
  onOpenTask,
  onQuickCreateWithDates,
}: TimelineGanttViewProps) {
  const user = useAuthStore((state) => state.user);
  const { role, can } = usePermissionCheck();
  const updateTask = useWorkspaceStore((state) => state.updateTask);

  const isOwner = role === "OWNER";
  const canUpdateTask = can("task:update");

  const [zoom, setZoom] = React.useState<TimelineZoom>("day");
  const [anchorDate, setAnchorDate] = React.useState<Date>(() =>
    subDays(startOfDay(new Date()), 5)
  );
  const [dragState, setDragState] = React.useState<ActiveDragState | null>(
    null
  );
  const [optimisticSpans, setOptimisticSpans] = React.useState<
    Record<string, { startDate: string; dueDate: string }>
  >({});

  const config = ZOOM_CONFIG[zoom];
  const timelineDays = React.useMemo(
    () =>
      eachDayOfInterval({
        start: anchorDate,
        end: addDays(anchorDate, config.spanDays - 1),
      }),
    [anchorDate, config.spanDays]
  );

  const effectiveTasks = React.useMemo(
    () =>
      tasks.map((t) => {
        const opt = optimisticSpans[t.id];
        return opt ? { ...t, ...opt } : t;
      }),
    [tasks, optimisticSpans]
  );

  const { scheduledTasks, unscheduledTasks } = React.useMemo(() => {
    const scheduled: Task[] = [];
    const unscheduled: Task[] = [];
    for (const t of effectiveTasks) {
      if (t.startDate || t.dueDate) {
        scheduled.push(t);
      } else {
        unscheduled.push(t);
      }
    }
    scheduled.sort((a, b) => {
      const aSpan = resolveBarSpan(a);
      const bSpan = resolveBarSpan(b);
      if (!aSpan || !bSpan) return 0;
      return aSpan.start.getTime() - bSpan.start.getTime();
    });
    return { scheduledTasks: scheduled, unscheduledTasks: unscheduled };
  }, [effectiveTasks]);

  const taskMap = React.useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of effectiveTasks) {
      map.set(t.id, t);
    }
    return map;
  }, [effectiveTasks]);

  const getDisplayedSpan = React.useCallback(
    (task: Task): { start: Date; end: Date } | null => {
      const base = resolveBarSpan(task);
      if (!base) return null;
      if (dragState && dragState.taskId === task.id) {
        if (dragState.mode === "move") {
          return {
            start: addDays(dragState.origStart, dragState.deltaDays),
            end: addDays(dragState.origEnd, dragState.deltaDays),
          };
        }
        if (dragState.mode === "resize-start") {
          const nextStart = addDays(dragState.origStart, dragState.deltaDays);
          return {
            start: nextStart <= dragState.origEnd ? nextStart : dragState.origEnd,
            end: dragState.origEnd,
          };
        }
        const nextEnd = addDays(dragState.origEnd, dragState.deltaDays);
        return {
          start: dragState.origStart,
          end: nextEnd >= dragState.origStart ? nextEnd : dragState.origStart,
        };
      }
      return base;
    },
    [dragState]
  );

  const commitDateChange = React.useCallback(
    async (taskId: string, nextStart: Date, nextEnd: Date) => {
      const task = effectiveTasks.find((t) => t.id === taskId);
      if (!task) return;

      const startIso = new Date(
        `${format(nextStart, "yyyy-MM-dd")}T09:00:00.000Z`
      ).toISOString();
      const dueIso = new Date(
        `${format(nextEnd, "yyyy-MM-dd")}T17:00:00.000Z`
      ).toISOString();

      setOptimisticSpans((prev) => ({
        ...prev,
        [taskId]: { startDate: startIso, dueDate: dueIso },
      }));

      try {
        await updateTask(taskId, { startDate: startIso, dueDate: dueIso });

        // Warn visually if new dates create a dependency conflict
        const updatedCandidate: Task = {
          ...task,
          startDate: startIso,
          dueDate: dueIso,
        };
        const conflicts = getDependencyScheduleConflicts(
          updatedCandidate,
          taskMap
        );
        if (conflicts.length > 0) {
          toast.warning(
            `"${task.title}" now starts before blocker "${conflicts[0].title}" finishes.`
          );
        } else {
          toast.success(
            `Rescheduled "${task.title}" (${format(nextStart, "MMM d")} – ${format(nextEnd, "MMM d")})`
          );
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not update timeline dates."
        );
      } finally {
        setOptimisticSpans((prev) => {
          const copy = { ...prev };
          delete copy[taskId];
          return copy;
        });
      }
    },
    [effectiveTasks, updateTask, taskMap]
  );

  // Window pointer tracking while dragging or resizing a bar
  React.useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startClientX;
      const deltaDays = Math.round(dx / config.dayWidthPx);
      setDragState((prev) => (prev ? { ...prev, deltaDays } : null));
    };

    const handleUp = () => {
      const current = dragState;
      setDragState(null);
      if (current.deltaDays === 0) return;

      let nextStart = current.origStart;
      let nextEnd = current.origEnd;
      if (current.mode === "move") {
        nextStart = addDays(current.origStart, current.deltaDays);
        nextEnd = addDays(current.origEnd, current.deltaDays);
      } else if (current.mode === "resize-start") {
        const candidate = addDays(current.origStart, current.deltaDays);
        nextStart = candidate <= current.origEnd ? candidate : current.origEnd;
      } else {
        const candidate = addDays(current.origEnd, current.deltaDays);
        nextEnd = candidate >= current.origStart ? candidate : current.origStart;
      }

      void commitDateChange(current.taskId, nextStart, nextEnd);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [dragState, config.dayWidthPx, commitDateChange]);

  const totalWidthPx = timelineDays.length * config.dayWidthPx;
  const totalHeightPx = Math.max(160, scheduledTasks.length * ROW_HEIGHT);

  const todayOffsetDays = differenceInCalendarDays(
    startOfDay(new Date()),
    anchorDate
  );
  const showTodayLine =
    todayOffsetDays >= 0 && todayOffsetDays < timelineDays.length;

  // Compute dependency SVG connector paths across visible scheduled rows
  const dependencyPaths = React.useMemo(() => {
    const rowIndexMap = new Map(scheduledTasks.map((t, idx) => [t.id, idx]));
    const paths: Array<{
      id: string;
      d: string;
      conflict: boolean;
    }> = [];

    for (const task of scheduledTasks) {
      const targetRow = rowIndexMap.get(task.id);
      const targetSpan = getDisplayedSpan(task);
      if (targetRow === undefined || !targetSpan) continue;

      const targetX =
        differenceInCalendarDays(targetSpan.start, anchorDate) *
        config.dayWidthPx;
      const targetY = targetRow * ROW_HEIGHT + ROW_HEIGHT / 2;

      for (const blockerId of task.dependencyTaskIds ?? []) {
        const blocker = taskMap.get(blockerId);
        const blockerRow = rowIndexMap.get(blockerId);
        const blockerSpan = blocker ? getDisplayedSpan(blocker) : null;
        if (blockerRow === undefined || !blockerSpan) continue;

        const blockerEndX =
          (differenceInCalendarDays(blockerSpan.end, anchorDate) + 1) *
          config.dayWidthPx;
        const blockerY = blockerRow * ROW_HEIGHT + ROW_HEIGHT / 2;

        const conflict = blockerSpan.end > targetSpan.start;
        const midX =
          targetX >= blockerEndX + 16
            ? blockerEndX + (targetX - blockerEndX) / 2
            : blockerEndX + 18;
        const turnY =
          blockerY < targetY ? targetY - ROW_HEIGHT / 2 : targetY + ROW_HEIGHT / 2;

        const d =
          targetX >= blockerEndX + 16
            ? `M ${blockerEndX} ${blockerY} C ${midX} ${blockerY}, ${midX} ${targetY}, ${targetX - 4} ${targetY}`
            : `M ${blockerEndX} ${blockerY} L ${blockerEndX + 12} ${blockerY} L ${blockerEndX + 12} ${turnY} L ${targetX - 12} ${turnY} L ${targetX - 12} ${targetY} L ${targetX - 4} ${targetY}`;

        paths.push({
          id: `${blockerId}->${task.id}`,
          d,
          conflict,
        });
      }
    }

    return paths;
  }, [
    scheduledTasks,
    taskMap,
    anchorDate,
    config.dayWidthPx,
    getDisplayedSpan,
  ]);

  const handleScheduleToday = async (task: Task) => {
    if (!canUserEditTaskFields(task, user?.id, canUpdateTask, isOwner)) {
      toast.error("Only the task creator or workspace owner can schedule dates.");
      return;
    }
    const today = startOfDay(new Date());
    const due = addDays(today, 2);
    await commitDateChange(task.id, today, due);
  };

  return (
    <div className="space-y-4">
      {/* Timeline Navigation & Zoom Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={() =>
              setAnchorDate((d) => subDays(d, config.stepDays))
            }
            aria-label="Earlier dates"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setAnchorDate(subDays(startOfDay(new Date()), 5))}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={() =>
              setAnchorDate((d) => addDays(d, config.stepDays))
            }
            aria-label="Later dates"
          >
            <ChevronRight className="size-4" />
          </Button>
          <span className="ml-1 font-heading text-xs font-semibold text-foreground sm:text-sm">
            {format(anchorDate, "MMM d")} –{" "}
            {format(addDays(anchorDate, config.spanDays - 1), "MMM d, yyyy")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
            {(["day", "week", "month"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => {
                  setZoom(level);
                  if (level === "week") {
                    setAnchorDate(addWeeks(startOfDay(new Date()), -1));
                  } else if (level === "month") {
                    setAnchorDate(addMonths(startOfDay(new Date()), -1));
                  } else {
                    setAnchorDate(subDays(startOfDay(new Date()), 5));
                  }
                }}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors",
                  zoom === level
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {level}
              </button>
            ))}
          </div>

          {canCreateTask && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                const startYmd = format(new Date(), "yyyy-MM-dd");
                const dueYmd = format(addDays(new Date(), 3), "yyyy-MM-dd");
                onQuickCreateWithDates(startYmd, dueYmd);
              }}
              className="gap-1"
            >
              <Plus className="size-3.5" />
              <span>New scheduled task</span>
            </Button>
          )}
        </div>
      </div>

      {/* Main Gantt Grid */}
      {scheduledTasks.length === 0 ? (
        <EmptyState
          icon={GanttChart}
          title="No scheduled tasks in this scope"
          description="Assign start or due dates to tasks (or schedule an unscheduled task below) to view them on the timeline."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex overflow-x-auto">
            {/* Fixed Task Sidebar */}
            <div className="sticky left-0 z-20 w-[265px] shrink-0 border-r border-border bg-card">
              <div className="flex h-12 items-center justify-between border-b border-border bg-muted/40 px-3.5 text-xs font-semibold text-muted-foreground">
                <span>Task ({scheduledTasks.length})</span>
                <span className="inline-flex items-center gap-1 text-[10px]">
                  <GitBranch className="size-3" />
                  Deps
                </span>
              </div>
              <div className="divide-y divide-border/70">
                {scheduledTasks.map((task) => {
                  const status = statuses.find((s) => s.id === task.statusId);
                  const conflicts = getDependencyScheduleConflicts(
                    task,
                    taskMap
                  );
                  const assignees = resolveTaskAssignees(task, members);
                  return (
                    <div
                      key={`tl-row-${task.id}`}
                      onClick={() => onOpenTask(task.id)}
                      style={{ height: ROW_HEIGHT }}
                      className="flex cursor-pointer items-center justify-between gap-2 px-3.5 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: status?.color ?? "#6366F1",
                          }}
                        />
                        <span className="truncate text-xs font-medium text-foreground">
                          {task.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {conflicts.length > 0 && (
                          <span
                            title={`Starts before blocking task "${conflicts[0].title}" finishes`}
                            className="text-amber-500"
                          >
                            <AlertTriangle className="size-3.5" />
                          </span>
                        )}
                        {assignees[0] && (
                          <Avatar className="size-5" title={assignees[0].name}>
                            <AvatarFallback
                              className="text-[8px] font-semibold text-white"
                              style={{
                                backgroundColor:
                                  assignees[0].avatarColor ?? "#6366F1",
                              }}
                            >
                              {assignees[0].initials}
                            </AvatarFallback>
                          </Avatar>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Horizontal Time Grid + Bars + SVG Dependencies */}
            <div
              className="relative select-none"
              style={{ width: totalWidthPx }}
            >
              {/* Date Axis Header */}
              <div className="flex h-12 border-b border-border bg-muted/40">
                {timelineDays.map((day, idx) => {
                  const showLabel =
                    zoom === "day" ||
                    (zoom === "week" && day.getDay() === 1) ||
                    (zoom === "month" && day.getDate() === 1) ||
                    idx === 0;
                  return (
                    <div
                      key={format(day, "yyyy-MM-dd")}
                      style={{ width: config.dayWidthPx }}
                      className={cn(
                        "flex shrink-0 flex-col items-center justify-center border-r border-border/40 text-[10px]",
                        isToday(day)
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {showLabel && (
                        <>
                          <span className="font-medium">
                            {zoom === "month"
                              ? format(day, "MMM yyyy")
                              : format(day, "MMM d")}
                          </span>
                          {zoom === "day" && (
                            <span className="text-[9px] opacity-80">
                              {format(day, "EEE")}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Timeline Body Canvas */}
              <div
                className="relative"
                style={{ width: totalWidthPx, height: totalHeightPx }}
              >
                {/* Vertical Day Columns Background */}
                <div className="pointer-events-none absolute inset-0 flex">
                  {timelineDays.map((day) => (
                    <div
                      key={`bg-${format(day, "yyyy-MM-dd")}`}
                      style={{ width: config.dayWidthPx }}
                      className={cn(
                        "h-full shrink-0 border-r border-border/30",
                        (day.getDay() === 0 || day.getDay() === 6) &&
                          "bg-muted/20"
                      )}
                    />
                  ))}
                </div>

                {/* Horizontal Row Separators */}
                <div className="pointer-events-none absolute inset-0">
                  {scheduledTasks.map((t, i) => (
                    <div
                      key={`line-${t.id}`}
                      style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT }}
                      className="border-b border-border/50"
                    />
                  ))}
                </div>

                {/* Today Vertical Marker */}
                {showTodayLine && (
                  <div
                    aria-hidden="true"
                    style={{
                      left:
                        todayOffsetDays * config.dayWidthPx +
                        config.dayWidthPx / 2,
                    }}
                    className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-primary/70"
                  />
                )}

                {/* SVG Dependency Arrows Layer */}
                <svg
                  width={totalWidthPx}
                  height={totalHeightPx}
                  className="pointer-events-none absolute inset-0 z-10 overflow-visible"
                >
                  <defs>
                    <marker
                      id="pf-dep-arrow"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 8 5 L 0 9 z" fill="#6366F1" />
                    </marker>
                    <marker
                      id="pf-dep-conflict-arrow"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 8 5 L 0 9 z" fill="#F59E0B" />
                    </marker>
                  </defs>
                  {dependencyPaths.map((p) => (
                    <path
                      key={p.id}
                      d={p.d}
                      fill="none"
                      stroke={p.conflict ? "#F59E0B" : "#6366F1"}
                      strokeWidth={1.6}
                      strokeDasharray={p.conflict ? "4 3" : undefined}
                      markerEnd={
                        p.conflict
                          ? "url(#pf-dep-conflict-arrow)"
                          : "url(#pf-dep-arrow)"
                      }
                      opacity={0.85}
                    />
                  ))}
                </svg>

                {/* Task Gantt Bars */}
                {scheduledTasks.map((task, rowIdx) => {
                  const span = getDisplayedSpan(task);
                  if (!span) return null;

                  const status = statuses.find((s) => s.id === task.statusId);
                  const canEdit = canUserEditTaskFields(
                    task,
                    user?.id,
                    canUpdateTask,
                    isOwner
                  );
                  const conflicts = getDependencyScheduleConflicts(
                    task,
                    taskMap
                  );

                  const offsetDays = differenceInCalendarDays(
                    span.start,
                    anchorDate
                  );
                  const durationDays =
                    Math.max(
                      0,
                      differenceInCalendarDays(span.end, span.start)
                    ) + 1;

                  const leftPx = offsetDays * config.dayWidthPx;
                  const widthPx = Math.max(
                    config.dayWidthPx,
                    durationDays * config.dayWidthPx - 4
                  );
                  const topPx = rowIdx * ROW_HEIGHT + 8;

                  return (
                    <div
                      key={`bar-${task.id}`}
                      style={{
                        left: leftPx + 2,
                        top: topPx,
                        width: widthPx,
                        height: ROW_HEIGHT - 16,
                        backgroundColor: status?.color ?? "#6366F1",
                      }}
                      onPointerDown={(e) => {
                        if (!canEdit) return;
                        e.stopPropagation();
                        setDragState({
                          taskId: task.id,
                          mode: "move",
                          startClientX: e.clientX,
                          origStart: span.start,
                          origEnd: span.end,
                          deltaDays: 0,
                        });
                      }}
                      onClick={() => {
                        if (!dragState || dragState.deltaDays === 0) {
                          onOpenTask(task.id);
                        }
                      }}
                      title={`${task.title} (${format(span.start, "MMM d")} – ${format(span.end, "MMM d")})`}
                      className={cn(
                        "group/bar absolute z-20 flex items-center justify-between rounded-md px-2 text-[11px] font-medium text-white shadow-xs transition-shadow hover:brightness-105",
                        canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
                        conflicts.length > 0 && "ring-2 ring-amber-400"
                      )}
                    >
                      {/* Left Resize Handle */}
                      {canEdit && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              taskId: task.id,
                              mode: "resize-start",
                              startClientX: e.clientX,
                              origStart: span.start,
                              origEnd: span.end,
                              deltaDays: 0,
                            });
                          }}
                          className="absolute top-0 bottom-0 left-0 w-2 cursor-ew-resize rounded-l-md hover:bg-black/25"
                          title="Drag to change start date"
                        />
                      )}

                      <span className="truncate px-1">{task.title}</span>

                      {widthPx > 95 && (
                        <span className="shrink-0 font-mono text-[9.5px] opacity-85">
                          {durationDays}d
                        </span>
                      )}

                      {/* Right Resize Handle */}
                      {canEdit && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              taskId: task.id,
                              mode: "resize-end",
                              startClientX: e.clientX,
                              origStart: span.start,
                              origEnd: span.end,
                              deltaDays: 0,
                            });
                          }}
                          className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize rounded-r-md hover:bg-black/25"
                          title="Drag to change due date"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unscheduled Tasks Drawer */}
      {unscheduledTasks.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Unscheduled tasks ({unscheduledTasks.length})
            </span>
            <span className="text-[11px] text-muted-foreground">
              Click Schedule to place onto today&apos;s timeline
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unscheduledTasks.map((task) => {
              const canEdit = canUserEditTaskFields(
                task,
                user?.id,
                canUpdateTask,
                isOwner
              );
              return (
                <div
                  key={`tl-unsched-${task.id}`}
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted/25 px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onOpenTask(task.id)}
                    className="max-w-[200px] truncate font-medium text-foreground hover:text-primary"
                  >
                    {task.title}
                  </button>
                  {canEdit && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => void handleScheduleToday(task)}
                      className="h-6 gap-1 px-2 text-[10.5px]"
                    >
                      <CalendarPlus className="size-3" />
                      <span>Schedule</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
