"use client";

import * as React from "react";
import {
  Calendar as CalendarIcon,
  GanttChart,
  Kanban,
  List as ListIcon,
  RotateCcw,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { CustomStatus, TaskPriority, WorkspaceMember } from "@/types";
import {
  DEFAULT_TASK_FILTERS,
  type ActiveTaskView,
  type DueFilterOption,
  type KanbanGroupBy,
  type TaskFilterState,
  type TaskSortOption,
} from "../utils/task-view-utils";

export interface TaskViewToolbarProps {
  activeView: ActiveTaskView;
  onViewChange: (view: ActiveTaskView) => void;
  filters: TaskFilterState;
  onFiltersChange: (next: TaskFilterState) => void;
  statuses: readonly CustomStatus[];
  members: readonly WorkspaceMember[];
  totalCount: number;
  filteredCount: number;
  showGroupBy?: boolean;
  rightActions?: React.ReactNode;
}

const VIEW_TABS: readonly {
  id: ActiveTaskView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "LIST", label: "List", icon: ListIcon },
  { id: "BOARD", label: "Kanban", icon: Kanban },
  { id: "CALENDAR", label: "Calendar", icon: CalendarIcon },
  { id: "TIMELINE", label: "Timeline", icon: GanttChart },
];

export function TaskViewToolbar({
  activeView,
  onViewChange,
  filters,
  onFiltersChange,
  statuses,
  members,
  totalCount,
  filteredCount,
  showGroupBy = false,
  rightActions,
}: TaskViewToolbarProps) {
  const hasActiveFilter =
    filters.search.trim().length > 0 ||
    filters.assigneeId !== "ALL" ||
    filters.priority !== "ALL" ||
    filters.statusId !== "ALL" ||
    filters.dueFilter !== "ALL" ||
    filters.sortBy !== "order";

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* View Switcher */}
        <div
          role="tablist"
          aria-label="Task views"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1"
        >
          {VIEW_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onViewChange(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                  isActive
                    ? "bg-background text-foreground shadow-2xs ring-1 ring-border"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="font-mono text-[11px]">
            {filteredCount === totalCount
              ? `${totalCount} tasks`
              : `${filteredCount} of ${totalCount} tasks`}
          </Badge>
          {rightActions}
        </div>
      </div>

      {/* Filters & Sorting Row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) =>
              onFiltersChange({ ...filters, search: e.target.value })
            }
            placeholder="Search tasks, keys, or tags..."
            className="h-8 pl-8 text-xs"
            aria-label="Search tasks"
          />
        </div>

        <Select
          value={filters.assigneeId}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, assigneeId: value })
          }
        >
          <SelectTrigger className="h-8 w-[150px] text-xs" aria-label="Filter by assignee">
            <SelectValue placeholder="Assignee" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All assignees</SelectItem>
            <SelectItem value="UNASSIGNED">Unassigned</SelectItem>
            {members.map((m) => (
              <SelectItem key={m.userId} value={m.userId}>
                {m.user?.name ?? "Member"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.priority}
          onValueChange={(value) =>
            onFiltersChange({
              ...filters,
              priority: value as "ALL" | TaskPriority,
            })
          }
        >
          <SelectTrigger className="h-8 w-[132px] text-xs" aria-label="Filter by priority">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All priorities</SelectItem>
            <SelectItem value="URGENT">Urgent</SelectItem>
            <SelectItem value="HIGH">High</SelectItem>
            <SelectItem value="NORMAL">Normal</SelectItem>
            <SelectItem value="LOW">Low</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.statusId}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, statusId: value })
          }
        >
          <SelectTrigger className="h-8 w-[140px] text-xs" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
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

        <Select
          value={filters.dueFilter}
          onValueChange={(value) =>
            onFiltersChange({
              ...filters,
              dueFilter: value as DueFilterOption,
            })
          }
        >
          <SelectTrigger className="h-8 w-[136px] text-xs" aria-label="Filter by due date">
            <SelectValue placeholder="Due date" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All dates</SelectItem>
            <SelectItem value="OVERDUE">Overdue</SelectItem>
            <SelectItem value="TODAY">Due today</SelectItem>
            <SelectItem value="THIS_WEEK">Due this week</SelectItem>
            <SelectItem value="UNSCHEDULED">No dates</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.sortBy}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, sortBy: value as TaskSortOption })
          }
        >
          <SelectTrigger className="h-8 w-[136px] text-xs" aria-label="Sort tasks">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="order">Manual order</SelectItem>
            <SelectItem value="priority">Priority</SelectItem>
            <SelectItem value="dueDate">Due date</SelectItem>
            <SelectItem value="startDate">Start date</SelectItem>
            <SelectItem value="title">Title (A–Z)</SelectItem>
            <SelectItem value="createdAt">Newest first</SelectItem>
          </SelectContent>
        </Select>

        {showGroupBy && activeView === "BOARD" && (
          <Select
            value={filters.groupBy}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, groupBy: value as KanbanGroupBy })
            }
          >
            <SelectTrigger className="h-8 w-[138px] text-xs" aria-label="Group board by">
              <SelectValue placeholder="Group by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="status">Group: Status</SelectItem>
              <SelectItem value="priority">Group: Priority</SelectItem>
            </SelectContent>
          </Select>
        )}

        {hasActiveFilter && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() =>
              onFiltersChange({
                ...DEFAULT_TASK_FILTERS,
                groupBy: filters.groupBy,
              })
            }
            className="gap-1 text-xs text-muted-foreground"
          >
            <RotateCcw className="size-3" />
            <span>Reset</span>
          </Button>
        )}
      </div>
    </div>
  );
}
