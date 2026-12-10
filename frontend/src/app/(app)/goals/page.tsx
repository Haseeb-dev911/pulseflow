"use client";

import * as React from "react";
import { Plus, Target } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGuard } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";

export default function GoalsPage() {
  const goals = useWorkspaceStore((state) => state.goals);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Goals"
        description="Track quarterly objectives and key results linked directly to delivery tasks. Full OKR editing arrives in Phase 3."
        icon={Target}
        badge="Phase 3 · OKRs"
        actions={
          <PermissionGuard permission="goal:manage" mode="hide">
            <Button
              size="sm"
              onClick={() =>
                toast.info("Goal & Key Result authoring is scheduled for Phase 3.")
              }
            >
              <Plus className="size-3.5" />
              <span>New goal</span>
            </Button>
          </PermissionGuard>
        }
      />

      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No workspace goals yet"
          description="Objectives and measurable key results will appear here once configured."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {goals.map((goal) => (
            <div
              key={goal.id}
              className="rounded-xl border border-border bg-card p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-heading text-base font-semibold text-foreground">
                    {goal.title}
                  </h2>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {goal.description}
                  </p>
                </div>
                <Badge
                  variant={
                    goal.status === "ON_TRACK" ? "secondary" : "outline"
                  }
                  className="shrink-0 font-mono text-[10.5px]"
                >
                  {goal.status.replace("_", " ")}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Overall progress</span>
                  <span className="font-mono font-semibold text-foreground">
                    {goal.progressPercent}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${goal.progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                {goal.keyResults.map((kr) => (
                  <div
                    key={kr.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate text-foreground">{kr.title}</span>
                    <span className="shrink-0 font-mono text-muted-foreground">
                      {kr.currentValue}/{kr.targetValue} {kr.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
