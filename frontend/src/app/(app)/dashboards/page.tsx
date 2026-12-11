"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { PermissionGuard, usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { DashboardWidgetType } from "@/types";

const WIDGET_TYPE_LABELS: Record<DashboardWidgetType, string> = {
  KPI_SUMMARY: "KPI Summary",
  TASK_STATUS_BREAKDOWN: "Status Breakdown",
  PRIORITY_DISTRIBUTION: "Priority Distribution",
  WORKLOAD_BY_ASSIGNEE: "Team Workload",
  SPRINT_BURNDOWN: "7-Day Velocity",
  TIME_TRACKED: "Time Tracked",
  RECENT_ACTIVITY: "Recent Activity",
};

function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export default function DashboardsPage() {
  const user = useAuthStore((state) => state.user);
  const { can } = usePermissionCheck();

  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const dashboards = useWorkspaceStore((state) => state.dashboards);
  const spaces = useWorkspaceStore((state) => state.spaces);
  const members = useWorkspaceStore((state) => state.members);
  const analytics = useWorkspaceStore((state) => state.dashboardAnalytics);

  const fetchDashboardAnalytics = useWorkspaceStore(
    (state) => state.fetchDashboardAnalytics
  );
  const createDashboard = useWorkspaceStore((state) => state.createDashboard);
  const deleteDashboard = useWorkspaceStore((state) => state.deleteDashboard);
  const addDashboardWidget = useWorkspaceStore(
    (state) => state.addDashboardWidget
  );
  const deleteDashboardWidget = useWorkspaceStore(
    (state) => state.deleteDashboardWidget
  );

  const canManageDashboards = can("dashboard:manage");

  const [refreshing, setRefreshing] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [dashName, setDashName] = React.useState("");
  const [dashDesc, setDashDesc] = React.useState("");
  const [dashShared, setDashShared] = React.useState(true);
  const [creatingDash, setCreatingDash] = React.useState(false);

  const [widgetTargetDashId, setWidgetTargetDashId] = React.useState<
    string | null
  >(null);
  const [widgetTitle, setWidgetTitle] = React.useState("");
  const [widgetType, setWidgetType] =
    React.useState<DashboardWidgetType>("KPI_SUMMARY");
  const [widgetSpaceId, setWidgetSpaceId] = React.useState<string>("all");
  const [addingWidget, setAddingWidget] = React.useState(false);

  React.useEffect(() => {
    if (!activeWorkspaceId) return;
    void fetchDashboardAnalytics(activeWorkspaceId).catch(() => undefined);
  }, [activeWorkspaceId, fetchDashboardAnalytics]);

  const handleRefresh = async () => {
    if (!activeWorkspaceId) return;
    setRefreshing(true);
    try {
      await fetchDashboardAnalytics(activeWorkspaceId);
      toast.success("Dashboard metrics refreshed");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not refresh analytics."
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateDashboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashName.trim()) return;
    setCreatingDash(true);
    try {
      const created = await createDashboard({
        name: dashName.trim(),
        description: dashDesc.trim(),
        isShared: dashShared,
      });
      toast.success(`Created dashboard "${created.name}"`);
      setDashName("");
      setDashDesc("");
      setDashShared(true);
      setCreateOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create dashboard."
      );
    } finally {
      setCreatingDash(false);
    }
  };

  const handleAddWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!widgetTargetDashId || !widgetTitle.trim()) return;
    setAddingWidget(true);
    try {
      await addDashboardWidget(widgetTargetDashId, {
        title: widgetTitle.trim(),
        type: widgetType,
        spaceId: widgetSpaceId !== "all" ? widgetSpaceId : undefined,
        dateRangeDays: 7,
      });
      toast.success("Widget added");
      setWidgetTitle("");
      setWidgetType("KPI_SUMMARY");
      setWidgetSpaceId("all");
      setWidgetTargetDashId(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not add widget."
      );
    } finally {
      setAddingWidget(false);
    }
  };

  const renderWidgetBody = (type: DashboardWidgetType) => {
    if (!analytics) {
      return (
        <p className="text-xs text-muted-foreground">Loading metrics...</p>
      );
    }

    switch (type) {
      case "KPI_SUMMARY":
        return (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md bg-background p-2">
              <div className="font-mono text-base font-semibold">
                {analytics.kpi.totalTasks}
              </div>
              <div className="text-muted-foreground">Total tasks</div>
            </div>
            <div className="rounded-md bg-background p-2">
              <div className="font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400">
                {analytics.kpi.completionRate}%
              </div>
              <div className="text-muted-foreground">Completed</div>
            </div>
          </div>
        );

      case "TASK_STATUS_BREAKDOWN":
        return (
          <div className="space-y-1.5">
            {analytics.statusBreakdown.slice(0, 5).map((st) => (
              <div
                key={st.statusId}
                className="flex items-center justify-between text-xs"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: st.color }}
                  />
                  <span className="truncate">{st.name}</span>
                </span>
                <span className="font-mono font-semibold">{st.count}</span>
              </div>
            ))}
          </div>
        );

      case "PRIORITY_DISTRIBUTION":
        return (
          <div className="space-y-1.5">
            {analytics.priorityBreakdown.map((p) => (
              <div
                key={p.priority}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-mono text-[11px]">{p.priority}</span>
                <span className="font-mono font-semibold">{p.count}</span>
              </div>
            ))}
          </div>
        );

      case "WORKLOAD_BY_ASSIGNEE":
        return (
          <div className="space-y-1.5">
            {analytics.workloadByMember.slice(0, 4).map((m) => (
              <div
                key={m.userId}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate">{m.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {m.openTasks} open / {m.completedTasks} done
                </span>
              </div>
            ))}
          </div>
        );

      case "SPRINT_BURNDOWN": {
        const totalCreated = analytics.velocityLast7Days.reduce(
          (sum, d) => sum + d.created,
          0
        );
        const totalDone = analytics.velocityLast7Days.reduce(
          (sum, d) => sum + d.completed,
          0
        );
        return (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Created (7d)</span>
              <span className="font-mono font-semibold">{totalCreated}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Completed (7d)</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {totalDone}
              </span>
            </div>
          </div>
        );
      }

      case "TIME_TRACKED":
        return (
          <div className="space-y-1 text-xs">
            <div className="font-mono text-lg font-semibold text-primary">
              {formatDuration(analytics.kpi.totalLoggedMinutes)}
            </div>
            <div className="text-muted-foreground">
              Est: {formatDuration(analytics.kpi.totalEstimatedMinutes)} ·{" "}
              {analytics.kpi.activeTimersCount} active timer(s)
            </div>
          </div>
        );

      case "RECENT_ACTIVITY":
        return (
          <div className="space-y-1.5 text-xs">
            {analytics.recentActivity.slice(0, 3).map((act) => (
              <p key={act.id} className="truncate text-muted-foreground">
                {act.summary}
              </p>
            ))}
          </div>
        );
    }
  };

  const kpi = analytics?.kpi;
  const maxVelocity = Math.max(
    1,
    ...(analytics?.velocityLast7Days.flatMap((d) => [d.created, d.completed]) ?? [
      1,
    ])
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboards"
        description="Real-time workspace delivery metrics, task status distribution, team workload, and custom widget boards."
        icon={LayoutDashboard}
        badge="Analytics"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
            >
              <RefreshCw
                className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </Button>

            <PermissionGuard permission="dashboard:create" mode="hide">
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="size-3.5" />
                <span>New dashboard</span>
              </Button>
            </PermissionGuard>
          </div>
        }
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">
            <BarChart3 className="mr-1.5 size-3.5" />
            Workspace Overview
          </TabsTrigger>
          <TabsTrigger value="custom">
            Custom Boards ({dashboards.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-5">
          {/* KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Total Tasks</span>
                <Layers className="size-4 text-primary" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-foreground">
                {kpi?.totalTasks ?? 0}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {kpi?.openTasks ?? 0} open · {kpi?.unassignedTasks ?? 0}{" "}
                unassigned
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Completion Rate</span>
                <CheckCircle2 className="size-4 text-emerald-500" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-foreground">
                {kpi?.completionRate ?? 0}%
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {kpi?.completedTasks ?? 0} tasks completed
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Schedule Health</span>
                <AlertTriangle className="size-4 text-amber-500" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-foreground">
                {kpi?.overdueTasks ?? 0}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Overdue · {kpi?.dueSoonTasks ?? 0} due within 3 days
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Time Logged</span>
                <Clock className="size-4 text-primary" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-foreground">
                {formatDuration(kpi?.totalLoggedMinutes ?? 0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Est {formatDuration(kpi?.totalEstimatedMinutes ?? 0)} ·{" "}
                {kpi?.activeTimersCount ?? 0} live timer(s)
              </p>
            </div>
          </div>

          {/* Breakdown Row */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Status Breakdown */}
            <section className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  Tasks by Status
                </h2>
                <span className="font-mono text-xs text-muted-foreground">
                  {kpi?.totalTasks ?? 0} total
                </span>
              </div>

              {!analytics || analytics.statusBreakdown.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No status metrics available yet.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    {analytics.statusBreakdown.map((st) => {
                      const pct =
                        analytics.kpi.totalTasks > 0
                          ? (st.count / analytics.kpi.totalTasks) * 100
                          : 0;
                      if (pct === 0) return null;
                      return (
                        <div
                          key={st.statusId}
                          title={`${st.name}: ${st.count}`}
                          style={{
                            width: `${pct}%`,
                            backgroundColor: st.color,
                          }}
                        />
                      );
                    })}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {analytics.statusBreakdown.map((st) => (
                      <div
                        key={st.statusId}
                        className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs"
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: st.color }}
                          />
                          <span className="truncate font-medium text-foreground">
                            {st.name}
                          </span>
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {st.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Priority & Space Breakdown */}
            <section className="rounded-xl border border-border bg-card p-5 space-y-4">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Priority Distribution &amp; Spaces
              </h2>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(analytics?.priorityBreakdown ?? []).map((p) => (
                  <div
                    key={p.priority}
                    className="rounded-lg border border-border/70 bg-muted/30 p-3"
                  >
                    <div className="font-mono text-lg font-semibold text-foreground">
                      {p.count}
                    </div>
                    <div className="font-mono text-[10.5px] text-muted-foreground">
                      {p.priority}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <div className="text-xs font-medium text-muted-foreground">
                  Completion by Space
                </div>
                {(analytics?.spaceBreakdown ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No active spaces yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {analytics!.spaceBreakdown.map((sp) => {
                      const pct =
                        sp.totalTasks > 0
                          ? Math.round(
                              (sp.completedTasks / sp.totalTasks) * 100
                            )
                          : 0;
                      return (
                        <div key={sp.spaceId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-2 font-medium text-foreground">
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: sp.color }}
                              />
                              <span>{sp.name}</span>
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {sp.completedTasks}/{sp.totalTasks} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: sp.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* 7-Day Velocity + Member Workload + Recent Activity */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* 7-Day Velocity */}
            <section className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  7-Day Task Velocity
                </h2>
                <div className="flex items-center gap-2 text-[10.5px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-xs bg-primary/50" />
                    Created
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-xs bg-emerald-500" />
                    Done
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 items-end gap-2 pt-2">
                {(analytics?.velocityLast7Days ?? []).map((day) => {
                  const createdH = Math.max(
                    4,
                    Math.round((day.created / maxVelocity) * 80)
                  );
                  const doneH = Math.max(
                    4,
                    Math.round((day.completed / maxVelocity) * 80)
                  );
                  return (
                    <div
                      key={day.date}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <div className="flex h-20 items-end gap-1">
                        <div
                          className="w-2.5 rounded-t bg-primary/50"
                          style={{ height: `${createdH}px` }}
                          title={`${day.label}: ${day.created} created`}
                        />
                        <div
                          className="w-2.5 rounded-t bg-emerald-500"
                          style={{ height: `${doneH}px` }}
                          title={`${day.label}: ${day.completed} completed`}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Member Workload */}
            <section className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
                  <Users className="size-4 text-primary" />
                  <span>Team Workload</span>
                </h2>
                <span className="text-xs text-muted-foreground">
                  {analytics?.workloadByMember.length ?? 0} members
                </span>
              </div>

              <div className="space-y-2.5">
                {(analytics?.workloadByMember ?? []).slice(0, 6).map((m) => (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar className="size-6 shrink-0">
                        <AvatarFallback
                          className="text-[9.5px] font-semibold text-white"
                          style={{ backgroundColor: m.avatarColor }}
                        >
                          {m.initials}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-xs font-medium text-foreground">
                        {m.name}
                      </span>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px]">
                      <span className="text-foreground">
                        {m.openTasks} open
                      </span>
                      <span className="mx-1 text-muted-foreground">·</span>
                      <span className="text-primary">
                        {formatDuration(m.loggedMinutes)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Recent Activity */}
            <section className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
                <Activity className="size-4 text-primary" />
                <span>Recent Activity</span>
              </h2>

              {!analytics || analytics.recentActivity.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Workspace activity will appear here as tasks and timers run.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {analytics.recentActivity.map((act) => {
                    const actor = members.find(
                      (m) => m.userId === act.actorId
                    )?.user;
                    return (
                      <div
                        key={act.id}
                        className="flex items-start gap-2.5 text-xs"
                      >
                        <Avatar className="mt-0.5 size-5 shrink-0">
                          <AvatarFallback
                            className="text-[8.5px] font-semibold text-white"
                            style={{
                              backgroundColor: actor?.avatarColor ?? "#6366F1",
                            }}
                          >
                            {actor?.initials ?? "PF"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="text-foreground">{act.summary}</p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {new Date(act.createdAt).toLocaleString("en-US", {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </TabsContent>

        <TabsContent value="custom" className="mt-4 space-y-5">
          {dashboards.length === 0 ? (
            <EmptyState
              icon={LayoutDashboard}
              title="No custom dashboards yet"
              description="Create a custom dashboard board to pin KPI, workload, status, and activity widgets."
            />
          ) : (
            <div className="space-y-5">
              {dashboards.map((dashboard) => {
                const canEditThisDash =
                  canManageDashboards ||
                  (user ? dashboard.createdById === user.id : false);

                return (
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
                        {dashboard.description && (
                          <p className="mt-0.5 text-[13px] text-muted-foreground">
                            {dashboard.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {canEditThisDash && (
                          <>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                setWidgetTargetDashId(dashboard.id);
                                setWidgetTitle("");
                                setWidgetType("KPI_SUMMARY");
                                setWidgetSpaceId("all");
                              }}
                            >
                              <Plus className="size-3.5" />
                              <span>Add widget</span>
                            </Button>
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              aria-label="Delete dashboard"
                              onClick={async () => {
                                try {
                                  await deleteDashboard(dashboard.id);
                                  toast.success(
                                    `Deleted dashboard "${dashboard.name}"`
                                  );
                                } catch (err) {
                                  toast.error(
                                    err instanceof Error
                                      ? err.message
                                      : "Could not delete dashboard."
                                  );
                                }
                              }}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {dashboard.widgets.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                        No widgets added yet.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {dashboard.widgets.map((widget) => (
                          <div
                            key={widget.id}
                            className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-semibold text-foreground">
                                {widget.title}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="text-[10px]"
                                >
                                  {WIDGET_TYPE_LABELS[widget.type]}
                                </Badge>
                                {canEditThisDash && (
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    variant="ghost"
                                    aria-label="Remove widget"
                                    onClick={async () => {
                                      try {
                                        await deleteDashboardWidget(
                                          dashboard.id,
                                          widget.id
                                        );
                                        toast.success("Widget removed");
                                      } catch (err) {
                                        toast.error(
                                          err instanceof Error
                                            ? err.message
                                            : "Could not remove widget."
                                        );
                                      }
                                    }}
                                    className="size-5 text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                )}
                              </div>
                            </div>
                            {renderWidgetBody(widget.type)}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Dashboard Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New dashboard</DialogTitle>
            <DialogDescription>
              Create a custom board to organize KPIs, team workload, and task velocity.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDashboard} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dash-name">Dashboard name</Label>
              <Input
                id="dash-name"
                value={dashName}
                onChange={(e) => setDashName(e.target.value)}
                placeholder="e.g. Sprint Delivery Overview"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dash-desc">Description (optional)</Label>
              <Input
                id="dash-desc"
                value={dashDesc}
                onChange={(e) => setDashDesc(e.target.value)}
                placeholder="Key delivery metrics for this team"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <Checkbox
                checked={dashShared}
                onCheckedChange={(checked) => setDashShared(Boolean(checked))}
              />
              <span>Share with all workspace members</span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creatingDash || !dashName.trim()}
              >
                {creatingDash ? "Creating..." : "Create dashboard"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Widget Modal */}
      <Dialog
        open={Boolean(widgetTargetDashId)}
        onOpenChange={(open) => {
          if (!open) setWidgetTargetDashId(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add dashboard widget</DialogTitle>
            <DialogDescription>
              Choose a widget metric to display live workspace data.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddWidget} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="widget-title">Widget title</Label>
              <Input
                id="widget-title"
                value={widgetTitle}
                onChange={(e) => setWidgetTitle(e.target.value)}
                placeholder="e.g. Active Sprint Status"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Widget type</Label>
              <Select
                value={widgetType}
                onValueChange={(v) => setWidgetType(v as DashboardWidgetType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(
                    Object.keys(WIDGET_TYPE_LABELS) as DashboardWidgetType[]
                  ).map((key) => (
                    <SelectItem key={key} value={key}>
                      {WIDGET_TYPE_LABELS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Space filter (optional)</Label>
              <Select value={widgetSpaceId} onValueChange={setWidgetSpaceId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All accessible spaces</SelectItem>
                  {spaces
                    .filter((s) => !s.isArchived)
                    .map((sp) => (
                      <SelectItem key={sp.id} value={sp.id}>
                        {sp.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setWidgetTargetDashId(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={addingWidget || !widgetTitle.trim()}
              >
                {addingWidget ? "Adding..." : "Add widget"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
