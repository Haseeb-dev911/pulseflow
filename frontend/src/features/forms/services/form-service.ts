import { API_BASE_URL, apiClient, buildQueryString } from "@/lib/api-client";
import type {
  Form,
  FormField,
  FormSubmission,
  PublicFormSchema,
  Task,
} from "@/types";

export interface CreateFormInput {
  spaceId: string;
  targetListId: string;
  title: string;
  description?: string;
  publicSlug?: string;
  isActive?: boolean;
  isPublished?: boolean;
  autoCreateTask?: boolean;
  confirmationMessage?: string;
  accentColor?: string;
  fields?: FormField[];
}

export interface UpdateFormInput extends Partial<CreateFormInput> {
  isArchived?: boolean;
}

export async function listForms(
  workspaceId: string,
  params?: { spaceId?: string; isActive?: boolean; isArchived?: boolean }
): Promise<Form[]> {
  const qs = buildQueryString(
    params as Record<string, string | number | boolean | undefined | null>
  );
  return apiClient.get<Form[]>(`/workspaces/${workspaceId}/forms${qs}`);
}

export async function createForm(
  workspaceId: string,
  input: CreateFormInput
): Promise<Form> {
  return apiClient.post<Form>(`/workspaces/${workspaceId}/forms`, input);
}

export async function updateForm(
  workspaceId: string,
  formId: string,
  input: UpdateFormInput
): Promise<Form> {
  return apiClient.patch<Form>(
    `/workspaces/${workspaceId}/forms/${formId}`,
    input
  );
}

export async function deleteForm(
  workspaceId: string,
  formId: string
): Promise<{ id: string }> {
  return apiClient.delete<{ id: string }>(
    `/workspaces/${workspaceId}/forms/${formId}`
  );
}

export async function listFormSubmissions(
  workspaceId: string,
  formId: string,
  params?: { page?: number; limit?: number; search?: string; hasTask?: boolean }
): Promise<{ items: FormSubmission[]; total: number }> {
  const qs = buildQueryString(
    params as Record<string, string | number | boolean | undefined | null>
  );
  const res = await apiClient.getWithMeta<FormSubmission[]>(
    `/workspaces/${workspaceId}/forms/${formId}/submissions${qs}`
  );
  return {
    items: res.data,
    total: res.meta?.total ?? res.data.length,
  };
}

export async function convertSubmissionToTask(
  workspaceId: string,
  formId: string,
  submissionId: string
): Promise<{ submission: FormSubmission; task: Task }> {
  return apiClient.post<{ submission: FormSubmission; task: Task }>(
    `/workspaces/${workspaceId}/forms/${formId}/submissions/${submissionId}/convert-task`,
    {}
  );
}

export function getFormSubmissionsCsvExportUrl(
  workspaceId: string,
  formId: string
): string {
  return `${API_BASE_URL}/workspaces/${workspaceId}/forms/${formId}/submissions/export`;
}

export function getPublicFormPageUrl(publicSlugOrId: string): string {
  if (typeof window !== "undefined") {
    return `${window.location.origin}/f/${publicSlugOrId}`;
  }
  return `/f/${publicSlugOrId}`;
}

export async function uploadWorkspaceFormFile(
  workspaceId: string,
  formId: string,
  file: File
): Promise<{ id: string; name: string; mimeType: string; sizeBytes: number; url: string }> {
  const data = await apiClient.uploadFile<{
    upload: { id: string; name: string; mimeType: string; sizeBytes: number; url: string };
  }>(`/workspaces/${workspaceId}/forms/${formId}/uploads`, file);
  return data.upload;
}

export async function submitWorkspaceForm(
  workspaceId: string,
  formId: string,
  payload: {
    submitterName?: string;
    submitterEmail?: string;
    answers: Record<string, unknown>;
  }
): Promise<{ submission: FormSubmission; task: Task | null }> {
  return apiClient.post<{ submission: FormSubmission; task: Task | null }>(
    `/workspaces/${workspaceId}/forms/${formId}/submit`,
    payload
  );
}

// ---- Unauthenticated public intake calls (credentials omitted intentionally) ----

export async function fetchPublicForm(
  slugOrId: string
): Promise<PublicFormSchema> {
  const res = await fetch(`${API_BASE_URL}/public/forms/${slugOrId}`, {
    method: "GET",
    credentials: "omit",
  });
  const payload = await res.json();
  if (!res.ok || !payload.success) {
    throw new Error(
      payload?.message ?? "This form is unavailable or no longer published."
    );
  }
  return payload.data.form as PublicFormSchema;
}

export async function uploadPublicFormFile(
  slugOrId: string,
  file: File
): Promise<{ id: string; name: string; mimeType: string; sizeBytes: number }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE_URL}/public/forms/${slugOrId}/uploads`, {
    method: "POST",
    body: formData,
    credentials: "omit",
  });
  const payload = await res.json();
  if (!res.ok || !payload.success) {
    throw new Error(
      payload?.message ?? "Oops, sorry! File upload failed. Check size/format."
    );
  }
  return payload.data.upload;
}

export async function submitPublicForm(
  slugOrId: string,
  payload: {
    submitterName?: string;
    submitterEmail?: string;
    answers: Record<string, unknown>;
  }
): Promise<{
  submissionId: string;
  confirmationMessage: string;
  taskKey?: string;
}> {
  const res = await fetch(`${API_BASE_URL}/public/forms/${slugOrId}/submit`, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok || !body.success) {
    throw new Error(
      body?.message ?? "Oops, sorry! Could not submit the form."
    );
  }
  return body.data;
}
