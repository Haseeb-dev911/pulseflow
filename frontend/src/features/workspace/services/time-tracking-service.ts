import {
  apiClient,
  buildQueryString,
  type PaginationMeta,
} from "@/lib/api-client";
import type { TimeEntry } from "@/types";
import type {
  CreateManualTimeEntryInput,
  ListTimeEntriesQuery,
  StartTimerInput,
  UpdateTimeEntryInput,
} from "../types";

export async function listTimeEntries(
  workspaceId: string,
  query?: ListTimeEntriesQuery
): Promise<{ entries: TimeEntry[]; meta?: PaginationMeta }> {
  const qs = buildQueryString(
    query as Record<string, string | number | boolean | undefined | null>
  );
  const { data, meta } = await apiClient.getWithMeta<TimeEntry[]>(
    `/workspaces/${workspaceId}/time-entries${qs}`
  );
  return { entries: data, meta };
}

export async function getActiveTimer(
  workspaceId: string
): Promise<TimeEntry | null> {
  const data = await apiClient.get<{ timeEntry: TimeEntry | null }>(
    `/workspaces/${workspaceId}/time-entries/active`
  );
  return data.timeEntry ?? null;
}

export async function startTimer(
  workspaceId: string,
  payload: StartTimerInput
): Promise<TimeEntry> {
  const body: Record<string, unknown> = {
    taskId: payload.taskId,
  };
  if (payload.description !== undefined) {
    body.description = payload.description.trim();
  }
  if (payload.billable !== undefined) {
    body.billable = payload.billable;
  }

  const data = await apiClient.post<{ timeEntry: TimeEntry }>(
    `/workspaces/${workspaceId}/time-entries/start`,
    body
  );
  return data.timeEntry;
}

export async function stopTimer(
  workspaceId: string,
  entryId: string
): Promise<TimeEntry> {
  const data = await apiClient.post<{ timeEntry: TimeEntry }>(
    `/workspaces/${workspaceId}/time-entries/${entryId}/stop`
  );
  return data.timeEntry;
}

export async function createManualTimeEntry(
  workspaceId: string,
  payload: CreateManualTimeEntryInput
): Promise<TimeEntry> {
  const body: Record<string, unknown> = {
    taskId: payload.taskId,
  };
  if (payload.description !== undefined) {
    body.description = payload.description.trim();
  }
  if (payload.startedAt !== undefined) {
    body.startedAt = payload.startedAt;
  }
  if (payload.endedAt !== undefined) {
    body.endedAt = payload.endedAt;
  }
  if (payload.durationMinutes !== undefined) {
    body.durationMinutes = payload.durationMinutes;
  }
  if (payload.billable !== undefined) {
    body.billable = payload.billable;
  }

  const data = await apiClient.post<{ timeEntry: TimeEntry }>(
    `/workspaces/${workspaceId}/time-entries`,
    body
  );
  return data.timeEntry;
}

export async function updateTimeEntry(
  workspaceId: string,
  entryId: string,
  payload: UpdateTimeEntryInput
): Promise<TimeEntry> {
  const body: Record<string, unknown> = {};
  if (payload.description !== undefined) {
    body.description = payload.description.trim();
  }
  if (payload.startedAt !== undefined) {
    body.startedAt = payload.startedAt;
  }
  if (payload.endedAt !== undefined) {
    body.endedAt = payload.endedAt;
  }
  if (payload.durationMinutes !== undefined) {
    body.durationMinutes = payload.durationMinutes;
  }
  if (payload.billable !== undefined) {
    body.billable = payload.billable;
  }

  const data = await apiClient.patch<{ timeEntry: TimeEntry }>(
    `/workspaces/${workspaceId}/time-entries/${entryId}`,
    body
  );
  return data.timeEntry;
}

export async function deleteTimeEntry(
  workspaceId: string,
  entryId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/time-entries/${entryId}`
  );
}

export interface WorkloadTaskSummary {
  id: string;
  key: string;
  title: string;
  priority: string;
  estimatedMinutes: number;
  loggedMinutes: number;
  isDone: boolean;
}

export interface WorkloadMemberSummary {
  userId: string;
  role: string;
  user: {
    id: string;
    name: string;
    email: string;
    title?: string;
    avatarUrl?: string;
    avatarColor: string;
    initials: string;
  } | null;
  assignedTaskCount: number;
  openTaskCount: number;
  completedTaskCount: number;
  totalEstimatedMinutes: number;
  totalLoggedMinutes: number;
  billableMinutes: number;
  activeTimer: {
    entryId: string;
    taskId: string;
    taskKey: string;
    taskTitle: string;
    startedAt: string;
  } | null;
  tasks: WorkloadTaskSummary[];
}

export interface TeamWorkloadResponse {
  members: WorkloadMemberSummary[];
  summary: {
    totalMembers: number;
    totalOpenTasks: number;
    totalEstimatedMinutes: number;
    totalLoggedMinutes: number;
    activeTimersCount: number;
  };
}

export async function getTeamWorkload(
  workspaceId: string
): Promise<TeamWorkloadResponse> {
  return apiClient.get<TeamWorkloadResponse>(
    `/workspaces/${workspaceId}/time-entries/workload`
  );
}
