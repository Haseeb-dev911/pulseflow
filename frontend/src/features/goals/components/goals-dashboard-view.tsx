"use client";

import * as React from "react";
import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  Lock,
  Plus,
  Search,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermission } from "@/features/permissions";
import { TaskDetailDialog } from "@/features/tasks/components/task-detail-dialog";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Goal } from "@/types";
import * as goalService from "../services/goal-service";
import { GoalDetailDrawer } from "./goal-detail-drawer";
import { GoalFormDialog } from "./goal-form-dialog";

type GoalTab = "ALL" | "MY_GOALS" | "OVERDUE" | "COMPLETED" | "ARCHIVED";

export function GoalsDashboardView() {
  const currentUser = useAuthStore((s) => s.user);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const goals = useWorkspaceStore((s) => s.goals);
  const members = useWorkspaceStore((s) => s.members);
  const teams = useWorkspaceStore((s) => s.teams);
  const spaces = useWorkspaceStore((s) => s.spaces);
  const tasks = useWorkspaceStore((s) => s.tasks);
  const upsertGoalFromSocket = useWorkspaceStore((s) => s.upsertGoalFromSocket);
  const removeGoalFromSocket = useWorkspaceStore((s) => s.removeGoalFromSocket);

  const canManageGoals = usePermission("goal:manage");

  const [nowMs] = React.useState(() => Date.now());
  const [tab, setTab] = React.useState<GoalTab>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [archivedGoals, setArchivedGoals] = React.useState<Goal[]>([]);
  const [loadingArchived, setLoadingArchived] = React.useState(false);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingGoal, setEditingGoal] = React.useState<Goal | null>(null);
  const [selectedGoalId, setSelectedGoalId] = React.useState<string | null>(
    null
  );
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    if (!activeWorkspaceId || tab !== "ARCHIVED") return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoadingArchived(true);
        return goalService.listGoals(activeWorkspaceId, { isArchived: true });
      })
      .then((res) => {
        if (active) setArchivedGoals(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingArchived(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId, tab]);

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.userId, m.user])),
    [members]
  );

  const activeGoals = React.useMemo(
    () => goals.filter((g) => !g.isArchived),
    [goals]
  );

  const stats = React.useMemo(() => {
    const total = activeGoals.length;
    const completed = activeGoals.filter(
      (g) => g.status === "COMPLETED"
    ).length;
    const overdue = activeGoals.filter(
      (g) => g.status !== "COMPLETED" && new Date(g.dueDate).getTime() < nowMs
    ).length;
    const active = total - completed;
    const avgProgress =
      total > 0
        ? Math.round(
            activeGoals.reduce((acc, g) => acc + g.progressPercent, 0) / total
          )
        : 0;
    return { total, active, completed, overdue, avgProgress };
  }, [activeGoals, nowMs]);

  const filteredGoals = React.useMemo(() => {
    const pool = tab === "ARCHIVED" ? archivedGoals : activeGoals;
    const q = searchQuery.trim().toLowerCase();
    return pool.filter((g) => {
      if (
        tab === "MY_GOALS" &&
        currentUser &&
        g.ownerId !== currentUser.id &&
        !(g.memberIds ?? []).includes(currentUser.id)
      ) {
        return false;
      }
      if (
        tab === "OVERDUE" &&
        (g.status === "COMPLETED" || new Date(g.dueDate).getTime() >= nowMs)
      ) {
        return false;
      }
      if (tab === "COMPLETED" && g.status !== "COMPLETED") {
        return false;
      }
      if (q) {
        const hay = `${g.title} ${g.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tab, activeGoals, archivedGoals, currentUser, searchQuery, nowMs]);

  const selectedGoal = React.useMemo(() => {
    if (!selectedGoalId) return null;
    return (
      [...activeGoals, ...archivedGoals].find(
        (g) => g.id === selectedGoalId
      ) ?? null
    );
  }, [selectedGoalId, activeGoals, archivedGoals]);

  const handleSaveGoal = async (
    payload: goalService.CreateGoalInput,
    existingId?: string
  ) => {
    if (!activeWorkspaceId) return;
    if (existingId) {
      const updated = await goalService.updateGoal(
        activeWorkspaceId,
        existingId,
        payload
      );
      upsertGoalFromSocket(updated);
      toast.success("Goal updated.");
    } else {
      const created = await goalService.createGoal(activeWorkspaceId, payload);
      upsertGoalFromSocket(created);
      toast.success("Goal created.");
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (!activeWorkspaceId) return;
    try {
      await goalService.deleteGoal(activeWorkspaceId, goalId);
      removeGoalFromSocket(goalId);
      setArchivedGoals((prev) => prev.filter((g) => g.id !== goalId));
      toast.success("Goal deleted.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not delete goal."
      );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Goals"
        description="Align company OKRs, measurable targets, and live PulseFlow delivery."
        icon={Target}
        badge="OKRs"
        actions={
          <PermissionGuard permission="goal:manage" mode="hide">
            <Button
              size="sm"
              onClick={() => {
                setEditingGoal(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              <span>New goal</span>
            </Button>
          </PermissionGuard>
        }
      />

      {/* Goals Overview KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Active Goals"
          value={stats.active}
          icon={Target}
          tone="text-primary"
        />
        <KpiCard
          label="Completed"
          value={stats.completed}
          icon={CheckCircle2}
          tone="text-emerald-500"
        />
        <KpiCard
          label="Overdue"
          value={stats.overdue}
          icon={AlertTriangle}
          tone="text-rose-500"
        />
        <KpiCard
          label="Average Progress"
          value={`${stats.avgProgress}%`}
          icon={TrendingUp}
          tone="text-indigo-500"
        />
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/60 p-1 text-xs">
          {(
            [
              { id: "ALL", label: `All (${activeGoals.length})` },
              { id: "MY_GOALS", label: "My Goals" },
              { id: "OVERDUE", label: `Overdue (${stats.overdue})` },
              { id: "COMPLETED", label: `Completed (${stats.completed})` },
              { id: "ARCHIVED", label: "Archive", icon: Archive },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors",
                tab === item.id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search goals…"
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Goals Grid */}
      {tab === "ARCHIVED" && loadingArchived ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-44 animate-pulse rounded-xl bg-muted" />
          <div className="h-44 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : filteredGoals.length === 0 ? (
        <EmptyState
          icon={Target}
          title={
            tab === "ALL"
              ? "No workspace goals yet"
              : "No goals match this filter"
          }
          description="Create objectives with measurable targets or link workspace tasks to automate progress."
          actionLabel={canManageGoals ? "Create goal" : undefined}
          onAction={
            canManageGoals
              ? () => {
                  setEditingGoal(null);
                  setFormOpen(true);
                }
              : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredGoals.map((goal) => {
            const owner = memberMap.get(goal.ownerId);
            const team = goal.teamId
              ? teams.find((t) => t.id === goal.teamId)
              : undefined;
            const isOverdue =
              goal.status !== "COMPLETED" &&
              new Date(goal.dueDate).getTime() < nowMs;

            return (
              <div
                key={goal.id}
                onClick={() => setSelectedGoalId(goal.id)}
                className="cursor-pointer rounded-xl border border-border bg-card p-5 space-y-4 transition-colors hover:border-primary/40 hover:bg-card/80"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {goal.visibility && goal.visibility !== "WORKSPACE" && (
                        <Lock className="size-3.5 shrink-0 text-amber-500" />
                      )}
                      <h2 className="truncate font-heading text-base font-semibold text-foreground">
                        {goal.title}
                      </h2>
                    </div>
                    {goal.description && (
                      <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">
                        {goal.description}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant={
                      goal.status === "COMPLETED"
                        ? "default"
                        : isOverdue
                          ? "destructive"
                          : goal.status === "ON_TRACK"
                            ? "secondary"
                            : "outline"
                    }
                    className="shrink-0 font-mono text-[10.5px]"
                  >
                    {isOverdue ? "OVERDUE" : goal.status.replace("_", " ")}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Overall progress
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {goal.progressPercent}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        goal.status === "COMPLETED"
                          ? "bg-emerald-500"
                          : isOverdue
                            ? "bg-rose-500"
                            : "bg-primary"
                      )}
                      style={{ width: `${goal.progressPercent}%` }}
                    />
                  </div>
                </div>

                {goal.keyResults.length > 0 && (
                  <div className="space-y-1.5 border-t border-border pt-3">
                    {goal.keyResults.slice(0, 3).map((kr) => (
                      <div
                        key={kr.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate text-foreground">
                          {kr.title}
                        </span>
                        <span className="shrink-0 font-mono text-muted-foreground">
                          {kr.targetType === "BOOLEAN"
                            ? kr.currentValue >= 1
                              ? "Done"
                              : "Pending"
                            : `${kr.currentValue}/${kr.targetValue} ${kr.unit}`}
                        </span>
                      </div>
                    ))}
                    {goal.keyResults.length > 3 && (
                      <p className="text-[11px] text-muted-foreground">
                        +{goal.keyResults.length - 3} more targets
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Avatar className="size-5">
                      <AvatarFallback
                        style={{
                          backgroundColor: owner?.avatarColor ?? "#6366f1",
                        }}
                        className="text-[9px] font-semibold text-white"
                      >
                        {owner?.initials ?? "PF"}
                      </AvatarFallback>
                    </Avatar>
                    <span>{owner?.name ?? "Owner"}</span>
                    {team && (
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <Users className="size-2.5" />
                        <span>{team.name}</span>
                      </Badge>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3" />
                    Due {new Date(goal.dueDate).toLocaleDateString()}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Goal Progress Activity Summary */}
      {activeGoals.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recent Goal Updates
          </h3>
          <div className="mt-2.5 divide-y divide-border">
            {[...activeGoals]
              .sort(
                (a, b) =>
                  new Date(b.updatedAt).getTime() -
                  new Date(a.updatedAt).getTime()
              )
              .slice(0, 4)
              .map((g) => (
                <div
                  key={g.id}
                  onClick={() => setSelectedGoalId(g.id)}
                  className="flex cursor-pointer items-center justify-between gap-2 py-2 text-xs hover:text-primary"
                >
                  <span className="truncate font-medium">{g.title}</span>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {g.progressPercent}% ·{" "}
                    {new Date(g.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      <GoalFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        goal={editingGoal}
        currentUserId={currentUser?.id ?? ""}
        members={members}
        teams={teams}
        spaces={spaces}
        tasks={tasks}
        onSubmit={handleSaveGoal}
      />

      <GoalDetailDrawer
        open={Boolean(selectedGoal)}
        onOpenChange={(open) => {
          if (!open) setSelectedGoalId(null);
        }}
        goal={selectedGoal}
        workspaceId={activeWorkspaceId ?? ""}
        currentUserId={currentUser?.id ?? ""}
        canManageGoals={canManageGoals}
        members={members}
        teams={teams}
        tasks={tasks}
        onGoalUpdated={(updated) => {
          upsertGoalFromSocket(updated);
          if (updated.isArchived) {
            setArchivedGoals((prev) =>
              prev.some((g) => g.id === updated.id)
                ? prev.map((g) => (g.id === updated.id ? updated : g))
                : [updated, ...prev]
            );
          } else {
            setArchivedGoals((prev) =>
              prev.filter((g) => g.id !== updated.id)
            );
          }
        }}
        onEditClick={(g) => {
          setEditingGoal(g);
          setFormOpen(true);
        }}
        onDeleteGoal={handleDeleteGoal}
        onOpenTask={(tid) => setSelectedTaskId(tid)}
      />

      <TaskDetailDialog
        taskId={selectedTaskId}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 font-heading text-2xl font-bold text-foreground">
          {value}
        </p>
      </div>
      <div className="flex size-10 items-center justify-center rounded-lg bg-muted/60">
        <Icon className={cn("size-5", tone)} />
      </div>
    </div>
  );
}
