"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Repeat,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import * as recurringTasksService from "@/features/recurring-tasks/services/recurring-tasks-service";
import { cn } from "@/lib/utils";
import type {
  CustomStatus,
  RecurringCalendarPreviewItem,
  Task,
  TaskPriority,
  WorkspaceMember,
} from "@/types";
import {
  canUserEditTaskFields,
  resolveTaskAssignees,
  type TaskFilterState,
} from "../utils/task-view-utils";

export type CalendarMode = "month" | "week" | "day";

const PRIORITY_ACCENT: Record<TaskPriority, string> = {
  URGENT: "#EF4444",
  HIGH: "#F59E0B",
  NORMAL: "#3B82F6",
  LOW: "#94A3B8",
};

export interface CalendarTaskViewProps {
  tasks: readonly Task[];
  statuses: readonly CustomStatus[];
  members: readonly WorkspaceMember[];
  spaceId?: string;
  listId?: string;
  filters?: TaskFilterState;
  canCreateTask: boolean;
  onOpenTask: (taskId: string) => void;
  onQuickCreateOnDate: (dateIsoYmd: string) => void;
}

function toYmd(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function parseTaskDate(iso?: string): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : startOfDay(d);
}

interface DraggableCalendarChipProps {
  task: Task;
  statuses: readonly CustomStatus[];
  members: readonly WorkspaceMember[];
  canDrag: boolean;
  compact?: boolean;
  onOpenTask: (taskId: string) => void;
}

function DraggableCalendarChip({
  task,
  statuses,
  members,
  canDrag,
  compact = false,
  onOpenTask,
}: DraggableCalendarChipProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `cal-task:${task.id}`,
      disabled: !canDrag,
      data: { task },
    });

  const status = statuses.find((s) => s.id === task.statusId);
  const assignees = resolveTaskAssignees(task, members);

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...(canDrag ? listeners : {})}
      onClick={(e) => {
        e.stopPropagation();
        onOpenTask(task.id);
      }}
      className={cn(
        "group flex items-center justify-between gap-1.5 rounded-md border border-border/80 bg-card px-2 py-1 text-[11px] shadow-2xs transition-colors hover:border-primary/50",
        canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        compact ? "py-0.5" : "py-1.5"
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{
            backgroundColor: status?.color ?? PRIORITY_ACCENT[task.priority],
          }}
        />
        <span className="truncate font-medium text-foreground">
          {task.title}
        </span>
        {task.recurrenceSeriesId && (
          <Repeat
            className="size-3 shrink-0 text-primary"
            aria-label="Recurring task"
          />
        )}
      </div>

      {!compact && assignees[0] && (
        <Avatar className="size-4 shrink-0" title={assignees[0].name}>
          <AvatarFallback
            className="text-[8px] font-semibold text-white"
            style={{ backgroundColor: assignees[0].avatarColor ?? "#6366F1" }}
          >
            {assignees[0].initials}
          </AvatarFallback>
        </Avatar>
      )}
    </div>
  );
}

interface DroppableDateCellProps {
  date: Date;
  inCurrentMonth: boolean;
  dayTasks: readonly Task[];
  dayPreviews: readonly RecurringCalendarPreviewItem[];
  statuses: readonly CustomStatus[];
  members: readonly WorkspaceMember[];
  canCreateTask: boolean;
  canDragTask: (task: Task) => boolean;
  onOpenTask: (taskId: string) => void;
  onOpenPreview: (preview: RecurringCalendarPreviewItem) => void;
  onQuickCreateOnDate: (ymd: string) => void;
  onShowAllForDate: (date: Date) => void;
  variant: "month" | "week";
}

function DroppableDateCell({
  date,
  inCurrentMonth,
  dayTasks,
  dayPreviews,
  statuses,
  members,
  canCreateTask,
  canDragTask,
  onOpenTask,
  onOpenPreview,
  onQuickCreateOnDate,
  onShowAllForDate,
  variant,
}: DroppableDateCellProps) {
  const ymd = toYmd(date);
  const { setNodeRef, isOver } = useDroppable({
    id: `cal-date:${ymd}`,
    data: { ymd },
  });

  const today = isToday(date);
  const maxVisible = variant === "month" ? 3 : 12;
  const visible = dayTasks.slice(0, maxVisible);
  const remainingSlots = Math.max(0, maxVisible - visible.length);
  const visiblePreviews = dayPreviews.slice(0, remainingSlots);
  const overflowCount =
    dayTasks.length + dayPreviews.length - (visible.length + visiblePreviews.length);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group/cell flex flex-col border-b border-r border-border/70 p-2 transition-colors",
        variant === "month" ? "min-h-[128px]" : "min-h-[420px]",
        !inCurrentMonth && variant === "month" && "bg-muted/25 text-muted-foreground",
        today && "bg-primary/5",
        isOver && "bg-primary/10 ring-2 ring-inset ring-primary/50"
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "inline-flex size-6 items-center justify-center rounded-full text-xs font-medium",
              today
                ? "bg-primary font-semibold text-primary-foreground"
                : "text-foreground"
            )}
          >
            {format(date, "d")}
          </span>
          {variant === "week" && (
            <span className="text-[11px] text-muted-foreground">
              {format(date, "EEE")}
            </span>
          )}
        </div>

        {canCreateTask && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onQuickCreateOnDate(ymd)}
            aria-label={`Create task on ${ymd}`}
            title={`New task on ${format(date, "MMM d")}`}
            className="opacity-0 transition-opacity group-hover/cell:opacity-100 focus:opacity-100"
          >
            <Plus className="size-3.5" />
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-1">
        {visible.map((task) => (
          <DraggableCalendarChip
            key={`${ymd}-${task.id}`}
            task={task}
            statuses={statuses}
            members={members}
            canDrag={canDragTask(task)}
            compact={variant === "month"}
            onOpenTask={onOpenTask}
          />
        ))}

        {visiblePreviews.map((preview) => (
          <button
            key={`preview-${ymd}-${preview.seriesId}-${preview.occurrenceNumber}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenPreview(preview);
            }}
            title={`Upcoming recurring occurrence #${preview.occurrenceNumber}`}
            className="flex w-full items-center gap-1.5 rounded-md border border-dashed border-primary/45 bg-primary/5 px-2 py-0.5 text-left text-[10.5px] text-primary transition-colors hover:bg-primary/12"
          >
            <Repeat className="size-2.5 shrink-0" />
            <span className="truncate font-medium">{preview.title}</span>
            <span className="ml-auto shrink-0 font-mono text-[9.5px] opacity-80">
              #{preview.occurrenceNumber}
            </span>
          </button>
        ))}

        {overflowCount > 0 && (
          <button
            type="button"
            onClick={() => onShowAllForDate(date)}
            className="w-full rounded px-1.5 py-0.5 text-left text-[10.5px] font-medium text-primary hover:bg-primary/10"
          >
            +{overflowCount} more
          </button>
        )}
      </div>
    </div>
  );
}

export function CalendarTaskView({
  tasks,
  statuses,
  members,
  spaceId,
  listId,
  filters,
  canCreateTask,
  onOpenTask,
  onQuickCreateOnDate,
}: CalendarTaskViewProps) {
  const user = useAuthStore((state) => state.user);
  const { role, can } = usePermissionCheck();
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const recurringSeries = useWorkspaceStore((state) => state.recurringSeries);
  const updateTask = useWorkspaceStore((state) => state.updateTask);

  const isOwner = role === "OWNER";
  const canUpdateTask = can("task:update");

  const [mode, setMode] = React.useState<CalendarMode>("month");
  const [cursorDate, setCursorDate] = React.useState<Date>(() => new Date());
  const [showUnscheduled, setShowUnscheduled] = React.useState(true);
  const [showUpcomingRepeats, setShowUpcomingRepeats] = React.useState(true);
  const [upcomingPreviews, setUpcomingPreviews] = React.useState<
    RecurringCalendarPreviewItem[]
  >([]);
  const [overflowDate, setOverflowDate] = React.useState<Date | null>(null);
  const [activeDragTaskId, setActiveDragTaskId] = React.useState<string | null>(
    null
  );
  const [optimisticDates, setOptimisticDates] = React.useState<
    Record<string, { startDate?: string; dueDate?: string }>
  >({});

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const effectiveTasks = React.useMemo(
    () =>
      tasks.map((t) => {
        const override = optimisticDates[t.id];
        return override ? { ...t, ...override } : t;
      }),
    [tasks, optimisticDates]
  );

  const unscheduledTasks = React.useMemo(
    () => effectiveTasks.filter((t) => !t.dueDate && !t.startDate),
    [effectiveTasks]
  );

  const scheduledTasksByYmd = React.useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of effectiveTasks) {
      const targetDate = parseTaskDate(task.dueDate ?? task.startDate);
      if (!targetDate) continue;
      const ymd = toYmd(targetDate);
      const list = map.get(ymd) ?? [];
      list.push(task);
      map.set(ymd, list);
    }
    return map;
  }, [effectiveTasks]);

  const calendarDays = React.useMemo(() => {
    if (mode === "month") {
      const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 0 });
      const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 0 });
      return eachDayOfInterval({ start, end });
    }
    if (mode === "week") {
      const start = startOfWeek(cursorDate, { weekStartsOn: 0 });
      const end = endOfWeek(cursorDate, { weekStartsOn: 0 });
      return eachDayOfInterval({ start, end });
    }
    return [startOfDay(cursorDate)];
  }, [mode, cursorDate]);

  React.useEffect(() => {
    if (!activeWorkspaceId || !showUpcomingRepeats || calendarDays.length === 0) {
      return;
    }
    const rangeStart = startOfDay(calendarDays[0]);
    const lastDay = calendarDays[calendarDays.length - 1];
    const rangeEnd = new Date(
      lastDay.getFullYear(),
      lastDay.getMonth(),
      lastDay.getDate(),
      23,
      59,
      59,
      999
    );

    let cancelled = false;
    void recurringTasksService
      .listRecurringCalendarPreviews(activeWorkspaceId, {
        from: rangeStart.toISOString(),
        to: rangeEnd.toISOString(),
        ...(spaceId ? { spaceId } : {}),
        ...(listId ? { listId } : {}),
      })
      .then((items) => {
        if (!cancelled) setUpcomingPreviews(items);
      })
      .catch(() => {
        if (!cancelled) setUpcomingPreviews([]);
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeWorkspaceId,
    showUpcomingRepeats,
    calendarDays,
    spaceId,
    listId,
    recurringSeries,
  ]);

  const filteredUpcomingByYmd = React.useMemo(() => {
    const map = new Map<string, RecurringCalendarPreviewItem[]>();
    if (!showUpcomingRepeats) return map;

    const searchQ = filters?.search.trim().toLowerCase() ?? "";
    const scheduledTaskKeys = new Set(
      effectiveTasks
        .filter((t) => t.recurrenceSeriesId && t.recurrenceOccurrenceNumber)
        .map((t) => `${t.recurrenceSeriesId}:${t.recurrenceOccurrenceNumber}`)
    );

    for (const item of upcomingPreviews) {
      if (scheduledTaskKeys.has(`${item.seriesId}:${item.occurrenceNumber}`)) {
        continue;
      }
      if (searchQ && !item.title.toLowerCase().includes(searchQ)) continue;
      if (
        filters?.priority &&
        filters.priority !== "ALL" &&
        item.priority !== filters.priority
      ) {
        continue;
      }
      if (filters?.assigneeId === "UNASSIGNED" && item.assigneeIds.length > 0) {
        continue;
      }
      if (
        filters?.assigneeId &&
        filters.assigneeId !== "ALL" &&
        filters.assigneeId !== "UNASSIGNED" &&
        !item.assigneeIds.includes(filters.assigneeId)
      ) {
        continue;
      }

      const d = parseTaskDate(item.dueDate);
      if (!d) continue;
      const ymd = toYmd(d);
      const list = map.get(ymd) ?? [];
      list.push(item);
      map.set(ymd, list);
    }
    return map;
  }, [upcomingPreviews, showUpcomingRepeats, filters, effectiveTasks]);

  const handleOpenPreview = React.useCallback(
    (preview: RecurringCalendarPreviewItem) => {
      const series = recurringSeries.find((s) => s.id === preview.seriesId);
      const candidateTaskId =
        series?.latestTaskId ??
        effectiveTasks.find((t) => t.recurrenceSeriesId === preview.seriesId)
          ?.id;
      if (candidateTaskId) {
        onOpenTask(candidateTaskId);
      } else {
        toast.info(
          `Upcoming occurrence #${preview.occurrenceNumber} scheduled for ${format(new Date(preview.dueDate), "MMM d, yyyy")}`
        );
      }
    },
    [recurringSeries, effectiveTasks, onOpenTask]
  );

  const headerLabel = React.useMemo(() => {
    if (mode === "month") return format(cursorDate, "MMMM yyyy");
    if (mode === "week") {
      const start = startOfWeek(cursorDate, { weekStartsOn: 0 });
      const end = endOfWeek(cursorDate, { weekStartsOn: 0 });
      return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
    }
    return format(cursorDate, "EEEE, MMMM d, yyyy");
  }, [mode, cursorDate]);

  const navigatePrev = () => {
    setCursorDate((d) =>
      mode === "month"
        ? subMonths(d, 1)
        : mode === "week"
        ? subWeeks(d, 1)
        : subDays(d, 1)
    );
  };

  const navigateNext = () => {
    setCursorDate((d) =>
      mode === "month"
        ? addMonths(d, 1)
        : mode === "week"
        ? addWeeks(d, 1)
        : addDays(d, 1)
    );
  };

  const canDragTask = React.useCallback(
    (task: Task) =>
      canUserEditTaskFields(task, user?.id, canUpdateTask, isOwner),
    [user?.id, canUpdateTask, isOwner]
  );

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id).replace("cal-task:", "");
    setActiveDragTaskId(id);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragTaskId(null);

    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith("cal-date:")) return;

    const targetYmd = overId.replace("cal-date:", "");
    const taskId = String(active.id).replace("cal-task:", "");
    const task = effectiveTasks.find((t) => t.id === taskId);
    if (!task) return;

    if (!canDragTask(task)) {
      toast.error("Only the task creator or workspace owner can reschedule dates.");
      return;
    }

    const targetDueIso = new Date(`${targetYmd}T17:00:00.000Z`).toISOString();
    const prevDue = parseTaskDate(task.dueDate);
    const prevStart = parseTaskDate(task.startDate);

    let nextStartIso: string | undefined;
    if (prevStart && prevDue) {
      const spanDays = Math.max(0, differenceInCalendarDays(prevDue, prevStart));
      const newStartDate = subDays(new Date(`${targetYmd}T09:00:00.000Z`), spanDays);
      nextStartIso = newStartDate.toISOString();
    } else if (prevStart && !prevDue) {
      nextStartIso = new Date(`${targetYmd}T09:00:00.000Z`).toISOString();
    }

    // Check if dropped onto the same date already
    if (prevDue && isSameDay(prevDue, new Date(`${targetYmd}T00:00:00`))) {
      return;
    }

    setOptimisticDates((prev) => ({
      ...prev,
      [taskId]: {
        dueDate: targetDueIso,
        ...(nextStartIso ? { startDate: nextStartIso } : {}),
      },
    }));

    try {
      await updateTask(taskId, {
        dueDate: targetDueIso,
        ...(nextStartIso ? { startDate: nextStartIso } : {}),
        ...(task.recurrenceSeriesId ? { recurrenceEditScope: "THIS_ONLY" } : {}),
      });
      toast.success(
        `Scheduled "${task.title}" for ${format(new Date(`${targetYmd}T12:00:00`), "MMM d")}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not reschedule task."
      );
    } finally {
      setOptimisticDates((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  };

  const activeDragTask = React.useMemo(
    () =>
      activeDragTaskId
        ? effectiveTasks.find((t) => t.id === activeDragTaskId) ?? null
        : null,
    [activeDragTaskId, effectiveTasks]
  );

  const overflowTasks = overflowDate
    ? scheduledTasksByYmd.get(toYmd(overflowDate)) ?? []
    : [];

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={(e) => void handleDragEnd(e)}
    >
      <div className="space-y-3">
        {/* Calendar Header Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={navigatePrev}
              aria-label="Previous period"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setCursorDate(new Date())}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={navigateNext}
              aria-label="Next period"
            >
              <ChevronRight className="size-4" />
            </Button>
            <h4 className="ml-1 font-heading text-sm font-semibold text-foreground">
              {headerLabel}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
              {(["month", "week", "day"] as const).map((granularity) => (
                <button
                  key={granularity}
                  type="button"
                  onClick={() => setMode(granularity)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors",
                    mode === granularity
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {granularity}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant={showUpcomingRepeats ? "secondary" : "outline"}
              size="xs"
              onClick={() => setShowUpcomingRepeats((v) => !v)}
              className="gap-1.5"
            >
              <Repeat className="size-3.5" />
              <span>Upcoming repeats</span>
            </Button>

            <Button
              type="button"
              variant={showUnscheduled ? "secondary" : "outline"}
              size="xs"
              onClick={() => setShowUnscheduled((v) => !v)}
              className="gap-1.5"
            >
              <CalendarOff className="size-3.5" />
              <span>Unscheduled ({unscheduledTasks.length})</span>
            </Button>
          </div>
        </div>

        {/* Main Calendar Body + Unscheduled Drawer */}
        <div
          className={cn(
            "grid gap-4",
            showUnscheduled ? "lg:grid-cols-[minmax(0,1fr)_270px]" : "grid-cols-1"
          )}
        >
          {/* Calendar Grid */}
          {mode === "day" ? (
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="size-4 text-primary" />
                  <span className="text-sm font-semibold text-foreground">
                    {format(cursorDate, "EEEE, MMM d")}
                  </span>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {(scheduledTasksByYmd.get(toYmd(cursorDate)) ?? []).length} due
                  </Badge>
                </div>
                {canCreateTask && (
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => onQuickCreateOnDate(toYmd(cursorDate))}
                    className="gap-1"
                  >
                    <Plus className="size-3.5" />
                    <span>Add task for today</span>
                  </Button>
                )}
              </div>

              {(scheduledTasksByYmd.get(toYmd(cursorDate)) ?? []).length === 0 ? (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  No tasks scheduled for {format(cursorDate, "MMMM d, yyyy")}. Drag any unscheduled task here or click Add task.
                </p>
              ) : (
                <div className="space-y-2">
                  {(scheduledTasksByYmd.get(toYmd(cursorDate)) ?? []).map(
                    (task) => {
                      const status = statuses.find((s) => s.id === task.statusId);
                      const assignees = resolveTaskAssignees(task, members);
                      return (
                        <div
                          key={task.id}
                          onClick={() => onOpenTask(task.id)}
                          className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3.5 py-2.5 hover:bg-muted/40"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  status?.color ?? PRIORITY_ACCENT[task.priority],
                              }}
                            />
                            <span className="truncate text-xs font-medium text-foreground">
                              {task.title}
                            </span>
                            {task.recurrenceSeriesId && (
                              <Badge
                                variant="outline"
                                className="gap-1 border-primary/30 bg-primary/8 px-1.5 py-0 text-[10px] text-primary"
                              >
                                <Repeat className="size-2.5" />
                                <span>
                                  #{task.recurrenceOccurrenceNumber ?? 1}
                                </span>
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {task.estimatedMinutes ? (
                              <Badge
                                variant="outline"
                                className="gap-1 font-mono text-[10px]"
                              >
                                <Clock className="size-3" />
                                <span>{Math.round(task.estimatedMinutes / 60)}h</span>
                              </Badge>
                            ) : null}
                            {status && (
                              <Badge variant="outline" className="text-[10.5px]">
                                {status.name}
                              </Badge>
                            )}
                            {assignees.slice(0, 2).map((u) => (
                              <Badge
                                key={u.id}
                                variant="secondary"
                                className="text-[10.5px]"
                              >
                                {u.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {/* Weekday Headers */}
              <div className="grid grid-cols-7 border-b border-border bg-muted/40">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                  <div
                    key={day}
                    className="border-r border-border/60 px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground last:border-r-0"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Cells */}
              <div className="grid grid-cols-7">
                {calendarDays.map((day) => {
                  const ymd = toYmd(day);
                  return (
                    <DroppableDateCell
                      key={ymd}
                      date={day}
                      inCurrentMonth={isSameMonth(day, cursorDate)}
                      dayTasks={scheduledTasksByYmd.get(ymd) ?? []}
                      dayPreviews={filteredUpcomingByYmd.get(ymd) ?? []}
                      statuses={statuses}
                      members={members}
                      canCreateTask={canCreateTask}
                      canDragTask={canDragTask}
                      onOpenTask={onOpenTask}
                      onOpenPreview={handleOpenPreview}
                      onQuickCreateOnDate={onQuickCreateOnDate}
                      onShowAllForDate={setOverflowDate}
                      variant={mode === "week" ? "week" : "month"}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Unscheduled Tasks Backlog Panel (draggable onto dates) */}
          {showUnscheduled && (
            <aside className="flex flex-col rounded-xl border border-border bg-card p-3">
              <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
                <span className="text-xs font-semibold text-foreground">
                  Unscheduled ({unscheduledTasks.length})
                </span>
                <span className="text-[10px] text-muted-foreground">
                  Drag to date
                </span>
              </div>

              {unscheduledTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Every task has dates scheduled.
                </p>
              ) : (
                <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
                  {unscheduledTasks.map((task) => (
                    <DraggableCalendarChip
                      key={`unsched-${task.id}`}
                      task={task}
                      statuses={statuses}
                      members={members}
                      canDrag={canDragTask(task)}
                      onOpenTask={onOpenTask}
                    />
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      {/* Overflow Tasks Modal for crowded dates */}
      <Dialog
        open={Boolean(overflowDate)}
        onOpenChange={(open) => {
          if (!open) setOverflowDate(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {overflowDate ? format(overflowDate, "EEEE, MMMM d, yyyy") : "Tasks"}
            </DialogTitle>
            <DialogDescription>
              {overflowTasks.length} scheduled task(s) on this date.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {overflowTasks.map((task) => (
              <DraggableCalendarChip
                key={`ov-${task.id}`}
                task={task}
                statuses={statuses}
                members={members}
                canDrag={false}
                onOpenTask={(id) => {
                  setOverflowDate(null);
                  onOpenTask(id);
                }}
              />
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <DragOverlay>
        {activeDragTask ? (
          <div className="w-[210px]">
            <DraggableCalendarChip
              task={activeDragTask}
              statuses={statuses}
              members={members}
              canDrag={false}
              onOpenTask={() => undefined}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
