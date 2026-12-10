"use client";

import * as React from "react";
import { LayoutDashboard, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGuard } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";

export default function DashboardsPage() {
  const dashboards = useWorkspaceStore((state) => state.dashboards);
  const tasks = useWorkspaceStore((state) => state.tasks);
  const statuses = useWorkspaceStore((state) => state.statuses);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboards"
        description="Executive delivery KPIs, workload distribution, and sprint burndown widgets. Interactive widget builder arrives in Phase 3."
        icon={LayoutDashboard}
        badge="Phase 3 · Analytics"
        actions={
          <PermissionGuard permission="dashboard:create" mode="hide">
            <Button
              size="sm"
              onClick={() =>
                toast.info("Full dashboard builder is scheduled for Phase 3.")
              }
            >
              <Plus className="size-3.5" />
              <span>New dashboard</span>
            </Button>
          </PermissionGuard>
        }
      />

      {dashboards.length === 0 ? (
        <EmptyState
          icon={LayoutDashboard}
          title="No dashboards configured"
          description="Create a shared workspace dashboard in Phase 3 to visualize task throughput and sprint velocity."
        />
      ) : (
        <div className="space-y-5">
          {dashboards.map((dashboard) => (
            <section
              key={dashboard.id}
              className="rounded-xl border border-border bg-card p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-base font-semibold text-foreground">
                      {dashboard.name}
                    </h2>
                    {dashboard.isShared && (
                      <Badge variant="secondary" className="text-[11px]">
                        Shared
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">
                    {dashboard.description}
                  </p>
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  {dashboard.widgets.length} widgets
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {dashboard.widgets.map((widget) => (
                  <div
                    key={widget.id}
                    className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {widget.title}
                      </span>
                      <Badge variant="outline" className="font-mono text-[9.5px]">
                        {widget.type}
                      </Badge>
                    </div>
                    <div className="font-mono text-xl font-semibold text-foreground">
                      {widget.type === "KPI_SUMMARY"
                        ? tasks.length
                        : widget.type === "TASK_STATUS_BREAKDOWN"
                          ? statuses.length
                          : widget.config.dateRangeDays
                            ? `${widget.config.dateRangeDays}d`
                            : "Live"}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Interactive chart visualization planned for Phase 3.
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
