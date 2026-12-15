"use client";

import * as React from "react";
import { Activity, RefreshCw, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";

interface AutomationExecutionItem {
  id: string;
  ruleId: string;
  ruleName: string;
  eventType: string;
  entityType: string;
  entityId: string;
  status:
    | "RUNNING"
    | "SUCCEEDED"
    | "SKIPPED_LOOP"
    | "RETRY_SCHEDULED"
    | "DEAD_LETTER";
  attempts: number;
  actionSummary: string[];
  errorMessage?: string;
  createdAt: string;
}

const STATUS_BADGE_CLASS: Record<AutomationExecutionItem["status"], string> = {
  SUCCEEDED:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  RUNNING:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  SKIPPED_LOOP:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  RETRY_SCHEDULED:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  DEAD_LETTER:
    "border-destructive/40 bg-destructive/10 text-destructive",
};

export function AutomationActivityPanel({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const [executions, setExecutions] = React.useState<AutomationExecutionItem[]>(
    []
  );
  const [ruleCount, setRuleCount] = React.useState<number>(0);
  const [isLoading, setIsLoading] = React.useState(false);

  const fetchAutomationAudit = React.useCallback(async () => {
    const [execRes, catalogRes] = await Promise.all([
      apiClient.getWithMeta<AutomationExecutionItem[]>(
        `/workspaces/${workspaceId}/automations/executions?limit=10`
      ),
      apiClient.get<{ rules: Array<{ id: string }> }>(
        `/workspaces/${workspaceId}/automations/catalog`
      ),
    ]);
    return {
      executions: execRes.data ?? [],
      ruleCount: catalogRes.rules?.length ?? 0,
    };
  }, [workspaceId]);

  const handleRefresh = async () => {
    setIsLoading(true);
    try {
      const next = await fetchAutomationAudit();
      setExecutions(next.executions);
      setRuleCount(next.ruleCount);
    } catch {
      // Diagnostic panel silently ignores transient fetch errors
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    let active = true;
    void fetchAutomationAudit()
      .then((next) => {
        if (!active) return;
        setExecutions(next.executions);
        setRuleCount(next.ruleCount);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchAutomationAudit]);

  return (
    <section className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-primary" />
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Backend Workflow Automations ({ruleCount} built-in triggers)
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Read-only execution audit of predefined backend workflow rules.
          </p>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={isLoading}
          onClick={() => void handleRefresh()}
        >
          <RefreshCw className={isLoading ? "size-3 animate-spin" : "size-3"} />
          <span>Refresh</span>
        </Button>
      </div>

      {executions.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-5 text-xs text-muted-foreground">
          <Activity className="size-4 shrink-0" />
          <span>
            No automation runs recorded yet in this workspace. Events such as
            subtask completion, blocker resolution, urgent triage, and due-date
            sweeps appear here automatically.
          </span>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {executions.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {item.ruleName}
                  </span>
                  <Badge
                    variant="outline"
                    className={STATUS_BADGE_CLASS[item.status]}
                  >
                    {item.status}
                  </Badge>
                </div>
                <p className="truncate text-[11.5px] text-muted-foreground">
                  {item.actionSummary[0] ?? item.errorMessage ?? item.eventType}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                {new Date(item.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
