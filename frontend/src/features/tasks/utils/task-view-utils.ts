import type {
  CustomField,
  CustomStatus,
  Task,
  TaskPriority,
  ViewType,
  WorkspaceMember,
} from "@/types";

export type ActiveTaskView = Extract<
  ViewType,
  "LIST" | "BOARD" | "CALENDAR" | "TIMELINE"
>;

export type DueFilterOption =
  | "ALL"
  | "OVERDUE"
  | "TODAY"
  | "THIS_WEEK"
  | "UNSCHEDULED";

export type TaskSortOption =
  | "order"
  | "priority"
  | "dueDate"
  | "startDate"
  | "title"
  | "createdAt";

export type KanbanGroupBy = "status" | "priority";

export interface TaskFilterState {
  search: string;
  assigneeId: string; // "ALL" | "UNASSIGNED" | userId
  priority: "ALL" | TaskPriority;
  statusId: "ALL" | string;
  dueFilter: DueFilterOption;
  sortBy: TaskSortOption;
  groupBy: KanbanGroupBy;
}

export const DEFAULT_TASK_FILTERS: TaskFilterState = {
  search: "",
  assigneeId: "ALL",
  priority: "ALL",
  statusId: "ALL",
  dueFilter: "ALL",
  sortBy: "order",
  groupBy: "status",
};

const PRIORITY_RANK: Record<TaskPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3,
};

export function filterAndSortTasks(
  tasks: readonly Task[],
  filters: TaskFilterState,
  statuses: readonly CustomStatus[]
): Task[] {
  const closedIds = new Set(
    statuses
      .filter((s) => s.category === "DONE" || s.category === "CLOSED")
      .map((s) => s.id)
  );
  const query = filters.search.trim().toLowerCase();

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const endOfToday = startOfToday + 24 * 60 * 60 * 1000 - 1;
  const endOfWeek = startOfToday + 7 * 24 * 60 * 60 * 1000 - 1;

  const filtered = tasks.filter((task) => {
    if (task.isArchived) return false;

    if (query) {
      const titleMatch = task.title.toLowerCase().includes(query);
      const descMatch = task.description.toLowerCase().includes(query);
      const tagMatch = task.tags.some((t) => t.toLowerCase().includes(query));
      const keyMatch = task.key.toLowerCase().includes(query);
      if (!titleMatch && !descMatch && !tagMatch && !keyMatch) return false;
    }

    if (filters.priority !== "ALL" && task.priority !== filters.priority) {
      return false;
    }

    if (filters.statusId !== "ALL" && task.statusId !== filters.statusId) {
      return false;
    }

    if (filters.assigneeId === "UNASSIGNED") {
      if (task.assigneeIds.length > 0) return false;
    } else if (filters.assigneeId !== "ALL") {
      if (!task.assigneeIds.includes(filters.assigneeId)) return false;
    }

    if (filters.dueFilter !== "ALL") {
      const dueMs = task.dueDate ? new Date(task.dueDate).getTime() : null;
      const startMs = task.startDate
        ? new Date(task.startDate).getTime()
        : null;
      if (filters.dueFilter === "UNSCHEDULED") {
        if (dueMs !== null || startMs !== null) return false;
      } else if (filters.dueFilter === "OVERDUE") {
        if (dueMs === null || dueMs >= startOfToday || closedIds.has(task.statusId)) {
          return false;
        }
      } else if (filters.dueFilter === "TODAY") {
        if (dueMs === null || dueMs < startOfToday || dueMs > endOfToday) {
          return false;
        }
      } else if (filters.dueFilter === "THIS_WEEK") {
        if (dueMs === null || dueMs < startOfToday || dueMs > endOfWeek) {
          return false;
        }
      }
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case "priority":
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.order - b.order;
      case "dueDate": {
        const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return aDue - bDue || a.order - b.order;
      }
      case "startDate": {
        const aStart = a.startDate
          ? new Date(a.startDate).getTime()
          : a.dueDate
          ? new Date(a.dueDate).getTime()
          : Number.MAX_SAFE_INTEGER;
        const bStart = b.startDate
          ? new Date(b.startDate).getTime()
          : b.dueDate
          ? new Date(b.dueDate).getTime()
          : Number.MAX_SAFE_INTEGER;
        return aStart - bStart || a.order - b.order;
      }
      case "title":
        return a.title.localeCompare(b.title);
      case "createdAt":
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case "order":
      default:
        return a.order - b.order || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
  });
}

export function canUserChangeTaskStatus(
  task: Task,
  userId: string | undefined,
  canUpdateTask: boolean,
  isOwner: boolean
): boolean {
  if (!canUpdateTask || !userId) return false;
  if (task.assigneeIds.length > 0) {
    return task.assigneeIds.includes(userId);
  }
  return task.reporterId === userId || isOwner;
}

export function canUserEditTaskFields(
  task: Task,
  userId: string | undefined,
  canUpdateTask: boolean,
  isOwner: boolean
): boolean {
  if (!canUpdateTask || !userId) return false;
  return task.reporterId === userId || isOwner;
}

export function resolveTaskAssignees(
  task: Task,
  members: readonly WorkspaceMember[]
) {
  return Array.from(new Set(task.assigneeIds))
    .map((id) => members.find((m) => m.userId === id)?.user)
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
}

export function formatMinutesCompact(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export function resolveVisibleCustomFieldDisplay(
  task: Task,
  customFields: readonly CustomField[]
): Array<{ id: string; name: string; display: string }> {
  const out: Array<{ id: string; name: string; display: string }> = [];
  for (const fv of task.customFieldValues ?? []) {
    if (fv.value === null || fv.value === undefined || fv.value === "") continue;
    const def = customFields.find((f) => f.id === fv.fieldId);
    if (!def) continue;
    let display = String(fv.value);
    if (def.type === "CHECKBOX") {
      display = fv.value ? "Yes" : "No";
    } else if (def.type === "DROPDOWN" && def.options) {
      const opt = def.options.find((o) => o.id === fv.value || o.label === fv.value);
      if (opt) display = opt.label;
    } else if (def.type === "CURRENCY") {
      display = `$${fv.value}`;
    }
    out.push({ id: def.id, name: def.name, display });
  }
  return out;
}

export function getDependencyScheduleConflicts(
  task: Task,
  taskMap: ReadonlyMap<string, Task>
): Task[] {
  if (!task.dependencyTaskIds?.length) return [];
  const taskStartMs = task.startDate
    ? new Date(task.startDate).setHours(0, 0, 0, 0)
    : task.dueDate
    ? new Date(task.dueDate).setHours(0, 0, 0, 0)
    : null;
  if (taskStartMs === null) return [];

  const conflicts: Task[] = [];
  for (const depId of task.dependencyTaskIds) {
    const blocker = taskMap.get(depId);
    if (!blocker) continue;
    const blockerEndRaw = blocker.dueDate ?? blocker.startDate;
    if (!blockerEndRaw) continue;
    const blockerEndMs = new Date(blockerEndRaw).setHours(0, 0, 0, 0);
    if (blockerEndMs > taskStartMs) {
      conflicts.push(blocker);
    }
  }
  return conflicts;
}
