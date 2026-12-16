import { apiClient, buildQueryString, type PaginationMeta } from "@/lib/api-client";
import type {
  ApplyProjectTemplateResult,
  ApplyTaskTemplateResult,
  CustomFieldOption,
  CustomFieldPrimitiveValue,
  CustomFieldType,
  ProjectTemplate,
  ProjectTemplateCustomField,
  ProjectTemplateFolder,
  ProjectTemplateList,
  ProjectTemplateSpaceConfig,
  ProjectTemplateStatus,
  ProjectTemplateTask,
  StatusCategory,
  TaskPriority,
  TaskTemplate,
  TemplateAttachmentRef,
  TemplateChecklistItem,
  TemplateSubtaskNode,
  TemplateVisibility,
} from "@/types";

export interface ListTemplatesParams {
  search?: string;
  visibility?: TemplateVisibility;
  category?: string;
  isArchived?: boolean;
  page?: number;
  limit?: number;
  sort?:
    | "updatedAt"
    | "-updatedAt"
    | "createdAt"
    | "-createdAt"
    | "name"
    | "-name"
    | "usageCount"
    | "-usageCount";
}

export interface TaskTemplatePayloadInput {
  title: string;
  description?: string;
  priority?: TaskPriority;
  statusId?: string | null;
  statusCategory?: StatusCategory | null;
  tags?: string[];
  estimatedMinutes?: number | null;
  storyPoints?: number | null;
  startOffsetDays?: number | null;
  dueOffsetDays?: number | null;
  assigneeIds?: string[];
  watcherIds?: string[];
  subtasks?: TemplateSubtaskNode[];
  checklistItems?: TemplateChecklistItem[];
  customFields?: Array<{
    fieldId?: string | null;
    name: string;
    type: CustomFieldType;
    required?: boolean;
    options?: CustomFieldOption[];
    value: CustomFieldPrimitiveValue;
  }>;
  dependencyTaskIds?: string[];
  attachments?: TemplateAttachmentRef[];
}

export interface CreateTaskTemplateInput {
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  visibility?: TemplateVisibility;
  template: TaskTemplatePayloadInput;
}

export interface UpdateTaskTemplateInput {
  name?: string;
  description?: string;
  category?: string;
  tags?: string[];
  visibility?: TemplateVisibility;
  template?: TaskTemplatePayloadInput;
}

export interface SaveTaskAsTemplateInput {
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  visibility?: TemplateVisibility;
  includeDescription?: boolean;
  includeSubtasks?: boolean;
  includeChecklists?: boolean;
  includeCustomFields?: boolean;
  includeEstimatedMinutes?: boolean;
  includeAssignees?: boolean;
  includeDependencies?: boolean;
  includeAttachments?: boolean;
  includeTags?: boolean;
}

export interface ApplyTaskTemplateInput {
  listId: string;
  titleOverride?: string;
  statusIdOverride?: string;
  anchorDate?: string;
  startDate?: string;
  dueDate?: string;
  includeDescription?: boolean;
  includeSubtasks?: boolean;
  includeChecklists?: boolean;
  includeCustomFields?: boolean;
  includeEstimatedMinutes?: boolean;
  includeAssignees?: boolean;
  includeDependencies?: boolean;
  includeAttachments?: boolean;
  includeTags?: boolean;
}

export interface CreateProjectTemplateInput {
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  visibility?: TemplateVisibility;
  spaceConfig: ProjectTemplateSpaceConfig;
  customStatuses?: ProjectTemplateStatus[];
  customFields?: ProjectTemplateCustomField[];
  folders?: ProjectTemplateFolder[];
  lists?: ProjectTemplateList[];
  tasks?: ProjectTemplateTask[];
}

export type UpdateProjectTemplateInput = Partial<CreateProjectTemplateInput>;

export interface SaveProjectAsTemplateInput {
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  visibility?: TemplateVisibility;
  includeFolders?: boolean;
  includeLists?: boolean;
  includeTasks?: boolean;
  includeSubtasks?: boolean;
  includeChecklists?: boolean;
  includeDependencies?: boolean;
  includeCustomStatuses?: boolean;
  includeCustomFields?: boolean;
  includeViews?: boolean;
  includeAssignees?: boolean;
}

export interface ApplyProjectTemplateInput {
  name: string;
  description?: string;
  color?: string;
  icon?: string;
  isPrivate?: boolean;
  memberIds?: string[];
  anchorDate?: string;
  includeFolders?: boolean;
  includeLists?: boolean;
  includeTasks?: boolean;
  includeSubtasks?: boolean;
  includeChecklists?: boolean;
  includeDependencies?: boolean;
  includeCustomStatuses?: boolean;
  includeCustomFields?: boolean;
  includeViews?: boolean;
  includeAssignees?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Task Template API                                                          */
/* -------------------------------------------------------------------------- */

export async function listTaskTemplates(
  workspaceId: string,
  params: ListTemplatesParams = {}
): Promise<{ items: TaskTemplate[]; meta?: PaginationMeta }> {
  const qs = buildQueryString({
    search: params.search,
    visibility: params.visibility,
    category: params.category,
    isArchived:
      params.isArchived !== undefined ? String(params.isArchived) : undefined,
    page: params.page,
    limit: params.limit,
    sort: params.sort,
  });
  const res = await apiClient.getWithMeta<TaskTemplate[]>(
    `/workspaces/${workspaceId}/templates/tasks${qs}`
  );
  return { items: res.data, meta: res.meta };
}

export async function getTaskTemplate(
  workspaceId: string,
  templateId: string
): Promise<TaskTemplate> {
  const data = await apiClient.get<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}`
  );
  return data.template;
}

export async function createTaskTemplate(
  workspaceId: string,
  input: CreateTaskTemplateInput
): Promise<TaskTemplate> {
  const data = await apiClient.post<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks`,
    input
  );
  return data.template;
}

export async function saveTaskAsTemplate(
  workspaceId: string,
  taskId: string,
  input: SaveTaskAsTemplateInput
): Promise<TaskTemplate> {
  const data = await apiClient.post<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks/from-task/${taskId}`,
    input
  );
  return data.template;
}

export async function updateTaskTemplate(
  workspaceId: string,
  templateId: string,
  input: UpdateTaskTemplateInput
): Promise<TaskTemplate> {
  const data = await apiClient.patch<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}`,
    input
  );
  return data.template;
}

export async function duplicateTaskTemplate(
  workspaceId: string,
  templateId: string
): Promise<TaskTemplate> {
  const data = await apiClient.post<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}/duplicate`
  );
  return data.template;
}

export async function archiveTaskTemplate(
  workspaceId: string,
  templateId: string
): Promise<TaskTemplate> {
  const data = await apiClient.post<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}/archive`
  );
  return data.template;
}

export async function restoreTaskTemplate(
  workspaceId: string,
  templateId: string
): Promise<TaskTemplate> {
  const data = await apiClient.post<{ template: TaskTemplate }>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}/restore`
  );
  return data.template;
}

export async function deleteTaskTemplate(
  workspaceId: string,
  templateId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}`
  );
}

export async function applyTaskTemplate(
  workspaceId: string,
  templateId: string,
  input: ApplyTaskTemplateInput
): Promise<ApplyTaskTemplateResult> {
  return apiClient.post<ApplyTaskTemplateResult>(
    `/workspaces/${workspaceId}/templates/tasks/${templateId}/apply`,
    input
  );
}

/* -------------------------------------------------------------------------- */
/* Project Template API                                                       */
/* -------------------------------------------------------------------------- */

export async function listProjectTemplates(
  workspaceId: string,
  params: ListTemplatesParams = {}
): Promise<{ items: ProjectTemplate[]; meta?: PaginationMeta }> {
  const qs = buildQueryString({
    search: params.search,
    visibility: params.visibility,
    category: params.category,
    isArchived:
      params.isArchived !== undefined ? String(params.isArchived) : undefined,
    page: params.page,
    limit: params.limit,
    sort: params.sort,
  });
  const res = await apiClient.getWithMeta<ProjectTemplate[]>(
    `/workspaces/${workspaceId}/templates/projects${qs}`
  );
  return { items: res.data, meta: res.meta };
}

export async function getProjectTemplate(
  workspaceId: string,
  templateId: string
): Promise<ProjectTemplate> {
  const data = await apiClient.get<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}`
  );
  return data.template;
}

export async function createProjectTemplate(
  workspaceId: string,
  input: CreateProjectTemplateInput
): Promise<ProjectTemplate> {
  const data = await apiClient.post<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects`,
    input
  );
  return data.template;
}

export async function saveProjectAsTemplate(
  workspaceId: string,
  spaceId: string,
  input: SaveProjectAsTemplateInput
): Promise<ProjectTemplate> {
  const data = await apiClient.post<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects/from-space/${spaceId}`,
    input
  );
  return data.template;
}

export async function updateProjectTemplate(
  workspaceId: string,
  templateId: string,
  input: UpdateProjectTemplateInput
): Promise<ProjectTemplate> {
  const data = await apiClient.patch<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}`,
    input
  );
  return data.template;
}

export async function duplicateProjectTemplate(
  workspaceId: string,
  templateId: string
): Promise<ProjectTemplate> {
  const data = await apiClient.post<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}/duplicate`
  );
  return data.template;
}

export async function archiveProjectTemplate(
  workspaceId: string,
  templateId: string
): Promise<ProjectTemplate> {
  const data = await apiClient.post<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}/archive`
  );
  return data.template;
}

export async function restoreProjectTemplate(
  workspaceId: string,
  templateId: string
): Promise<ProjectTemplate> {
  const data = await apiClient.post<{ template: ProjectTemplate }>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}/restore`
  );
  return data.template;
}

export async function deleteProjectTemplate(
  workspaceId: string,
  templateId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}`
  );
}

export async function applyProjectTemplate(
  workspaceId: string,
  templateId: string,
  input: ApplyProjectTemplateInput
): Promise<ApplyProjectTemplateResult> {
  return apiClient.post<ApplyProjectTemplateResult>(
    `/workspaces/${workspaceId}/templates/projects/${templateId}/apply`,
    input
  );
}
