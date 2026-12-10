"use client";

import * as React from "react";
import { Clock, Play } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { MOCK_TIME_ENTRIES } from "@/mock-data";

function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
}

export default function TimeTrackingPage() {
  const user = useAuthStore((state) => state.user);
  const { can } = usePermissionCheck();
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const tasks = useWorkspaceStore((state) => state.tasks);
  const devUsers = React.useMemo(() => getDevUsers(), []);

  const canTrackTime = can("time:track");
  const canViewAllTime = can("time:view_all");

  const entries = React.useMemo(() => {
    return MOCK_TIME_ENTRIES.filter((entry) => {
      if (activeWorkspaceId && entry.workspaceId !== activeWorkspaceId) {
        return false;
      }
      if (!canViewAllTime && user) {
        return entry.userId === user.id;
      }
      return true;
    });
  }, [activeWorkspaceId, canViewAllTime, user]);

  const totalMinutes = React.useMemo(
    () => entries.reduce((sum, item) => sum + item.durationMinutes, 0),
    [entries]
  );

  if (!canTrackTime) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Time Tracking"
          description="Personal and team time logs across tasks and sprints."
          icon={Clock}
          badge="Phase 2 · Timesheets"
        />
        <EmptyState
          icon={Clock}
          title="Time tracking requires Member access or higher"
          description="Guest accounts do not have permission to view or log workspace time entries."
          actionLabel="Return to Home"
          actionHref="/home"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Time Tracking"
        description={
          canViewAllTime
            ? "Viewing team-wide time logs for the active workspace. Live task timers arrive in Phase 2."
            : "Viewing your personal logged time entries. Live task timers arrive in Phase 2."
        }
        icon={Clock}
        badge="Phase 2 · Timesheets"
        actions={
          <Button
            size="sm"
            onClick={() =>
              toast.info("Interactive task stopwatch is scheduled for Phase 2.")
            }
          >
            <Play className="size-3.5" />
            <span>Start timer</span>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-xl font-semibold">
            {formatDuration(totalMinutes)}
          </div>
          <div className="text-xs text-muted-foreground">Total logged</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-xl font-semibold">{entries.length}</div>
          <div className="text-xs text-muted-foreground">Entries in scope</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-xl font-semibold">
            {entries.filter((e) => e.billable).length}
          </div>
          <div className="text-xs text-muted-foreground">Billable entries</div>
        </div>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No time entries recorded yet"
          description="Time logged against workspace tasks will appear here."
        />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {entries.map((entry) => {
            const member = devUsers.find((u) => u.id === entry.userId);
            const task = tasks.find((t) => t.id === entry.taskId);
            return (
              <div
                key={entry.id}
                className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="size-7 shrink-0">
                    <AvatarFallback
                      className="text-[10.5px] font-semibold text-white"
                      style={{
                        backgroundColor: member?.avatarColor ?? "#6366F1",
                      }}
                    >
                      {member?.initials ?? "PF"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {task && (
                        <span className="font-mono text-xs text-primary">
                          {task.key}
                        </span>
                      )}
                      <p className="truncate text-sm font-medium text-foreground">
                        {entry.description}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {member?.name ?? "Member"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pl-10 sm:pl-0">
                  <Badge variant={entry.billable ? "secondary" : "outline"}>
                    {entry.billable ? "Billable" : "Internal"}
                  </Badge>
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {formatDuration(entry.durationMinutes)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
