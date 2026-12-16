"use client";

import * as React from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Calendar,
  CheckSquare,
  Clock,
  GitBranch,
  GripVertical,
  Kanban,
  MessageSquare,
  Plus,
  Repeat,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type {
  CustomField,
  CustomStatus,
  Task,
  TaskPriority,
  WorkspaceMember,
} from "@/types";
import {
  canUserChangeTaskStatus,
  canUserEditTaskFields,
  formatMinutesCompact,
  resolveTaskAssignees,
  resolveVisibleCustomFieldDisplay,
  type KanbanGroupBy,
} from "../utils/task-view-utils";

const PRIORITY_BADGES: Record<
  TaskPriority,
  { label: string; badgeClass: string; color: string }
> = {
  URGENT: {
    label: "Urgent",
    badgeClass: "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400",
    color: "#EF4444",
  },
  HIGH: {
    label: "High",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    color: "#F59E0B",
  },
  NORMAL: {
    label: "Normal",
    badgeClass: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    color: "#3B82F6",
  },
  LOW: {
    label: "Low",
    badgeClass: "border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-400",
    color: "#94A3B8",
  },
};

const PRIORITY_COLUMNS: readonly {
  id: TaskPriority;
  name: string;
  color: string;
}[] = [
  { id: "URGENT", name: "Urgent", color: "#EF4444" },
  { id: "HIGH", name: "High", color: "#F59E0B" },
  { id: "NORMAL", name: "Normal", color: "#3B82F6" },
  { id: "LOW", name: "Low", color: "#94A3B8" },
];

export interface KanbanBoardViewProps {
  tasks: readonly Task[];
  statuses: readonly CustomStatus[];
  customFields: readonly CustomField[];
  members: readonly WorkspaceMember[];
  groupBy: KanbanGroupBy;
  canCreateTask: boolean;
  onOpenTask: (taskId: string) => void;
  onQuickCreateInColumn: (columnId: string, groupBy: KanbanGroupBy) => void;
}

interface CardContentProps {
  task: Task;
  members: readonly WorkspaceMember[];
  customFields: readonly CustomField[];
  closedStatusIds: ReadonlySet<string>;
  isOverlay?: boolean;
}

function KanbanCardBody({
  task,
  members,
  customFields,
  closedStatusIds,
  isOverlay = false,
}: CardContentProps) {
  const assignees = resolveTaskAssignees(task, members);
  const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
  const customFieldBadges = resolveVisibleCustomFieldDisplay(task, customFields);
  const priorityStyle = PRIORITY_BADGES[task.priority];

  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const isOverdue = Boolean(
    task.dueDate &&
      new Date(task.dueDate).getTime() < todayStart &&
      !closedStatusIds.has(task.statusId)
  );

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-xl border border-border bg-card p-3 transition-shadow",
        isOverlay
          ? "shadow-xl ring-2 ring-primary/40"
          : "shadow-2xs hover:border-primary/40 hover:shadow-sm"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-[13px] font-medium leading-snug text-foreground">
          {task.title}
        </p>
        <Badge
          variant="outline"
          className={cn("shrink-0 px-1.5 py-0 text-[10px]", priorityStyle.badgeClass)}
        >
          {priorityStyle.label}
        </Badge>
      </div>

      {/* Tags */}
      {task.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {task.tags.slice(0, 3).map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              className="px-1.5 py-0 text-[10px] font-normal"
            >
              {tag}
            </Badge>
          ))}
          {task.tags.length > 3 && (
            <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
              +{task.tags.length - 3}
            </Badge>
          )}
        </div>
      )}

      {/* Custom Field Pills */}
      {customFieldBadges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {customFieldBadges.slice(0, 2).map((cf) => (
            <span
              key={cf.id}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              <span className="font-medium text-foreground">{cf.name}:</span>
              <span className="truncate max-w-[90px]">{cf.display}</span>
            </span>
          ))}
        </div>
      )}

      {/* Footer Meta: Due date, Subtasks, Comments, Time, Dependencies & Assignees */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          {task.dueDate && (
            <span
              className={cn(
                "inline-flex items-center gap-1",
                isOverdue && "font-medium text-destructive"
              )}
            >
              <Calendar className="size-3" />
              <span>
                {new Date(task.dueDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </span>
          )}

          {task.subtasks.length > 0 && (
            <span className="inline-flex items-center gap-1 font-mono">
              <CheckSquare className="size-3" />
              <span>
                {completedSubtasks}/{task.subtasks.length}
              </span>
            </span>
          )}

          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-0.5 font-mono">
              <MessageSquare className="size-3" />
              <span>{task.commentCount}</span>
            </span>
          )}

          {(task.estimatedMinutes ?? 0) > 0 && (
            <span className="inline-flex items-center gap-0.5 font-mono">
              <Clock className="size-3" />
              <span>{formatMinutesCompact(task.estimatedMinutes!)}</span>
            </span>
          )}

          {task.dependencyTaskIds.length > 0 && (
            <span
              className="inline-flex items-center gap-0.5 font-mono"
              title={`Blocked by ${task.dependencyTaskIds.length} task(s)`}
            >
              <GitBranch className="size-3" />
              <span>{task.dependencyTaskIds.length}</span>
            </span>
          )}

          {task.recurrenceSeriesId && (
            <span
              className="inline-flex items-center gap-0.5 font-mono text-primary"
              title={`Recurring task${task.recurrenceOccurrenceNumber ? ` · Occurrence #${task.recurrenceOccurrenceNumber}` : ""}`}
            >
              <Repeat className="size-3" />
              {task.recurrenceOccurrenceNumber && (
                <span>#{task.recurrenceOccurrenceNumber}</span>
              )}
            </span>
          )}
        </div>

        {/* Assignees Stack */}
        {assignees.length > 0 && (
          <div className="flex -space-x-1.5">
            {assignees.slice(0, 3).map((u) => (
              <Avatar
                key={u.id}
                className="size-5 ring-2 ring-card"
                title={u.name}
              >
                <AvatarFallback
                  className="text-[8.5px] font-semibold text-white"
                  style={{ backgroundColor: u.avatarColor ?? "#6366F1" }}
                >
                  {u.initials}
                </AvatarFallback>
              </Avatar>
            ))}
            {assignees.length > 3 && (
              <span className="inline-flex size-5 items-center justify-center rounded-full bg-muted text-[8.5px] font-medium text-muted-foreground ring-2 ring-card">
                +{assignees.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface SortableKanbanCardProps {
  task: Task;
  columnId: string;
  canDrag: boolean;
  members: readonly WorkspaceMember[];
  customFields: readonly CustomField[];
  closedStatusIds: ReadonlySet<string>;
  onOpenTask: (taskId: string) => void;
}

function SortableKanbanCard({
  task,
  columnId,
  canDrag,
  members,
  customFields,
  closedStatusIds,
  onOpenTask,
}: SortableKanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: !canDrag,
    data: {
      type: "TASK",
      task,
      columnId,
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...(canDrag ? listeners : {})}
      onClick={() => onOpenTask(task.id)}
      className={cn(
        "group relative",
        canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
      )}
    >
      {canDrag && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-1.5 hidden text-muted-foreground/50 group-hover:block"
        >
          <GripVertical className="size-3.5" />
        </span>
      )}
      <KanbanCardBody
        task={task}
        members={members}
        customFields={customFields}
        closedStatusIds={closedStatusIds}
      />
    </div>
  );
}

interface KanbanColumnProps {
  columnId: string;
  title: string;
  color: string;
  tasks: readonly Task[];
  groupBy: KanbanGroupBy;
  canCreateTask: boolean;
  canDragTask: (task: Task) => boolean;
  members: readonly WorkspaceMember[];
  customFields: readonly CustomField[];
  closedStatusIds: ReadonlySet<string>;
  onOpenTask: (taskId: string) => void;
  onQuickCreateInColumn: (columnId: string, groupBy: KanbanGroupBy) => void;
}

function KanbanColumn({
  columnId,
  title,
  color,
  tasks,
  groupBy,
  canCreateTask,
  canDragTask,
  members,
  customFields,
  closedStatusIds,
  onOpenTask,
  onQuickCreateInColumn,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${columnId}`,
    data: {
      type: "COLUMN",
      columnId,
    },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-[308px] shrink-0 flex-col rounded-xl border border-border bg-muted/30 transition-colors",
        isOver && "border-primary/60 bg-primary/5"
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <h4 className="truncate text-xs font-semibold text-foreground">
            {title}
          </h4>
          <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10.5px]">
            {tasks.length}
          </Badge>
        </div>
        {canCreateTask && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onQuickCreateInColumn(columnId, groupBy)}
            aria-label={`Add task to ${title}`}
            title={`Add task in ${title}`}
          >
            <Plus className="size-3.5" />
          </Button>
        )}
      </div>

      {/* Column Body */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5 min-h-[220px] max-h-[640px]">
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.length === 0 ? (
            <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border/80 px-3 text-center text-[11px] text-muted-foreground">
              Drop tasks here
            </div>
          ) : (
            tasks.map((task) => (
              <SortableKanbanCard
                key={task.id}
                task={task}
                columnId={columnId}
                canDrag={canDragTask(task)}
                members={members}
                customFields={customFields}
                closedStatusIds={closedStatusIds}
                onOpenTask={onOpenTask}
              />
            ))
          )}
        </SortableContext>
      </div>

      {canCreateTask && (
        <div className="border-t border-border/60 p-2">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onQuickCreateInColumn(columnId, groupBy)}
            className="w-full justify-start gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <Plus className="size-3.5" />
            <span>Add task</span>
          </Button>
        </div>
      )}
    </div>
  );
}

export function KanbanBoardView({
  tasks,
  statuses,
  customFields,
  members,
  groupBy,
  canCreateTask,
  onOpenTask,
  onQuickCreateInColumn,
}: KanbanBoardViewProps) {
  const user = useAuthStore((state) => state.user);
  const { role, can } = usePermissionCheck();
  const reorderTasks = useWorkspaceStore((state) => state.reorderTasks);
  const updateTask = useWorkspaceStore((state) => state.updateTask);

  const isOwner = role === "OWNER";
  const canUpdateTask = can("task:update");

  const [activeTaskId, setActiveTaskId] = React.useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const closedStatusIds = React.useMemo(
    () =>
      new Set(
        statuses
          .filter((s) => s.category === "DONE" || s.category === "CLOSED")
          .map((s) => s.id)
      ),
    [statuses]
  );

  const columns = React.useMemo(() => {
    if (groupBy === "priority") {
      return PRIORITY_COLUMNS.map((col) => ({
        id: col.id,
        title: col.name,
        color: col.color,
        tasks: tasks
          .filter((t) => t.priority === col.id)
          .sort((a, b) => a.order - b.order),
      }));
    }

    const sortedStatuses = [...statuses].sort((a, b) => a.order - b.order);
    return sortedStatuses.map((st) => ({
      id: st.id,
      title: st.name,
      color: st.color,
      tasks: tasks
        .filter((t) => t.statusId === st.id)
        .sort((a, b) => a.order - b.order),
    }));
  }, [groupBy, statuses, tasks]);

  const activeTask = React.useMemo(
    () => (activeTaskId ? tasks.find((t) => t.id === activeTaskId) ?? null : null),
    [activeTaskId, tasks]
  );

  const canDragTask = React.useCallback(
    (task: Task) => {
      if (!canUpdateTask) return false;
      if (groupBy === "priority") {
        return canUserEditTaskFields(task, user?.id, canUpdateTask, isOwner);
      }
      return (
        canUserChangeTaskStatus(task, user?.id, canUpdateTask, isOwner) ||
        canUserEditTaskFields(task, user?.id, canUpdateTask, isOwner)
      );
    },
    [canUpdateTask, groupBy, user?.id, isOwner]
  );

  const findColumnIdForDroppable = React.useCallback(
    (overId: string): string | null => {
      if (overId.startsWith("column:")) {
        return overId.replace("column:", "");
      }
      const col = columns.find((c) => c.tasks.some((t) => t.id === overId));
      return col?.id ?? null;
    },
    [columns]
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTaskId(null);

    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);

    const draggedTask = tasks.find((t) => t.id === draggedId);
    if (!draggedTask) return;

    const sourceColumnId =
      groupBy === "priority" ? draggedTask.priority : draggedTask.statusId;
    const targetColumnId = findColumnIdForDroppable(overId);
    if (!targetColumnId) return;

    const targetCol = columns.find((c) => c.id === targetColumnId);
    if (!targetCol) return;

    if (groupBy === "priority") {
      if (sourceColumnId === targetColumnId) {
        const oldIndex = targetCol.tasks.findIndex((t) => t.id === draggedId);
        const newIndex = targetCol.tasks.findIndex((t) => t.id === overId);
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

        const nextOrdered = arrayMove(targetCol.tasks, oldIndex, newIndex).map(
          (t) => t.id
        );
        try {
          await reorderTasks({
            taskId: draggedId,
            orderedTaskIds: nextOrdered,
          });
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Could not reorder task."
          );
        }
        return;
      }

      try {
        await updateTask(draggedId, {
          priority: targetColumnId as TaskPriority,
        });
        toast.success(`Updated priority to ${targetCol.title}`);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not update task priority."
        );
      }
      return;
    }

    // Status-based Kanban movement & ordering
    if (sourceColumnId === targetColumnId) {
      const oldIndex = targetCol.tasks.findIndex((t) => t.id === draggedId);
      const rawOverIndex = targetCol.tasks.findIndex((t) => t.id === overId);
      const newIndex =
        rawOverIndex >= 0 ? rawOverIndex : targetCol.tasks.length - 1;
      if (oldIndex === -1 || oldIndex === newIndex) return;

      const nextOrdered = arrayMove(targetCol.tasks, oldIndex, newIndex).map(
        (t) => t.id
      );

      try {
        await reorderTasks({
          taskId: draggedId,
          orderedTaskIds: nextOrdered,
        });
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Could not reorder task."
        );
      }
      return;
    }

    // Cross-column status change + target column ordering
    if (!canUserChangeTaskStatus(draggedTask, user?.id, canUpdateTask, isOwner)) {
      toast.error("Only users assigned to this task can change its status.");
      return;
    }

    const targetIds = targetCol.tasks.map((t) => t.id).filter((id) => id !== draggedId);
    const overIndex = targetIds.indexOf(overId);
    const insertIndex = overIndex >= 0 ? overIndex : targetIds.length;
    targetIds.splice(insertIndex, 0, draggedId);

    try {
      await reorderTasks({
        taskId: draggedId,
        targetStatusId: targetColumnId,
        orderedTaskIds: targetIds,
      });
      toast.success(`Moved "${draggedTask.title}" to ${targetCol.title}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not move task status."
      );
    }
  };

  if (columns.length === 0) {
    return (
      <EmptyState
        icon={Kanban}
        title="No workflow columns configured"
        description="Configure workflow statuses in Space Settings to use the Kanban board."
      />
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={(e) => void handleDragEnd(e)}
    >
      <div className="flex gap-4 overflow-x-auto pb-3">
        {columns.map((column) => (
          <KanbanColumn
            key={column.id}
            columnId={column.id}
            title={column.title}
            color={column.color}
            tasks={column.tasks}
            groupBy={groupBy}
            canCreateTask={canCreateTask}
            canDragTask={canDragTask}
            members={members}
            customFields={customFields}
            closedStatusIds={closedStatusIds}
            onOpenTask={onOpenTask}
            onQuickCreateInColumn={onQuickCreateInColumn}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? (
          <div className="w-[290px]">
            <KanbanCardBody
              task={activeTask}
              members={members}
              customFields={customFields}
              closedStatusIds={closedStatusIds}
              isOverlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
