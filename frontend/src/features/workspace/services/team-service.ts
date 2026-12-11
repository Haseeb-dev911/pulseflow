import { apiClient } from "@/lib/api-client";
import type { Team } from "@/types";
import type { CreateTeamInput, UpdateTeamInput } from "../types";

export async function listTeams(workspaceId: string): Promise<Team[]> {
  const data = await apiClient.get<{ teams: Team[] }>(
    `/workspaces/${workspaceId}/teams`
  );
  return data.teams;
}

export async function createTeam(
  workspaceId: string,
  input: CreateTeamInput
): Promise<Team> {
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    leadId: input.leadId,
  };
  if (input.description !== undefined) {
    body.description = input.description.trim();
  }
  if (input.color !== undefined) {
    body.color = input.color.trim();
  }
  if (input.memberIds !== undefined) {
    body.memberIds = input.memberIds;
  }

  const data = await apiClient.post<{ team: Team }>(
    `/workspaces/${workspaceId}/teams`,
    body
  );
  return data.team;
}

export async function updateTeam(
  workspaceId: string,
  teamId: string,
  updates: UpdateTeamInput
): Promise<Team> {
  const body: Record<string, unknown> = {};
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.description !== undefined) {
    body.description = updates.description.trim();
  }
  if (updates.color !== undefined) body.color = updates.color.trim();
  if (updates.leadId !== undefined) body.leadId = updates.leadId;
  if (updates.memberIds !== undefined) body.memberIds = updates.memberIds;

  const data = await apiClient.patch<{ team: Team }>(
    `/workspaces/${workspaceId}/teams/${teamId}`,
    body
  );
  return data.team;
}

export async function deleteTeam(
  workspaceId: string,
  teamId: string
): Promise<void> {
  await apiClient.delete<null>(`/workspaces/${workspaceId}/teams/${teamId}`);
}
