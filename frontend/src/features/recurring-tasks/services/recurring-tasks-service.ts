import { apiClient } from "@/lib/api-client";
import type {
  CustomFieldValue,
  RecurrenceCustomUnit,
  RecurrenceEditScope,
  RecurrenceEndType,
  RecurrenceFrequency,
  RecurrenceGenerationStrategy,
  RecurrenceMonthlyMode,
  RecurrenceSeriesStatus,
  RecurringCalendarPreviewItem,
  RecurringSeriesDetail,
  RecurringTaskSeries,
  SubtaskTemplate,
  Task,
  TaskPriority,
} from "@/types";

export interface RecurrenceScheduleInput {
  frequency: RecurrenceFrequency;
  customUnit?: RecurrenceCustomUnit | null;
  interval: number;
  weekdays?: number[];
  monthlyMode: RecurrenceMonthlyMode;
  daysOfMonth?: number[];
  yearlyMonth?: number | null;
  yearlyDay?: number | null;
  startDate: string;
  timezone: string;
  endType: RecurrenceEndType;
  endDate?: string | null;
  maxOccurrences?: number | null;
}

export interface RecurrenceGenerationInput {
  strategy: RecurrenceGenerationStrategy;
  daysBeforeDue?: number | null;
}

export interface RecurrenceTemplateInput {
  title: string;
  description?: string;
  statusId?: string;
  priority?: TaskPriority;
  assigneeIds?: string[];
  watcherIds?: string[];
  tags?: string[];
  estimatedMinutes?: number | null;
  storyPoints?: number | null;
  durationDays?: number | null;
  customFieldValues?: CustomFieldValue[];
  copySubtasks?: boolean;
  subtaskTemplates?: SubtaskTemplate[];
}

export interface CreateRecurringSeriesInput {
  listId: string;
  spaceId?: string;
  folderId?: string | null;
  sourceTaskId?: string;
  createInitialOccurrence?: boolean;
  template: RecurrenceTemplateInput;
  schedule: RecurrenceScheduleInput;
  generation: RecurrenceGenerationInput;
}

export interface UpdateRecurringSeriesInput {
  editScope?: RecurrenceEditScope;
  targetTaskId?: string;
  template?: Partial<RecurrenceTemplateInput>;
  schedule?: RecurrenceScheduleInput;
  generation?: RecurrenceGenerationInput;
}

function buildQuery(params: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") qs.set(k, v);
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export async function listRecurringSeries(
  workspaceId: string,
  params: {
    spaceId?: string;
    listId?: string;
    status?: RecurrenceSeriesStatus;
    includeArchived?: boolean;
  } = {}
): Promise<RecurringTaskSeries[]> {
  const qs = buildQuery({
    spaceId: params.spaceId,
    listId: params.listId,
    status: params.status,
    includeArchived:
      params.includeArchived !== undefined
        ? String(params.includeArchived)
        : undefined,
  });
  const data = await apiClient.get<{ series: RecurringTaskSeries[] }>(
    `/workspaces/${workspaceId}/recurring-tasks${qs}`
  );
  return data.series;
}

export async function listRecurringCalendarPreviews(
  workspaceId: string,
  params: {
    from: string;
    to: string;
    spaceId?: string;
    listId?: string;
  }
): Promise<RecurringCalendarPreviewItem[]> {
  const qs = buildQuery({
    from: params.from,
    to: params.to,
    spaceId: params.spaceId,
    listId: params.listId,
  });
  const data = await apiClient.get<{ occurrences: RecurringCalendarPreviewItem[] }>(
    `/workspaces/${workspaceId}/recurring-tasks/calendar-preview${qs}`
  );
  return data.occurrences;
}

export async function getRecurringSeriesDetail(
  workspaceId: string,
  seriesId: string
): Promise<RecurringSeriesDetail> {
  return apiClient.get<RecurringSeriesDetail>(
    `/workspaces/${workspaceId}/recurring-tasks/${seriesId}`
  );
}

export async function createRecurringSeries(
  workspaceId: string,
  input: CreateRecurringSeriesInput
): Promise<{ series: RecurringTaskSeries; initialTask?: Task }> {
  return apiClient.post<{ series: RecurringTaskSeries; initialTask?: Task }>(
    `/workspaces/${workspaceId}/recurring-tasks`,
    input
  );
}

export async function updateRecurringSeries(
  workspaceId: string,
  seriesId: string,
  input: UpdateRecurringSeriesInput
): Promise<{ series: RecurringTaskSeries; updatedTaskCount: number }> {
  return apiClient.patch<{ series: RecurringTaskSeries; updatedTaskCount: number }>(
    `/workspaces/${workspaceId}/recurring-tasks/${seriesId}`,
    input
  );
}

export async function pauseRecurringSeries(
  workspaceId: string,
  seriesId: string
): Promise<RecurringTaskSeries> {
  const data = await apiClient.post<{ series: RecurringTaskSeries }>(
    `/workspaces/${workspaceId}/recurring-tasks/${seriesId}/pause`
  );
  return data.series;
}

export async function resumeRecurringSeries(
  workspaceId: string,
  seriesId: string
): Promise<RecurringTaskSeries> {
  const data = await apiClient.post<{ series: RecurringTaskSeries }>(
    `/workspaces/${workspaceId}/recurring-tasks/${seriesId}/resume`
  );
  return data.series;
}

export async function stopRecurringSeries(
  workspaceId: string,
  seriesId: string
): Promise<RecurringTaskSeries> {
  const data = await apiClient.post<{ series: RecurringTaskSeries }>(
    `/workspaces/${workspaceId}/recurring-tasks/${seriesId}/stop`
  );
  return data.series;
}

export async function generateNowRecurringSeries(
  workspaceId: string,
  seriesId: string
): Promise<{ task: Task | null; series: RecurringTaskSeries; created: boolean }> {
  return apiClient.post<{
    task: Task | null;
    series: RecurringTaskSeries;
    created: boolean;
  }>(`/workspaces/${workspaceId}/recurring-tasks/${seriesId}/generate-now`);
}

export async function deleteRecurringSeries(
  workspaceId: string,
  seriesId: string,
  deleteOccurrences = false
): Promise<void> {
  const qs = deleteOccurrences ? "?deleteOccurrences=true" : "";
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/recurring-tasks/${seriesId}${qs}`
  );
}
