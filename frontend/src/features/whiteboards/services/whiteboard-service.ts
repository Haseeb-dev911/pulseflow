import { apiClient, buildQueryString } from "@/lib/api-client";
import type {
  Whiteboard,
  WhiteboardBackground,
  WhiteboardComment,
  WhiteboardObject,
  WhiteboardSnapshot,
  WhiteboardVisibility,
} from "@/types";

export interface CreateWhiteboardInput {
  spaceId?: string | null;
  title: string;
  description?: string;
  visibility?: WhiteboardVisibility;
  background?: WhiteboardBackground;
  collaboratorIds?: string[];
}

export interface UpdateWhiteboardInput extends Partial<CreateWhiteboardInput> {
  isArchived?: boolean;
}

export async function listWhiteboards(
  workspaceId: string,
  params?: { spaceId?: string; isArchived?: boolean; search?: string }
): Promise<Whiteboard[]> {
  const qs = buildQueryString(
    params as Record<string, string | number | boolean | undefined | null>
  );
  return apiClient.get<Whiteboard[]>(
    `/workspaces/${workspaceId}/whiteboards${qs}`
  );
}

export async function getWhiteboardState(
  workspaceId: string,
  boardId: string
): Promise<{
  whiteboard: Whiteboard;
  objects: WhiteboardObject[];
  comments: WhiteboardComment[];
}> {
  return apiClient.get<{
    whiteboard: Whiteboard;
    objects: WhiteboardObject[];
    comments: WhiteboardComment[];
  }>(`/workspaces/${workspaceId}/whiteboards/${boardId}`);
}

export async function createWhiteboard(
  workspaceId: string,
  input: CreateWhiteboardInput
): Promise<Whiteboard> {
  return apiClient.post<Whiteboard>(
    `/workspaces/${workspaceId}/whiteboards`,
    input
  );
}

export async function updateWhiteboard(
  workspaceId: string,
  boardId: string,
  input: UpdateWhiteboardInput
): Promise<Whiteboard> {
  return apiClient.patch<Whiteboard>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}`,
    input
  );
}

export async function deleteWhiteboard(
  workspaceId: string,
  boardId: string
): Promise<{ id: string }> {
  return apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}`
  );
}

export async function syncWhiteboardObjects(
  workspaceId: string,
  boardId: string,
  payload: {
    upsertObjects: WhiteboardObject[];
    deleteClientIds: string[];
  }
): Promise<{ whiteboard: Whiteboard; objects: WhiteboardObject[] }> {
  const sanitized = payload.upsertObjects.map((o) => ({
    clientId: o.clientId,
    type: o.type,
    x: Math.round(o.x),
    y: Math.round(o.y),
    width: Math.max(0, Math.round(o.width)),
    height: Math.max(0, Math.round(o.height)),
    ...(o.x2 !== undefined ? { x2: Math.round(o.x2) } : {}),
    ...(o.y2 !== undefined ? { y2: Math.round(o.y2) } : {}),
    ...(o.fromObjectId ? { fromObjectId: o.fromObjectId } : {}),
    ...(o.toObjectId ? { toObjectId: o.toObjectId } : {}),
    ...(o.points ? { points: o.points } : {}),
    ...(o.text !== undefined ? { text: o.text } : {}),
    ...(o.fillColor ? { fillColor: o.fillColor } : {}),
    ...(o.strokeColor ? { strokeColor: o.strokeColor } : {}),
    ...(o.strokeWidth !== undefined ? { strokeWidth: o.strokeWidth } : {}),
    ...(o.fontSize !== undefined ? { fontSize: o.fontSize } : {}),
    ...(o.groupId ? { groupId: o.groupId } : {}),
    zIndex: o.zIndex ?? 0,
    ...(o.entityRef ? { entityRef: o.entityRef } : {}),
  }));

  return apiClient.put<{
    whiteboard: Whiteboard;
    objects: WhiteboardObject[];
  }>(`/workspaces/${workspaceId}/whiteboards/${boardId}/objects/batch`, {
    upsertObjects: sanitized,
    deleteClientIds: payload.deleteClientIds,
  });
}

export async function listWhiteboardSnapshots(
  workspaceId: string,
  boardId: string
): Promise<WhiteboardSnapshot[]> {
  const data = await apiClient.get<{ snapshots: WhiteboardSnapshot[] }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}/snapshots`
  );
  return data.snapshots;
}

export async function createWhiteboardSnapshot(
  workspaceId: string,
  boardId: string,
  title: string
): Promise<WhiteboardSnapshot> {
  const data = await apiClient.post<{ snapshot: WhiteboardSnapshot }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}/snapshots`,
    { title }
  );
  return data.snapshot;
}

export async function restoreWhiteboardSnapshot(
  workspaceId: string,
  boardId: string,
  snapshotId: string
): Promise<{ whiteboard: Whiteboard; objects: WhiteboardObject[] }> {
  return apiClient.post<{
    whiteboard: Whiteboard;
    objects: WhiteboardObject[];
  }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}/snapshots/${snapshotId}/restore`,
    {}
  );
}

export async function createWhiteboardComment(
  workspaceId: string,
  boardId: string,
  input: { objectId?: string; x?: number; y?: number; body: string }
): Promise<WhiteboardComment> {
  const data = await apiClient.post<{ comment: WhiteboardComment }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}/comments`,
    input
  );
  return data.comment;
}

export async function updateWhiteboardComment(
  workspaceId: string,
  boardId: string,
  commentId: string,
  input: { body?: string; resolved?: boolean }
): Promise<WhiteboardComment> {
  const data = await apiClient.patch<{ comment: WhiteboardComment }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}/comments/${commentId}`,
    input
  );
  return data.comment;
}

export async function deleteWhiteboardComment(
  workspaceId: string,
  boardId: string,
  commentId: string
): Promise<void> {
  await apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/whiteboards/${boardId}/comments/${commentId}`
  );
}
