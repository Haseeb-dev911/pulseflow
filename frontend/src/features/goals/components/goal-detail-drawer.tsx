"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  History,
  Lock,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type {
  Goal,
  GoalKeyResult,
  GoalProgressHistory,
  Task,
  Team,
  WorkspaceMember,
} from "@/types";
import * as goalService from "../services/goal-service";

interface GoalDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Goal | null;
  workspaceId: string;
  currentUserId: string;
  canManageGoals: boolean;
  members: WorkspaceMember[];
  teams: Team[];
  tasks: Task[];
  onGoalUpdated: (goal: Goal) => void;
  onEditClick: (goal: Goal) => void;
  onDeleteGoal: (goalId: string) => Promise<void>;
  onOpenTask: (taskId: string) => void;
}

function formatTargetValue(kr: GoalKeyResult, value: number): string {
  const t = kr.targetType ?? "NUMBER";
  if (t === "CURRENCY") {
    return `${kr.currencyCode ?? "USD"} ${value.toLocaleString()}`;
  }
  if (t === "PERCENTAGE") return `${value}%`;
  if (t === "BOOLEAN") return value >= 1 ? "Done" : "Pending";
  return `${value} ${kr.unit}`;
}

function computeTargetBarPercent(kr: GoalKeyResult): number {
  if ((kr.targetType ?? "NUMBER") === "BOOLEAN") {
    return kr.currentValue >= 1 ? 100 : 0;
  }
  const start = kr.startValue ?? 0;
  const span = kr.targetValue - start;
  if (span === 0) return kr.currentValue >= kr.targetValue ? 100 : 0;
  return Math.max(
    0,
    Math.min(100, Math.round(((kr.currentValue - start) / span) * 100))
  );
}

export function GoalDetailDrawer({
  open,
  onOpenChange,
  goal,
  workspaceId,
  currentUserId,
  canManageGoals,
  members,
  teams,
  tasks,
  onGoalUpdated,
  onEditClick,
  onDeleteGoal,
  onOpenTask,
}: GoalDetailDrawerProps) {
  const [nowMs] = React.useState(() => Date.now());
  const [history, setHistory] = React.useState<GoalProgressHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(false);
  const [targetEdits, setTargetEdits] = React.useState<Record<string, string>>(
    {}
  );
  const [savingTargetId, setSavingTargetId] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    if (!open || !goal || !workspaceId) return;
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setLoadingHistory(true);
        return goalService.listGoalHistory(workspaceId, goal.id);
      })
      .then((res) => {
        if (active) setHistory(res);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [open, goal, workspaceId]);

  // Build SVG polyline points for progress over time
  const chartPoints = React.useMemo(() => {
    if (history.length === 0) return "";
    if (history.length === 1) {
      const y = 60 - (history[0].progressPercent / 100) * 50;
      return `10,${y} 290,${y}`;
    }
    return history
      .map((item, idx) => {
        const x = 10 + (idx / (history.length - 1)) * 280;
        const y = 60 - (item.progressPercent / 100) * 50;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [history]);

  if (!goal) return null;

  const memberMap = new Map(members.map((m) => [m.userId, m.user]));
  const owner = memberMap.get(goal.ownerId);
  const team = goal.teamId ? teams.find((t) => t.id === goal.teamId) : undefined;
  const isOverdue =
    goal.status !== "COMPLETED" && new Date(goal.dueDate).getTime() < nowMs;
  const canUpdateAssignedTargets =
    canManageGoals ||
    goal.ownerId === currentUserId ||
    (goal.memberIds ?? []).includes(currentUserId);

  const linkedGoalTasks = tasks.filter((t) => goal.linkedTaskIds.includes(t.id));

  const handleSaveTargetValue = async (
    kr: GoalKeyResult,
    nextNumericValue: number
  ) => {
    setSavingTargetId(kr.id);
    try {
      const updated = await goalService.updateGoalTargetProgress(
        workspaceId,
        goal.id,
        kr.id,
        { currentValue: nextNumericValue }
      );
      onGoalUpdated(updated);
      toast.success("Target progress updated.");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not update target progress."
      );
    } finally {
      setSavingTargetId(null);
    }
  };

  const handleToggleArchive = async () => {
    try {
      const updated = await goalService.updateGoal(workspaceId, goal.id, {
        isArchived: !goal.isArchived,
      });
      onGoalUpdated(updated);
      toast.success(
        updated.isArchived ? "Goal archived." : "Goal restored from archive."
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not update archive state."
      );
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                goal.status === "COMPLETED"
                  ? "default"
                  : isOverdue
                    ? "destructive"
                    : "secondary"
              }
              className="text-[11px]"
            >
              {isOverdue ? "OVERDUE" : goal.status.replace("_", " ")}
            </Badge>
            {goal.visibility && goal.visibility !== "WORKSPACE" && (
              <Badge variant="outline" className="gap-1 text-[10px]">
                <Lock className="size-2.5" />
                <span>{goal.visibility}</span>
              </Badge>
            )}
            {team && (
              <Badge variant="outline" className="gap-1 text-[10px]">
                <Users className="size-2.5" />
                <span>{team.name}</span>
              </Badge>
            )}
          </div>
          <SheetTitle className="mt-1 font-heading text-lg">
            {goal.title}
          </SheetTitle>
          <SheetDescription>
            {goal.description || "No description provided for this goal."}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-5">
          {/* Action Controls */}
          {canManageGoals && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onEditClick(goal)}
              >
                <Edit3 className="size-3.5" />
                <span>Edit goal</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => void handleToggleArchive()}
              >
                {goal.isArchived ? (
                  <>
                    <ArchiveRestore className="size-3.5" />
                    <span>Unarchive</span>
                  </>
                ) : (
                  <>
                    <Archive className="size-3.5" />
                    <span>Archive</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  void onDeleteGoal(goal.id);
                  onOpenChange(false);
                }}
              >
                <Trash2 className="size-3.5" />
                <span>Delete</span>
              </Button>
            </div>
          )}

          {/* Overall Progress Summary */}
          <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Target className="size-3.5 text-primary" />
                Overall Progress
              </span>
              <span className="font-mono text-base font-bold text-foreground">
                {goal.progressPercent}%
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${goal.progressPercent}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
              <span>Owner: {owner?.name ?? "Member"}</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3" />
                Due {new Date(goal.dueDate).toLocaleDateString()}
              </span>
            </div>
          </div>

          {/* Interactive Targets */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Targets ({goal.keyResults.length})
            </h4>
            {goal.keyResults.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No measurable key targets configured yet.
              </p>
            ) : (
              goal.keyResults.map((kr) => {
                const pct = computeTargetBarPercent(kr);
                const tType = kr.targetType ?? "NUMBER";
                const canEditThisTarget =
                  canUpdateAssignedTargets || kr.ownerId === currentUserId;
                const draftVal =
                  targetEdits[kr.id] ?? String(kr.currentValue ?? 0);

                return (
                  <div
                    key={kr.id}
                    className="rounded-xl border border-border bg-card p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-foreground">
                          {kr.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatTargetValue(kr, kr.currentValue)} /{" "}
                          {formatTargetValue(kr, kr.targetValue)} ({pct}%)
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {tType}
                      </Badge>
                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {tType === "TASK" ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(kr.linkedTaskIds ?? []).map((tid) => {
                          const taskObj = tasks.find((t) => t.id === tid);
                          return (
                            <Button
                              key={tid}
                              type="button"
                              size="xs"
                              variant="outline"
                              className="h-6 gap-1 px-2 text-[11px]"
                              onClick={() => onOpenTask(tid)}
                            >
                              <CheckCircle2 className="size-3 text-primary" />
                              <span className="max-w-[160px] truncate">
                                {taskObj?.title ?? "Linked Task"}
                              </span>
                              <ExternalLink className="size-2.5" />
                            </Button>
                          );
                        })}
                      </div>
                    ) : (
                      canEditThisTarget &&
                      (tType === "BOOLEAN" ? (
                        <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs">
                          <Checkbox
                            checked={kr.currentValue >= 1}
                            disabled={savingTargetId === kr.id}
                            onCheckedChange={(v) =>
                              void handleSaveTargetValue(kr, v ? 1 : 0)
                            }
                          />
                          <span>Mark milestone complete</span>
                        </label>
                      ) : (
                        <div className="flex items-center gap-2 pt-1">
                          <Input
                            type="number"
                            value={draftVal}
                            onChange={(e) =>
                              setTargetEdits((prev) => ({
                                ...prev,
                                [kr.id]: e.target.value,
                              }))
                            }
                            className="h-7 w-28 text-xs"
                          />
                          <Button
                            type="button"
                            size="xs"
                            variant="secondary"
                            disabled={savingTargetId === kr.id}
                            onClick={() =>
                              void handleSaveTargetValue(
                                kr,
                                Number(draftVal) || 0
                              )
                            }
                          >
                            {savingTargetId === kr.id ? "Saving…" : "Update"}
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Goal Linked Tasks */}
          {linkedGoalTasks.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Linked PulseFlow Tasks ({linkedGoalTasks.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {linkedGoalTasks.map((t) => (
                  <Button
                    key={t.id}
                    type="button"
                    size="xs"
                    variant="outline"
                    className="h-7 gap-1.5 text-xs"
                    onClick={() => onOpenTask(t.id)}
                  >
                    <span className="max-w-[180px] truncate">{t.title}</span>
                    <ExternalLink className="size-3 text-muted-foreground" />
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Progress Over Time Chart + History */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <History className="size-3.5" />
              <span>Progress Over Time</span>
            </h4>
            {loadingHistory ? (
              <div className="h-24 animate-pulse rounded-lg bg-muted" />
            ) : history.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No historical checkpoints recorded yet.
              </p>
            ) : (
              <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                <svg
                  viewBox="0 0 300 70"
                  className="h-20 w-full overflow-visible"
                >
                  <line
                    x1="10"
                    y1="60"
                    x2="290"
                    y2="60"
                    stroke="var(--border)"
                    strokeWidth="1"
                  />
                  <line
                    x1="10"
                    y1="10"
                    x2="290"
                    y2="10"
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <polyline
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartPoints}
                  />
                </svg>
                <div className="max-h-36 space-y-1.5 overflow-y-auto border-t border-border pt-2">
                  {[...history].reverse().map((item) => {
                    const actor = memberMap.get(item.actorId);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="truncate text-foreground">
                          <span className="font-medium">
                            {actor?.name ?? "System"}:
                          </span>{" "}
                          {item.note}
                        </span>
                        <span className="shrink-0 font-mono text-muted-foreground">
                          {item.progressPercent}% ·{" "}
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
