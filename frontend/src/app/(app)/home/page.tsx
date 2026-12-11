"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileText,
  FolderPlus,
  Layers,
  MessageSquare,
  Plus,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import {
  QuickCreateDialog,
  type QuickCreateTab,
} from "@/components/layout/quick-create-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useNavigationState } from "@/features/navigation/hooks/use-navigation-state";
import {
  PermissionGuard,
  ROLE_LABELS,
  usePermissionCheck,
} from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Task, TaskPriority } from "@/types";
import { cn } from "@/lib/utils";

const PRIORITY_STYLES: Record<TaskPriority, { label: string; dot: string }> = {
  URGENT: { label: "Urgent", dot: "bg-red-500" },
  HIGH: { label: "High", dot: "bg-amber-500" },
  NORMAL: { label: "Normal", dot: "bg-blue-500" },
  LOW: { label: "Low", dot: "bg-slate-400" },
};

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatDueLabel(iso?: string): string {
  if (!iso) return "No due date";
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatShortTime(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export default function HomePage() {
  const user = useAuthStore((state) => state.user);
  const { role, permissions, can } = usePermissionCheck();
  const { favorites, toggleFavorite } = useNavigationState();

  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const spaces = useWorkspaceStore((state) => state.spaces);
  const lists = useWorkspaceStore((state) => state.lists);
  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const notifications = useWorkspaceStore((state) => state.notifications);
  const docs = useWorkspaceStore((state) => state.docs);
  const members = useWorkspaceStore((state) => state.members);
  const recentComments = useWorkspaceStore((state) => state.recentComments);
  const updateTask = useWorkspaceStore((state) => state.updateTask);
  const markNotificationRead = useWorkspaceStore(
    (state) => state.markNotificationRead
  );

  const [scope, setScope] = React.useState<"mine" | "workspace">("mine");
  const [quickCreateOpen, setQuickCreateOpen] = React.useState(false);
  const [quickCreateTab, setQuickCreateTab] =
    React.useState<QuickCreateTab>("task");

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId),
    [workspaces, activeWorkspaceId]
  );

  const resolveActor = React.useCallback(
    (userId?: string) => {
      const found = userId
        ? members.find((m) => m.userId === userId)?.user
        : undefined;
      return (
        found ?? {
          name: "Workspace Member",
          avatarColor: "#6366F1",
          initials: "PF",
        }
      );
    },
    [members]
  );

  const now = React.useMemo(() => new Date(), []);
  const todayFormatted = React.useMemo(
    () =>
      now.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
    [now]
  );

  const doneStatus = React.useMemo(
    () =>
      statuses.find((s) => s.category === "DONE") ??
      statuses.find((s) => s.category === "CLOSED"),
    [statuses]
  );
  const activeFallbackStatus = React.useMemo(
    () =>
      statuses.find((s) => s.category === "ACTIVE") ??
      statuses.find((s) => s.category === "NOT_STARTED"),
    [statuses]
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

  const scopedTasks = React.useMemo(() => {
    if (scope === "workspace" || !user) return tasks;
    return tasks.filter(
      (t) => t.assigneeIds.includes(user.id) || t.reporterId === user.id
    );
  }, [tasks, scope, user]);

  const { todayTasks, overdueTasks, upcomingTasks } = React.useMemo(() => {
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const endOfToday = startOfToday + 24 * 60 * 60 * 1000 - 1;

    const overdue: Task[] = [];
    const today: Task[] = [];
    const upcoming: Task[] = [];

    for (const task of scopedTasks) {
      if (closedStatusIds.has(task.statusId)) continue;
      const status = statuses.find((s) => s.id === task.statusId);
      const dueMs = task.dueDate ? new Date(task.dueDate).getTime() : null;

      if (dueMs !== null && dueMs < startOfToday) {
        overdue.push(task);
      } else if (
        (dueMs !== null && dueMs >= startOfToday && dueMs <= endOfToday) ||
        status?.category === "ACTIVE" ||
        status?.category === "REVIEW"
      ) {
        today.push(task);
      } else {
        upcoming.push(task);
      }
    }

    return {
      todayTasks: today,
      overdueTasks: overdue,
      upcomingTasks: upcoming,
    };
  }, [scopedTasks, closedStatusIds, statuses, now]);

  const workspaceStats = React.useMemo(() => {
    const open = tasks.filter((t) => !closedStatusIds.has(t.statusId)).length;
    const completed = tasks.filter((t) => closedStatusIds.has(t.statusId)).length;
    const inReview = tasks.filter((t) => {
      const st = statuses.find((s) => s.id === t.statusId);
      return st?.category === "REVIEW";
    }).length;
    return { open, completed, inReview };
  }, [tasks, statuses, closedStatusIds]);

  const myNotifications = React.useMemo(() => {
    if (!user) return notifications.slice(0, 4);
    const mine = notifications.filter((n) => n.recipientId === user.id);
    return (mine.length > 0 ? mine : notifications).slice(0, 4);
  }, [notifications, user]);

  const relevantComments = React.useMemo(() => {
    const workspaceTaskIds = new Set(tasks.map((t) => t.id));
    const inWorkspace = recentComments.filter((c) =>
      workspaceTaskIds.has(c.taskId)
    );
    const prioritized = inWorkspace.filter((c) => {
      if (!user) return true;
      const parentTask = tasks.find((t) => t.id === c.taskId);
      return (
        c.mentions.includes(user.id) ||
        (parentTask?.assigneeIds.includes(user.id) ?? false) ||
        c.authorId === user.id
      );
    });
    return (prioritized.length > 0 ? prioritized : inWorkspace).slice(0, 3);
  }, [recentComments, tasks, user]);

  const recentActivity = React.useMemo(() => {
    const taskEvents = tasks.map((t) => {
      const actor = resolveActor(t.assigneeIds[0] ?? t.reporterId);
      const status = statuses.find((s) => s.id === t.statusId);
      return {
        id: `act-${t.id}`,
        title: `${t.key} updated`,
        detail: t.title,
        meta: status?.name ?? "Task",
        actor,
        timestamp: t.updatedAt,
        href: `/spaces?spaceId=${t.spaceId}&listId=${t.listId}`,
      };
    });

    const docEvents = docs.map((d) => {
      const actor = resolveActor(d.authorId);
      return {
        id: `act-${d.id}`,
        title: "Doc updated",
        detail: d.title,
        meta: "Doc",
        actor,
        timestamp: d.updatedAt,
        href: `/docs?docId=${d.id}`,
      };
    });

    return [...taskEvents, ...docEvents]
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, 6);
  }, [tasks, docs, statuses, resolveActor]);

  const handleToggleTaskComplete = async (task: Task) => {
    if (!can("task:update")) {
      toast.error("Your role cannot update task statuses.");
      return;
    }
    const isCompleted = closedStatusIds.has(task.statusId);
    const nextStatus = isCompleted ? activeFallbackStatus : doneStatus;
    if (!nextStatus) return;

    await updateTask(task.id, { statusId: nextStatus.id });
    toast.success(
      isCompleted
        ? `Reopened "${task.title}" (${nextStatus.name})`
        : `Completed "${task.title}"`
    );
  };

  const openCreate = (tab: QuickCreateTab) => {
    setQuickCreateTab(tab);
    setQuickCreateOpen(true);
  };

  const firstName = user?.name.split(" ")[0] ?? "there";

  const renderTaskRow = (task: Task, isOverdue = false) => {
    const status = statuses.find((s) => s.id === task.statusId);
    const list = lists.find((l) => l.id === task.listId);
    const priority = PRIORITY_STYLES[task.priority];
    const isDone = closedStatusIds.has(task.statusId);
    const completedSubtasks = task.subtasks.filter((st) => st.completed).length;

    return (
      <div
        key={task.id}
        className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          {can("task:update") &&
            user &&
            task.assigneeIds.includes(user.id) && (
              <Checkbox
                checked={isDone}
                onCheckedChange={() => handleToggleTaskComplete(task)}
                aria-label={`Mark ${task.title} complete`}
                className="mt-0.5 sm:mt-0"
              />
            )}

          <Link
            href={`/spaces?spaceId=${task.spaceId}&listId=${task.listId}&taskId=${task.id}`}
            className={cn(
              "min-w-0 truncate text-[13.5px] font-medium text-foreground hover:text-primary",
              isDone && "line-through text-muted-foreground"
            )}
          >
            {task.title}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-7 sm:shrink-0 sm:pl-0">
          {task.subtasks.length > 0 && (
            <span className="font-mono text-[11px] text-muted-foreground">
              {completedSubtasks}/{task.subtasks.length}
            </span>
          )}

          {list && (
            <Link
              href={`/spaces?spaceId=${task.spaceId}&listId=${list.id}`}
              className="max-w-32 truncate rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {list.name}
            </Link>
          )}

          {status && (
            <Badge
              variant="outline"
              className="h-5 gap-1.5 px-2 text-[11px] font-medium"
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: status.color }}
              />
              <span>{status.name}</span>
            </Badge>
          )}

          <span
            title={`Priority: ${priority.label}`}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
          >
            <span className={cn("size-2 rounded-full", priority.dot)} />
            <span className="hidden md:inline">{priority.label}</span>
          </span>

          {task.dueDate && (
            <span
              className={cn(
                "font-mono text-[11px]",
                isOverdue ? "font-medium text-destructive" : "text-muted-foreground"
              )}
            >
              {formatDueLabel(task.dueDate)}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Action Strip */}
      <section className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {todayFormatted}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              {getGreeting(now.getHours())}, {firstName}
            </h1>
            {activeWorkspace && (
              <Badge variant="secondary" className="text-xs font-medium">
                {activeWorkspace.name}
              </Badge>
            )}
          </div>
          <p className="mt-1 max-w-[68ch] text-[13px] text-muted-foreground">
            Review priority work, catch up on mentions, and jump directly into active spaces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PermissionGuard permission="task:create" mode="hide">
            <Button size="sm" onClick={() => openCreate("task")}>
              <Plus className="size-3.5" />
              <span>New task</span>
            </Button>
          </PermissionGuard>

          <PermissionGuard permission="space:create" mode="hide">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openCreate("space")}
            >
              <FolderPlus className="size-3.5" />
              <span>New space</span>
            </Button>
          </PermissionGuard>

          <Button size="sm" variant="outline" asChild>
            <Link href="/my-tasks">
              <CheckSquare className="size-3.5" />
              <span>My Tasks</span>
            </Link>
          </Button>

          <Button size="sm" variant="ghost" asChild>
            <Link href="/spaces">
              <Layers className="size-3.5" />
              <span>Spaces</span>
            </Link>
          </Button>
        </div>
      </section>

      {/* Main Asymmetric Operational Layout */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Primary Column: Task Agenda + Notifications/Mentions */}
        <div className="min-w-0 space-y-6">
          <section className="rounded-xl border border-border bg-card">
            <Tabs defaultValue="today" className="w-full">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                <TabsList>
                  <TabsTrigger value="today" className="gap-1.5 text-xs">
                    <CheckCircle2 className="size-3.5" />
                    <span>Today</span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">
                      {todayTasks.length}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="overdue" className="gap-1.5 text-xs">
                    <AlertTriangle className="size-3.5" />
                    <span>Overdue</span>
                    <span
                      className={cn(
                        "font-mono text-[10.5px]",
                        overdueTasks.length > 0
                          ? "font-semibold text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {overdueTasks.length}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="upcoming" className="gap-1.5 text-xs">
                    <CalendarClock className="size-3.5" />
                    <span>Upcoming</span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">
                      {upcomingTasks.length}
                    </span>
                  </TabsTrigger>
                </TabsList>

                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setScope("mine")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium transition-colors",
                      scope === "mine"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Assigned to me
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("workspace")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium transition-colors",
                      scope === "workspace"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    All workspace
                  </button>
                </div>
              </div>

              <TabsContent value="today" className="mt-0 divide-y divide-border">
                {todayTasks.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      compact
                      icon={CheckCircle2}
                      title="No active focus tasks for today"
                      description={
                        scope === "mine"
                          ? "Switch to All workspace tasks or create a new task to plan your day."
                          : "All active tasks are currently completed or scheduled ahead."
                      }
                      actionLabel={
                        scope === "mine" ? "View all workspace" : undefined
                      }
                      onAction={
                        scope === "mine"
                          ? () => setScope("workspace")
                          : undefined
                      }
                    />
                  </div>
                ) : (
                  todayTasks.map((task) => renderTaskRow(task, false))
                )}
              </TabsContent>

              <TabsContent
                value="overdue"
                className="mt-0 divide-y divide-border"
              >
                {overdueTasks.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      compact
                      icon={Clock}
                      title="No overdue tasks"
                      description="Everything in your current view is on schedule."
                    />
                  </div>
                ) : (
                  overdueTasks.map((task) => renderTaskRow(task, true))
                )}
              </TabsContent>

              <TabsContent
                value="upcoming"
                className="mt-0 divide-y divide-border"
              >
                {upcomingTasks.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      compact
                      icon={CalendarClock}
                      title="No upcoming scheduled tasks"
                      description="Add due dates to backlog tasks to see your upcoming delivery horizon."
                    />
                  </div>
                ) : (
                  upcomingTasks.map((task) => renderTaskRow(task, false))
                )}
              </TabsContent>
            </Tabs>
          </section>

          {/* Notifications & Assigned Comments Preview */}
          <section className="rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Bell className="size-4 text-muted-foreground" />
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  Notifications & assigned comments
                </h2>
              </div>
              <Button variant="ghost" size="xs" asChild>
                <Link href="/inbox">Open Inbox</Link>
              </Button>
            </div>

            <div className="divide-y divide-border">
              {myNotifications.map((notification) => {
                const actor = members.find(
                  (m) => m.userId === notification.actorId
                )?.user;
                return (
                  <div
                    key={notification.id}
                    className={cn(
                      "flex items-start justify-between gap-3 px-4 py-3",
                      !notification.isRead && "bg-accent/25"
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Avatar className="mt-0.5 size-6 shrink-0">
                        <AvatarFallback
                          className="text-[10px] font-semibold text-white"
                          style={{
                            backgroundColor: actor?.avatarColor ?? "#6366F1",
                          }}
                        >
                          {actor?.initials ?? "PF"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!notification.isRead && (
                            <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                          )}
                          <p className="truncate text-[13px] font-medium text-foreground">
                            {notification.title}
                          </p>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                          {notification.message}
                        </p>
                      </div>
                    </div>

                    {!notification.isRead ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={async () => {
                          await markNotificationRead(notification.id);
                          toast.success("Marked as read");
                        }}
                        className="shrink-0 text-xs"
                      >
                        <Check className="size-3.5" />
                        <span>Mark read</span>
                      </Button>
                    ) : (
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatShortTime(notification.createdAt)}
                      </span>
                    )}
                  </div>
                );
              })}

              {relevantComments.map((comment) => {
                const author =
                  comment.author ??
                  members.find((m) => m.userId === comment.authorId)?.user;
                const task = tasks.find((t) => t.id === comment.taskId);
                const taskLabel = task?.title;
                const taskHref = task
                  ? `/spaces?spaceId=${task.spaceId}&listId=${task.listId}&taskId=${task.id}`
                  : undefined;
                return (
                  <div
                    key={comment.id}
                    className="flex items-start gap-2.5 px-4 py-3"
                  >
                    <MessageSquare className="mt-1 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          {author?.name ?? "Teammate"}
                        </span>
                        {taskLabel && taskHref ? (
                          <Link
                            href={taskHref}
                            className="max-w-52 truncate text-[11px] font-medium text-primary hover:underline"
                          >
                            {taskLabel}
                          </Link>
                        ) : null}
                        <span className="text-[11px] text-muted-foreground">
                          {formatShortTime(comment.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {comment.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Secondary Right Rail */}
        <aside className="space-y-5">
          {/* Role & Workspace Pulse */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Workspace pulse
              </h2>
              <Badge variant="outline" className="font-mono text-[10.5px]">
                {role ?? "MEMBER"}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                <div className="font-mono text-lg font-semibold tabular-nums text-foreground">
                  {workspaceStats.open}
                </div>
                <div className="text-[11px] text-muted-foreground">Open</div>
              </div>
              <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                <div className="font-mono text-lg font-semibold tabular-nums text-foreground">
                  {workspaceStats.inReview}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  In review
                </div>
              </div>
              <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                <div className="font-mono text-lg font-semibold tabular-nums text-foreground">
                  {workspaceStats.completed}
                </div>
                <div className="text-[11px] text-muted-foreground">Done</div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
              <span className="text-muted-foreground">
                {role ? ROLE_LABELS[role] : "Workspace Member"}
              </span>
              <Link
                href="/settings"
                className="font-medium text-primary hover:underline"
              >
                {permissions.length} permissions
              </Link>
            </div>
          </div>

          {/* Favorites */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Favorites
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground">
                {favorites.length}
              </span>
            </div>

            {favorites.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Star a space or list in the sidebar to pin quick shortcuts here.
              </p>
            ) : (
              <div className="space-y-1">
                {favorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60"
                  >
                    <Link
                      href={fav.href}
                      className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-medium text-foreground"
                    >
                      <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" />
                      <span className="truncate">{fav.label}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        toggleFavorite(fav);
                        toast.success(`Removed "${fav.label}" from favorites`);
                      }}
                      aria-label={`Unpin ${fav.label}`}
                      className="opacity-0 text-muted-foreground hover:text-foreground group-hover:opacity-100"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Activity className="size-3.5 text-muted-foreground" />
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  Recent activity
                </h2>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {spaces.length} spaces
              </span>
            </div>

            <div className="space-y-3">
              {recentActivity.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-start gap-2.5 rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-muted/60"
                >
                  <Avatar className="mt-0.5 size-6 shrink-0">
                    <AvatarFallback
                      className="text-[10px] font-semibold text-white"
                      style={{ backgroundColor: item.actor.avatarColor }}
                    >
                      {item.actor.initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-foreground">
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[10.5px] text-muted-foreground">
                        {formatShortTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Quick Docs Shortcut */}
          {can("doc:view") && docs.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Pinned docs
                </span>
                <Link
                  href="/docs"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  All docs
                </Link>
              </div>
              <div className="space-y-1.5">
                {docs.slice(0, 2).map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/docs?docId=${doc.id}`}
                    className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
                  >
                    <FileText className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate">{doc.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      <QuickCreateDialog
        open={quickCreateOpen}
        onOpenChange={setQuickCreateOpen}
        defaultTab={quickCreateTab}
      />
    </div>
  );
}
