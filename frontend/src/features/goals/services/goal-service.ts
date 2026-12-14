import { apiClient, buildQueryString } from "@/lib/api-client";
import type {
  Goal,
  GoalProgressHistory,
  GoalStatus,
  GoalTargetType,
  GoalVisibility,
} from "@/types";

export interface GoalTargetInput {
  id?: string;
  title: string;
  targetType?: GoalTargetType;
  startValue?: number;
  currentValue?: number;
  targetValue: number;
  unit?: string;
  currencyCode?: string;
  linkedTaskIds?: string[];
  ownerId?: string;
}

export interface CreateGoalInput {
  spaceId?: string | null;
  title: string;
  description?: string;
  status?: GoalStatus;
  progressPercent?: number;
  visibility?: GoalVisibility;
  ownerId?: string;
  memberIds?: string[];
  teamId?: string | null;
  startDate?: string | null;
  dueDate: string;
  keyResults?: GoalTargetInput[];
  linkedTaskIds?: string[];
}

export interface UpdateGoalInput extends Partial<CreateGoalInput> {
  isArchived?: boolean;
  progressNote?: string;
}

export async function listGoals(
  workspaceId: string,
  params?: {
    spaceId?: string;
    status?: GoalStatus;
    visibility?: GoalVisibility;
    isArchived?: boolean;
  }
): Promise<Goal[]> {
  const qs = buildQueryString(
    params as Record<string, string | number | boolean | undefined | null>
  );
  return apiClient.get<Goal[]>(`/workspaces/${workspaceId}/goals${qs}`);
}

export async function createGoal(
  workspaceId: string,
  input: CreateGoalInput
): Promise<Goal> {
  return apiClient.post<Goal>(`/workspaces/${workspaceId}/goals`, input);
}

export async function updateGoal(
  workspaceId: string,
  goalId: string,
  input: UpdateGoalInput
): Promise<Goal> {
  return apiClient.patch<Goal>(
    `/workspaces/${workspaceId}/goals/${goalId}`,
    input
  );
}

export async function updateGoalTargetProgress(
  workspaceId: string,
  goalId: string,
  targetId: string,
  input: { currentValue: number; note?: string }
): Promise<Goal> {
  return apiClient.post<Goal>(
    `/workspaces/${workspaceId}/goals/${goalId}/targets/${targetId}/progress`,
    input
  );
}

export async function listGoalHistory(
  workspaceId: string,
  goalId: string
): Promise<GoalProgressHistory[]> {
  const data = await apiClient.get<{ history: GoalProgressHistory[] }>(
    `/workspaces/${workspaceId}/goals/${goalId}/history`
  );
  return data.history;
}

export async function deleteGoal(
  workspaceId: string,
  goalId: string
): Promise<{ id: string }> {
  return apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/goals/${goalId}`
  );
}
