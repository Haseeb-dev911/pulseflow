"use client";

import * as React from "react";
import Link from "next/link";
import { CheckSquare, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { QuickCreateDialog } from "@/components/layout/quick-create-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";

export default function MyTasksPage() {
  const user = useAuthStore((state) => state.user);
  const { can } = usePermissionCheck();
  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);
  const lists = useWorkspaceStore((state) => state.lists);
  const updateTask = useWorkspaceStore((state) => state.updateTask);

  const [createOpen, setCreateOpen] = React.useState(false);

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
    () => statuses.find((s) => s.category === "DONE") ?? statuses[statuses.length - 1],
    [statuses]
  );
  const activeStatus = React.useMemo(
    () => statuses.find((s) => s.category === "ACTIVE") ?? statuses[0],
    [statuses]
  );

  const assignedTasks = React.useMemo(() => {
    if (!user) return [];
    return tasks.filter((t) => t.assigneeIds.includes(user.id));
  }, [tasks, user]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Tasks"
        description="Personal task queue across all spaces and lists. Multi-view grouping and inline detail drawers arrive in Phase 2."
        icon={CheckSquare}
        badge="Phase 2 · Task Views"
        actions={
          <PermissionGuard
            permission="task:create"
            mode="disable"
            disabledTooltip="Your role cannot create tasks"
          >
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-3.5" />
              <span>New task</span>
            </Button>
          </PermissionGuard>
        }
      />

      {assignedTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks assigned to you"
          description="Create a task or explore Spaces to pick up open sprint items."
          actionLabel="Browse Spaces"
          actionHref="/spaces"
        />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {assignedTasks.map((task) => {
            const status = statuses.find((s) => s.id === task.statusId);
            const list = lists.find((l) => l.id === task.listId);
            const isDone = closedStatusIds.has(task.statusId);

            return (
              <div
                key={task.id}
                className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PermissionGuard
                    permission="task:update"
                    mode="disable"
                    disabledTooltip="Your role cannot update task status"
                  >
                    <Checkbox
                      checked={isDone}
                      onCheckedChange={async () => {
                        if (!can("task:update")) return;
                        const next = isDone ? activeStatus : doneStatus;
                        if (!next) return;
                        await updateTask(task.id, { statusId: next.id });
                        toast.success(`Updated ${task.key} to ${next.name}`);
                      }}
                      aria-label={`Toggle ${task.key}`}
                    />
                  </PermissionGuard>
                  <span className="font-mono text-xs text-muted-foreground">
                    {task.key}
                  </span>
                  <Link
                    href={`/spaces?spaceId=${task.spaceId}&listId=${task.listId}&taskId=${task.id}`}
                    className={cn(
                      "truncate text-sm font-medium text-foreground hover:text-primary",
                      isDone && "line-through text-muted-foreground"
                    )}
                  >
                    {task.title}
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0">
                  {list && (
                    <Badge variant="secondary" className="text-[11px]">
                      {list.name}
                    </Badge>
                  )}
                  {status && (
                    <Badge variant="outline" className="gap-1.5 text-[11px]">
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: status.color }}
                      />
                      <span>{status.name}</span>
                    </Badge>
                  )}
                  <Badge variant="outline" className="font-mono text-[10.5px]">
                    {task.priority}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <QuickCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultTab="task"
      />
    </div>
  );
}
