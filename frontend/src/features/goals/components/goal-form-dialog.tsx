"use client";

import * as React from "react";
import { Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  Goal,
  GoalStatus,
  GoalTargetType,
  GoalVisibility,
  Space,
  Task,
  Team,
  WorkspaceMember,
} from "@/types";
import type { CreateGoalInput, GoalTargetInput } from "../services/goal-service";

interface GoalFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal?: Goal | null;
  currentUserId: string;
  members: WorkspaceMember[];
  teams: Team[];
  spaces: Space[];
  tasks: Task[];
  onSubmit: (payload: CreateGoalInput, existingGoalId?: string) => Promise<void>;
}

function toDateInputValue(iso?: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function GoalFormDialog(props: GoalFormDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && (
        <GoalFormInner
          key={`${props.goal?.id ?? "new"}-${props.goal?.updatedAt ?? "0"}`}
          {...props}
        />
      )}
    </Dialog>
  );
}

function GoalFormInner({
  onOpenChange,
  goal,
  currentUserId,
  members,
  teams,
  spaces,
  tasks,
  onSubmit,
}: GoalFormDialogProps) {
  const [title, setTitle] = React.useState(goal?.title ?? "");
  const [description, setDescription] = React.useState(goal?.description ?? "");
  const [status, setStatus] = React.useState<GoalStatus>(
    goal?.status ?? "ON_TRACK"
  );
  const [visibility, setVisibility] = React.useState<GoalVisibility>(
    goal?.visibility ?? "WORKSPACE"
  );
  const [ownerId, setOwnerId] = React.useState(
    goal?.ownerId ?? currentUserId
  );
  const [teamId, setTeamId] = React.useState(goal?.teamId ?? "NONE");
  const [spaceId, setSpaceId] = React.useState(goal?.spaceId ?? "NONE");
  const [startDate, setStartDate] = React.useState(
    toDateInputValue(goal?.startDate)
  );
  const [dueDate, setDueDate] = React.useState(
    () =>
      toDateInputValue(goal?.dueDate) ||
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
  );
  const [memberIds, setMemberIds] = React.useState<string[]>(
    goal?.memberIds ?? []
  );
  const [linkedTaskIds, setLinkedTaskIds] = React.useState<string[]>(
    goal?.linkedTaskIds ?? []
  );
  const [targets, setTargets] = React.useState<GoalTargetInput[]>(
    goal?.keyResults?.map((kr) => ({
      id: kr.id,
      title: kr.title,
      targetType: kr.targetType ?? "NUMBER",
      startValue: kr.startValue ?? 0,
      currentValue: kr.currentValue,
      targetValue: kr.targetValue,
      unit: kr.unit,
      currencyCode: kr.currencyCode,
      linkedTaskIds: kr.linkedTaskIds ?? [],
      ownerId: kr.ownerId,
    })) ?? []
  );
  const [saving, setSaving] = React.useState(false);

  const addTarget = () => {
    setTargets((prev) => [
      ...prev,
      {
        title: "",
        targetType: "NUMBER",
        startValue: 0,
        currentValue: 0,
        targetValue: 100,
        unit: "units",
        ownerId,
        linkedTaskIds: [],
      },
    ]);
  };

  const updateTarget = (index: number, patch: Partial<GoalTargetInput>) => {
    setTargets((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const removeTarget = (index: number) => {
    setTargets((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error("Please enter a goal title of at least 2 characters.");
      return;
    }
    if (!dueDate) {
      toast.error("Please select a target due date.");
      return;
    }

    const sanitizedTargets = targets
      .filter((t) => t.title.trim().length > 0)
      .map((t) => ({
        ...t,
        title: t.title.trim(),
        targetValue:
          t.targetType === "BOOLEAN"
            ? 1
            : t.targetType === "TASK"
              ? Math.max(1, t.linkedTaskIds?.length ?? 1)
              : Number(t.targetValue) || 1,
        currentValue: Number(t.currentValue) || 0,
        startValue: Number(t.startValue) || 0,
      }));

    setSaving(true);
    try {
      await onSubmit(
        {
          title: title.trim(),
          description: description.trim(),
          status,
          visibility,
          ownerId,
          memberIds,
          teamId: teamId === "NONE" ? null : teamId,
          spaceId: spaceId === "NONE" ? null : spaceId,
          startDate: startDate ? new Date(startDate).toISOString() : null,
          dueDate: new Date(dueDate).toISOString(),
          linkedTaskIds,
          keyResults: sanitizedTargets,
        },
        goal?.id
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not save this goal."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Target className="size-4 text-primary" />
          <span>{goal ? "Edit Goal & Targets" : "Create New Goal"}</span>
        </DialogTitle>
        <DialogDescription>
          Define measurable OKRs linked directly to workspace tasks, currency,
          percentages, numbers, or milestones.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Goal Title</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Launch Q3 Self-Serve Growth Engine"
              required
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Why does this goal matter and what does success look like?"
              rows={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Visibility</Label>
            <Select
              value={visibility}
              onValueChange={(v) => setVisibility(v as GoalVisibility)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="WORKSPACE">Workspace (Everyone)</SelectItem>
                <SelectItem value="TEAM">Team Only</SelectItem>
                <SelectItem value="PRIVATE">Private (Owner &amp; Assignees)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as GoalStatus)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ON_TRACK">On Track</SelectItem>
                <SelectItem value="AT_RISK">At Risk</SelectItem>
                <SelectItem value="OFF_TRACK">Off Track</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Goal Owner</Label>
            <Select value={ownerId} onValueChange={setOwnerId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {members.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.user?.name ?? m.user?.email ?? "Member"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Team (optional)</Label>
            <Select value={teamId} onValueChange={setTeamId}>
              <SelectTrigger>
                <SelectValue placeholder="No team assigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">No team</SelectItem>
                {teams.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Space (optional)</Label>
            <Select value={spaceId} onValueChange={setSpaceId}>
              <SelectTrigger>
                <SelectValue placeholder="Workspace-wide" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Workspace-wide</SelectItem>
                {spaces.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Target Date</Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        {/* Assigned Contributors */}
        <div className="space-y-1.5">
          <Label>Assigned Contributors</Label>
          <div className="flex flex-wrap gap-2 rounded-lg border border-border p-2.5 max-h-28 overflow-y-auto">
            {members.map((m) => {
              const checked = memberIds.includes(m.userId);
              return (
                <label
                  key={m.userId}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted/50"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() =>
                      setMemberIds((prev) =>
                        prev.includes(m.userId)
                          ? prev.filter((id) => id !== m.userId)
                          : [...prev, m.userId]
                      )
                    }
                  />
                  <span>{m.user?.name ?? "Member"}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Measurable Targets */}
        <div className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-semibold text-foreground">
                Measurable Targets (Key Results)
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Goal completion averages all targets automatically.
              </p>
            </div>
            <Button type="button" size="xs" variant="outline" onClick={addTarget}>
              <Plus className="size-3" />
              <span>Add target</span>
            </Button>
          </div>

          {targets.length === 0 ? (
            <p className="py-3 text-center text-xs text-muted-foreground">
              No key result targets yet. Add one or link tasks below to track
              progress automatically.
            </p>
          ) : (
            <div className="space-y-2.5">
              {targets.map((kr, idx) => {
                const tType = kr.targetType ?? "NUMBER";
                return (
                  <div
                    key={kr.id ?? `new-${idx}`}
                    className="space-y-2 rounded-lg border border-border bg-card p-3"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        value={kr.title}
                        onChange={(e) =>
                          updateTarget(idx, { title: e.target.value })
                        }
                        placeholder="Target title (e.g., Reach $50k MRR)"
                        className="h-8 text-xs"
                      />
                      <Select
                        value={tType}
                        onValueChange={(v) => {
                          const nextType = v as GoalTargetType;
                          updateTarget(idx, {
                            targetType: nextType,
                            targetValue:
                              nextType === "PERCENTAGE"
                                ? 100
                                : nextType === "BOOLEAN"
                                  ? 1
                                  : (kr.targetValue ?? 100),
                            unit:
                              nextType === "CURRENCY"
                                ? "USD"
                                : nextType === "PERCENTAGE"
                                  ? "%"
                                  : nextType === "TASK"
                                    ? "tasks"
                                    : nextType === "BOOLEAN"
                                      ? "done"
                                      : "units",
                          });
                        }}
                      >
                        <SelectTrigger className="h-8 w-36 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NUMBER">Number</SelectItem>
                          <SelectItem value="CURRENCY">Currency</SelectItem>
                          <SelectItem value="PERCENTAGE">Percentage</SelectItem>
                          <SelectItem value="BOOLEAN">True / False</SelectItem>
                          <SelectItem value="TASK">Task-based</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeTarget(idx)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>

                    {tType === "TASK" ? (
                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">
                          Select tasks that power this target:
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto rounded border border-border p-2">
                          {tasks.slice(0, 30).map((t) => {
                            const selected = (kr.linkedTaskIds ?? []).includes(
                              t.id
                            );
                            return (
                              <label
                                key={t.id}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] hover:bg-muted/50"
                              >
                                <Checkbox
                                  checked={selected}
                                  onCheckedChange={() => {
                                    const current = kr.linkedTaskIds ?? [];
                                    const next = current.includes(t.id)
                                      ? current.filter((id) => id !== t.id)
                                      : [...current, t.id];
                                    updateTarget(idx, { linkedTaskIds: next });
                                  }}
                                />
                                <span className="max-w-[140px] truncate">
                                  {t.title}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : tType === "BOOLEAN" ? (
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                        <Checkbox
                          checked={(kr.currentValue ?? 0) >= 1}
                          onCheckedChange={(v) =>
                            updateTarget(idx, { currentValue: v ? 1 : 0 })
                          }
                        />
                        <span>Milestone achieved</span>
                      </label>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <Label className="text-[10px]">Current</Label>
                          <Input
                            type="number"
                            value={kr.currentValue ?? 0}
                            onChange={(e) =>
                              updateTarget(idx, {
                                currentValue: Number(e.target.value),
                              })
                            }
                            className="h-7 text-xs"
                          />
                        </div>
                        <div>
                          <Label className="text-[10px]">Target</Label>
                          <Input
                            type="number"
                            value={kr.targetValue}
                            onChange={(e) =>
                              updateTarget(idx, {
                                targetValue: Number(e.target.value),
                              })
                            }
                            className="h-7 text-xs"
                          />
                        </div>
                        <div>
                          <Label className="text-[10px]">
                            {tType === "CURRENCY" ? "Currency" : "Unit"}
                          </Label>
                          <Input
                            value={
                              tType === "CURRENCY"
                                ? (kr.currencyCode ?? "USD")
                                : (kr.unit ?? "%")
                            }
                            onChange={(e) =>
                              tType === "CURRENCY"
                                ? updateTarget(idx, {
                                    currencyCode: e.target.value,
                                    unit: e.target.value,
                                  })
                                : updateTarget(idx, { unit: e.target.value })
                            }
                            className="h-7 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Goal-level Linked Tasks */}
        <div className="space-y-1.5">
          <Label>Goal Linked Tasks (auto-tracks when no separate targets exist)</Label>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto rounded-lg border border-border p-2">
            {tasks.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                No tasks in workspace yet.
              </span>
            ) : (
              tasks.slice(0, 30).map((t) => {
                const checked = linkedTaskIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] hover:bg-muted/50"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() =>
                        setLinkedTaskIds((prev) =>
                          prev.includes(t.id)
                            ? prev.filter((id) => id !== t.id)
                            : [...prev, t.id]
                        )
                      }
                    />
                    <span className="max-w-[160px] truncate">{t.title}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : goal ? "Save changes" : "Create goal"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
