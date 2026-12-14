import { API_BASE_URL, apiClient, buildQueryString } from "@/lib/api-client";
import type {
  DocVisibility,
  Document,
  DocumentComment,
  DocumentMedia,
  DocumentVersion,
} from "@/types";

export interface ListDocumentsParams {
  spaceId?: string;
  parentDocId?: string | "null";
  isPinned?: boolean;
  isPublished?: boolean;
  isArchived?: boolean;
  sharedWithMe?: boolean;
  search?: string;
}

export interface CreateDocInput {
  spaceId?: string | null;
  parentDocId?: string | null;
  title: string;
  excerpt?: string;
  content?: string;
  icon?: string;
  tags?: string[];
  collaboratorIds?: string[];
  linkedTaskIds?: string[];
  visibility?: DocVisibility;
  isPinned?: boolean;
  isPublished?: boolean;
}

export interface UpdateDocInput {
  spaceId?: string | null;
  parentDocId?: string | null;
  title?: string;
  excerpt?: string;
  content?: string;
  icon?: string;
  tags?: string[];
  collaboratorIds?: string[];
  linkedTaskIds?: string[];
  visibility?: DocVisibility;
  isPinned?: boolean;
  isPublished?: boolean;
  isArchived?: boolean;
  saveVersion?: boolean;
  changeSummary?: string;
}

export function resolveBackendMediaUrl(relativeOrFullUrl: string): string {
  if (/^https?:\/\//i.test(relativeOrFullUrl)) {
    return relativeOrFullUrl;
  }
  const serverOrigin = API_BASE_URL.replace(/\/api(?:\/v\d+)?\/?$/i, "");
  return `${serverOrigin}${relativeOrFullUrl.startsWith("/") ? "" : "/"}${relativeOrFullUrl}`;
}

export async function listDocuments(
  workspaceId: string,
  params?: ListDocumentsParams
): Promise<Document[]> {
  const qs = buildQueryString(
    params as Record<string, string | number | boolean | undefined | null>
  );
  return apiClient.get<Document[]>(
    `/workspaces/${workspaceId}/documents${qs}`
  );
}

export async function getDocument(
  workspaceId: string,
  docId: string
): Promise<Document> {
  return apiClient.get<Document>(
    `/workspaces/${workspaceId}/documents/${docId}`
  );
}

export async function createDocument(
  workspaceId: string,
  input: CreateDocInput
): Promise<Document> {
  return apiClient.post<Document>(
    `/workspaces/${workspaceId}/documents`,
    input
  );
}

export async function updateDocument(
  workspaceId: string,
  docId: string,
  input: UpdateDocInput
): Promise<Document> {
  return apiClient.patch<Document>(
    `/workspaces/${workspaceId}/documents/${docId}`,
    input
  );
}

export async function deleteDocument(
  workspaceId: string,
  docId: string
): Promise<{ id: string }> {
  return apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/documents/${docId}`
  );
}

export async function listDocumentVersions(
  workspaceId: string,
  docId: string
): Promise<DocumentVersion[]> {
  const data = await apiClient.get<{ versions: DocumentVersion[] }>(
    `/workspaces/${workspaceId}/documents/${docId}/versions`
  );
  return data.versions;
}

export async function restoreDocumentVersion(
  workspaceId: string,
  docId: string,
  versionId: string
): Promise<Document> {
  return apiClient.post<Document>(
    `/workspaces/${workspaceId}/documents/${docId}/versions/${versionId}/restore`,
    {}
  );
}

export async function listDocumentComments(
  workspaceId: string,
  docId: string
): Promise<DocumentComment[]> {
  const data = await apiClient.get<{ comments: DocumentComment[] }>(
    `/workspaces/${workspaceId}/documents/${docId}/comments`
  );
  return data.comments;
}

export async function createDocumentComment(
  workspaceId: string,
  docId: string,
  input: { body: string; quote?: string; mentions?: string[] }
): Promise<DocumentComment> {
  const data = await apiClient.post<{ comment: DocumentComment }>(
    `/workspaces/${workspaceId}/documents/${docId}/comments`,
    input
  );
  return data.comment;
}

export async function updateDocumentComment(
  workspaceId: string,
  docId: string,
  commentId: string,
  input: { body?: string; resolved?: boolean }
): Promise<DocumentComment> {
  const data = await apiClient.patch<{ comment: DocumentComment }>(
    `/workspaces/${workspaceId}/documents/${docId}/comments/${commentId}`,
    input
  );
  return data.comment;
}

export async function deleteDocumentComment(
  workspaceId: string,
  docId: string,
  commentId: string
): Promise<void> {
  await apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/documents/${docId}/comments/${commentId}`
  );
}

export async function uploadDocumentImage(
  workspaceId: string,
  docId: string,
  file: File
): Promise<DocumentMedia> {
  const data = await apiClient.uploadFile<{ media: DocumentMedia }>(
    `/workspaces/${workspaceId}/documents/${docId}/media`,
    file
  );
  return data.media;
}
