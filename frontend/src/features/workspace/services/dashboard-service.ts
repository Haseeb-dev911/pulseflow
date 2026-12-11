import { apiClient } from "@/lib/api-client";
import type { Dashboard, DashboardWidgetType } from "@/types";

export interface DashboardAnalytics {
  kpi: {
    totalTasks: number;
    openTasks: number;
    completedTasks: number;
    overdueTasks: number;
    dueSoonTasks: number;
    unassignedTasks: number;
    completionRate: number;
    totalEstimatedMinutes: number;
    totalLoggedMinutes: number;
    activeTimersCount: number;
  };
  statusBreakdown: Array<{
    statusId: string;
    name: string;
    color: string;
    category: string;
    count: number;
  }>;
  priorityBreakdown: Array<{
    priority: string;
    count: number;
  }>;
  spaceBreakdown: Array<{
    spaceId: string;
    name: string;
    color: string;
    totalTasks: number;
    completedTasks: number;
    openTasks: number;
  }>;
  workloadByMember: Array<{
    userId: string;
    name: string;
    initials: string;
    avatarColor: string;
    openTasks: number;
    completedTasks: number;
    estimatedMinutes: number;
    loggedMinutes: number;
  }>;
  velocityLast7Days: Array<{
    date: string;
    label: string;
    created: number;
    completed: number;
  }>;
  recentActivity: Array<{
    id: string;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    createdAt: string;
  }>;
}

export async function getDashboardAnalytics(
  workspaceId: string
): Promise<DashboardAnalytics> {
  return apiClient.get<DashboardAnalytics>(
    `/workspaces/${workspaceId}/dashboards/analytics`
  );
}

export async function listDashboards(
  workspaceId: string
): Promise<Dashboard[]> {
  return apiClient.get<Dashboard[]>(`/workspaces/${workspaceId}/dashboards`);
}

export async function createDashboard(
  workspaceId: string,
  input: {
    name: string;
    description?: string;
    isShared?: boolean;
  }
): Promise<Dashboard> {
  return apiClient.post<Dashboard>(`/workspaces/${workspaceId}/dashboards`, {
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    isShared: input.isShared ?? true,
  });
}

export async function deleteDashboard(
  workspaceId: string,
  dashboardId: string
): Promise<void> {
  await apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/dashboards/${dashboardId}`
  );
}

export async function addDashboardWidget(
  workspaceId: string,
  dashboardId: string,
  input: {
    title: string;
    type: DashboardWidgetType;
    spaceId?: string;
    dateRangeDays?: number;
  }
): Promise<Dashboard> {
  const config: Record<string, unknown> = {};
  if (input.spaceId) config.spaceId = input.spaceId;
  if (input.dateRangeDays) config.dateRangeDays = input.dateRangeDays;

  return apiClient.post<Dashboard>(
    `/workspaces/${workspaceId}/dashboards/${dashboardId}/widgets`,
    {
      title: input.title.trim(),
      type: input.type,
      config,
    }
  );
}

export async function deleteDashboardWidget(
  workspaceId: string,
  dashboardId: string,
  widgetId: string
): Promise<Dashboard> {
  return apiClient.delete<Dashboard>(
    `/workspaces/${workspaceId}/dashboards/${dashboardId}/widgets/${widgetId}`
  );
}
