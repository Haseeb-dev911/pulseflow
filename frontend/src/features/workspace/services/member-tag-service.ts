import { apiClient } from "@/lib/api-client";
import type { MemberTag } from "@/types/workspace";

export async function listMemberTags(workspaceId: string): Promise<MemberTag[]> {
  const data = await apiClient.get<{ tags: MemberTag[] }>(
    `/workspaces/${workspaceId}/member-tags`
  );
  return data.tags;
}

export async function createMemberTag(
  workspaceId: string,
  input: { name: string; color?: string; description?: string }
): Promise<MemberTag> {
  const data = await apiClient.post<{ tag: MemberTag }>(
    `/workspaces/${workspaceId}/member-tags`,
    {
      name: input.name.trim(),
      ...(input.color ? { color: input.color.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() }
        : {}),
    }
  );
  return data.tag;
}

export async function updateMemberTag(
  workspaceId: string,
  tagId: string,
  updates: { name?: string; color?: string; description?: string }
): Promise<MemberTag> {
  const body: Record<string, unknown> = {};
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.color !== undefined) body.color = updates.color.trim();
  if (updates.description !== undefined) {
    body.description = updates.description.trim();
  }

  const data = await apiClient.patch<{ tag: MemberTag }>(
    `/workspaces/${workspaceId}/member-tags/${tagId}`,
    body
  );
  return data.tag;
}

export async function deleteMemberTag(
  workspaceId: string,
  tagId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/member-tags/${tagId}`
  );
}
