"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { QuickCreateDialog } from "@/components/layout/quick-create-dialog";
import { Button } from "@/components/ui/button";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import type {
  CustomField,
  CustomStatus,
  Task,
  TaskPriority,
  ViewType,
  WorkspaceMember,
} from "@/types";
import {
  DEFAULT_TASK_FILTERS,
  filterAndSortTasks,
  type ActiveTaskView,
  type KanbanGroupBy,
  type TaskFilterState,
} from "../utils/task-view-utils";
import { CalendarTaskView } from "./calendar-task-view";
import { KanbanBoardView } from "./kanban-board-view";
import { TaskViewToolbar } from "./task-view-toolbar";
import { TimelineGanttView } from "./timeline-gantt-view";

function normalizeActiveView(view?: ViewType): ActiveTaskView {
  if (view === "BOARD" || view === "CALENDAR" || view === "TIMELINE") {
    return view;
  }
  return "LIST";
}

export interface TaskViewsWorkspaceProps {
  scopeKey: string;
  tasks: readonly Task[];
  statuses: readonly CustomStatus[];
  customFields: readonly CustomField[];
  members: readonly WorkspaceMember[];
  initialView?: ViewType;
  defaultSpaceId?: string;
  defaultListId?: string;
  canCreateTask: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  renderListView: (filteredTasks: Task[], openTask: (id: string) => void) => React.ReactNode;
}

export function TaskViewsWorkspace({
  scopeKey,
  tasks,
  statuses,
  customFields,
  members,
  initialView,
  defaultSpaceId,
  defaultListId,
  canCreateTask,
  emptyTitle = "No tasks in this view",
  emptyDescription = "Create a task or adjust your active filters.",
  renderListView,
}: TaskViewsWorkspaceProps) {
  const [viewState, setViewState] = React.useState<{
    scopeKey: string;
    view: ActiveTaskView;
  }>(() => ({
    scopeKey,
    view: normalizeActiveView(initialView),
  }));

  const [filters, setFilters] = React.useState<TaskFilterState>(
    DEFAULT_TASK_FILTERS
  );
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    null
  );

  // Quick Create modal state with contextual defaults (column status, date, etc.)
  const [quickCreateState, setQuickCreateState] = React.useState<{
    open: boolean;
    defaultStatusId?: string;
    defaultPriority?: TaskPriority;
    defaultStartDate?: string;
    defaultDueDate?: string;
  }>({ open: false });

  const activeView =
    viewState.scopeKey === scopeKey
      ? viewState.view
      : normalizeActiveView(initialView);

  const handleViewChange = (nextView: ActiveTaskView) => {
    setViewState({ scopeKey, view: nextView });
  };

  const scopedStatuses = React.useMemo(() => {
    if (defaultSpaceId) {
      return statuses
        .filter((s) => !s.spaceId || s.spaceId === defaultSpaceId)
        .sort((a, b) => a.order - b.order);
    }
    return [...statuses].sort((a, b) => a.order - b.order);
  }, [statuses, defaultSpaceId]);

  const filteredTasks = React.useMemo(
    () => filterAndSortTasks(tasks, filters, scopedStatuses),
    [tasks, filters, scopedStatuses]
  );

  const handleQuickCreateInColumn = (
    columnId: string,
    groupBy: KanbanGroupBy
  ) => {
    setQuickCreateState({
      open: true,
      defaultStatusId: groupBy === "status" ? columnId : undefined,
      defaultPriority:
        groupBy === "priority" ? (columnId as TaskPriority) : undefined,
    });
  };

  return (
    <div className="space-y-4">
      <TaskViewToolbar
        activeView={activeView}
        onViewChange={handleViewChange}
        filters={filters}
        onFiltersChange={setFilters}
        statuses={scopedStatuses}
        members={members}
        totalCount={tasks.filter((t) => !t.isArchived).length}
        filteredCount={filteredTasks.length}
        showGroupBy
        rightActions={
          canCreateTask ? (
            <Button
              type="button"
              size="xs"
              onClick={() => setQuickCreateState({ open: true })}
              className="gap-1"
            >
              <Plus className="size-3.5" />
              <span>New task</span>
            </Button>
          ) : undefined
        }
      />

      {activeView === "LIST" && (
        filteredTasks.length === 0 ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          renderListView(filteredTasks, setSelectedTaskId)
        )
      )}

      {activeView === "BOARD" && (
        <KanbanBoardView
          tasks={filteredTasks}
          statuses={scopedStatuses}
          customFields={customFields}
          members={members}
          groupBy={filters.groupBy}
          canCreateTask={canCreateTask}
          onOpenTask={setSelectedTaskId}
          onQuickCreateInColumn={handleQuickCreateInColumn}
        />
      )}

      {activeView === "CALENDAR" && (
        <CalendarTaskView
          tasks={filteredTasks}
          statuses={scopedStatuses}
          members={members}
          spaceId={defaultSpaceId}
          listId={defaultListId}
          filters={filters}
          canCreateTask={canCreateTask}
          onOpenTask={setSelectedTaskId}
          onQuickCreateOnDate={(dateYmd) =>
            setQuickCreateState({
              open: true,
              defaultStartDate: dateYmd,
              defaultDueDate: dateYmd,
            })
          }
        />
      )}

      {activeView === "TIMELINE" && (
        <TimelineGanttView
          tasks={filteredTasks}
          statuses={scopedStatuses}
          members={members}
          canCreateTask={canCreateTask}
          onOpenTask={setSelectedTaskId}
          onQuickCreateWithDates={(startYmd, dueYmd) =>
            setQuickCreateState({
              open: true,
              defaultStartDate: startYmd,
              defaultDueDate: dueYmd,
            })
          }
        />
      )}

      <TaskDetailDialog
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />

      <QuickCreateDialog
        open={quickCreateState.open}
        onOpenChange={(open) => {
          if (!open) setQuickCreateState({ open: false });
        }}
        defaultTab="task"
        defaultSpaceId={defaultSpaceId}
        defaultListId={defaultListId}
        defaultStatusId={quickCreateState.defaultStatusId}
        defaultPriority={quickCreateState.defaultPriority}
        defaultStartDate={quickCreateState.defaultStartDate}
        defaultDueDate={quickCreateState.defaultDueDate}
      />
    </div>
  );
}
