import {
  ApiError,
  apiClient,
  buildQueryString,
  type PaginationMeta,
} from "@/lib/api-client";
import type {
  Attachment,
  CustomField,
  CustomPermissionOverrides,
  CustomStatus,
  Folder,
  List,
  Notification,
  Role,
  Space,
  Subtask,
  Task,
  Workspace,
  WorkspaceMember,
} from "@/types";
import type { CommentWithAuthor } from "@/types/workspace";
import type {
  CreateCustomFieldInput,
  CreateCustomStatusInput,
  CreateFolderInput,
  CreateListInput,
  CreateSpaceInput,
  CreateTaskInput,
  CreateWorkspaceInput,
  UpdateCustomFieldInput,
  UpdateCustomStatusInput,
  UpdateFolderInput,
  UpdateListInput,
  UpdateSpaceInput,
  UpdateTaskInput,
  UpdateWorkspaceInput,
  WorkspaceSnapshot,
} from "../types";

export async function getWorkspaces(): Promise<Workspace[]> {
  const data = await apiClient.get<{ workspaces: Workspace[] }>("/workspaces");
  return data.workspaces;
}

export async function getWorkspaceById(
  workspaceId: string
): Promise<Workspace | null> {
  try {
    const data = await apiClient.get<{ workspace: Workspace }>(
      `/workspaces/${workspaceId}`
    );
    return data.workspace;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function createWorkspace(
  input: CreateWorkspaceInput
): Promise<Workspace> {
  const body: Record<string, unknown> = {
    name: input.name.trim(),
  };
  if (input.slug?.trim()) body.slug = input.slug.trim();
  if (input.description !== undefined) {
    body.description = input.description.trim();
  }
  if (input.logoColor !== undefined) body.logoColor = input.logoColor.trim();
  if (input.plan !== undefined) body.plan = input.plan;
  if (input.initialSpace) {
    const initialSpace: Record<string, string> = {};
    if (input.initialSpace.name?.trim()) {
      initialSpace.name = input.initialSpace.name.trim();
    }
    if (input.initialSpace.color?.trim()) {
      initialSpace.color = input.initialSpace.color.trim();
    }
    if (input.initialSpace.icon?.trim()) {
      initialSpace.icon = input.initialSpace.icon.trim();
    }
    if (Object.keys(initialSpace).length > 0) {
      body.initialSpace = initialSpace;
    }
  }
  if (input.initialList?.name?.trim()) {
    body.initialList = { name: input.initialList.name.trim() };
  }

  const data = await apiClient.post<{ workspace: Workspace }>(
    "/workspaces",
    body
  );
  return data.workspace;
}

export async function updateWorkspace(
  workspaceId: string,
  updates: UpdateWorkspaceInput
): Promise<Workspace> {
  const body: Record<string, unknown> = {};
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.description !== undefined) {
    body.description = updates.description.trim();
  }
  if (updates.logoColor !== undefined) {
    body.logoColor = updates.logoColor.trim();
  }
  if (updates.plan !== undefined) body.plan = updates.plan;

  const data = await apiClient.patch<{ workspace: Workspace }>(
    `/workspaces/${workspaceId}`,
    body
  );
  return data.workspace;
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await apiClient.delete<null>(`/workspaces/${workspaceId}`);
}

export async function transferOwnership(
  workspaceId: string,
  targetUserId: string
): Promise<Workspace> {
  const data = await apiClient.post<{ workspace: Workspace }>(
    `/workspaces/${workspaceId}/transfer-ownership`,
    { targetUserId }
  );
  return data.workspace;
}

export async function getWorkspaceSnapshot(
  workspaceId: string
): Promise<WorkspaceSnapshot> {
  return apiClient.get<WorkspaceSnapshot>(
    `/workspaces/${workspaceId}/snapshot`
  );
}

export async function switchWorkspace(
  workspaceId: string
): Promise<WorkspaceSnapshot> {
  return getWorkspaceSnapshot(workspaceId);
}

export async function getSpacesByWorkspace(
  workspaceId: string
): Promise<Space[]> {
  const data = await apiClient.get<{ spaces: Space[] }>(
    `/workspaces/${workspaceId}/spaces`
  );
  return data.spaces;
}

export async function createSpace(input: CreateSpaceInput): Promise<Space> {
  const body: Record<string, unknown> = {
    name: input.name.trim(),
  };
  if (input.description !== undefined) {
    body.description = input.description.trim();
  }
  if (input.color !== undefined) body.color = input.color.trim();
  if (input.icon !== undefined) body.icon = input.icon.trim();
  if (input.isPrivate !== undefined) body.isPrivate = Boolean(input.isPrivate);
  if (input.memberIds !== undefined) body.memberIds = input.memberIds;
  if (input.defaultView !== undefined) body.defaultView = input.defaultView;
  if (input.statusIds !== undefined) body.statusIds = input.statusIds;
  if (input.order !== undefined) body.order = input.order;

  const data = await apiClient.post<{ space: Space }>(
    `/workspaces/${input.workspaceId}/spaces`,
    body
  );
  return data.space;
}

export async function updateSpace(
  workspaceId: string,
  spaceId: string,
  updates: UpdateSpaceInput
): Promise<Space> {
  const body: Record<string, unknown> = {};
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.description !== undefined) {
    body.description = updates.description.trim();
  }
  if (updates.color !== undefined) body.color = updates.color.trim();
  if (updates.icon !== undefined) body.icon = updates.icon.trim();
  if (updates.isPrivate !== undefined) body.isPrivate = updates.isPrivate;
  if (updates.memberIds !== undefined) body.memberIds = updates.memberIds;
  if (updates.defaultView !== undefined) body.defaultView = updates.defaultView;
  if (updates.statusIds !== undefined) body.statusIds = updates.statusIds;
  if (updates.order !== undefined) body.order = updates.order;

  let latest: Space | null = null;
  if (Object.keys(body).length > 0) {
    const data = await apiClient.patch<{ space: Space }>(
      `/workspaces/${workspaceId}/spaces/${spaceId}`,
      body
    );
    latest = data.space;
  }

  if (updates.isArchived === true) {
    return archiveSpace(workspaceId, spaceId);
  }
  if (updates.isArchived === false) {
    return restoreSpace(workspaceId, spaceId);
  }

  if (!latest) {
    throw new Error("No valid space fields provided to update.");
  }
  return latest;
}

export async function archiveSpace(
  workspaceId: string,
  spaceId: string
): Promise<Space> {
  const data = await apiClient.post<{ space: Space }>(
    `/workspaces/${workspaceId}/spaces/${spaceId}/archive`
  );
  return data.space;
}

export async function restoreSpace(
  workspaceId: string,
  spaceId: string
): Promise<Space> {
  const data = await apiClient.post<{ space: Space }>(
    `/workspaces/${workspaceId}/spaces/${spaceId}/restore`
  );
  return data.space;
}

export async function deleteSpace(
  workspaceId: string,
  spaceId: string
): Promise<void> {
  await apiClient.delete<null>(`/workspaces/${workspaceId}/spaces/${spaceId}`);
}

export async function addSpaceMember(
  workspaceId: string,
  spaceId: string,
  userId: string
): Promise<Space> {
  const data = await apiClient.post<{ space: Space }>(
    `/workspaces/${workspaceId}/spaces/${spaceId}/members`,
    { userId }
  );
  return data.space;
}

export async function removeSpaceMember(
  workspaceId: string,
  spaceId: string,
  userId: string
): Promise<Space> {
  const data = await apiClient.delete<{ space: Space }>(
    `/workspaces/${workspaceId}/spaces/${spaceId}/members/${userId}`
  );
  return data.space;
}

export async function getFoldersBySpace(
  workspaceId: string,
  spaceId: string
): Promise<Folder[]> {
  const data = await apiClient.get<{ folders: Folder[] }>(
    `/workspaces/${workspaceId}/spaces/${spaceId}/folders`
  );
  return data.folders;
}

export async function createFolder(
  input: CreateFolderInput
): Promise<Folder> {
  const body: Record<string, unknown> = {
    spaceId: input.spaceId,
    name: input.name.trim(),
  };
  if (input.description !== undefined) {
    body.description = input.description.trim();
  }
  if (input.color !== undefined) body.color = input.color.trim();
  if (input.isCollapsed !== undefined) body.isCollapsed = input.isCollapsed;
  if (input.order !== undefined) body.order = input.order;

  const data = await apiClient.post<{ folder: Folder }>(
    `/workspaces/${input.workspaceId}/folders`,
    body
  );
  return data.folder;
}

export async function updateFolder(
  workspaceId: string,
  folderId: string,
  updates: UpdateFolderInput
): Promise<Folder> {
  const body: Record<string, unknown> = {};
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.description !== undefined) {
    body.description =
      updates.description === null ? null : updates.description.trim();
  }
  if (updates.color !== undefined) body.color = updates.color.trim();
  if (updates.isCollapsed !== undefined) body.isCollapsed = updates.isCollapsed;
  if (updates.order !== undefined) body.order = updates.order;

  let latest: Folder | null = null;
  if (Object.keys(body).length > 0) {
    const data = await apiClient.patch<{ folder: Folder }>(
      `/workspaces/${workspaceId}/folders/${folderId}`,
      body
    );
    latest = data.folder;
  }

  if (updates.isArchived === true) {
    return archiveFolder(workspaceId, folderId);
  }
  if (updates.isArchived === false) {
    return restoreFolder(workspaceId, folderId);
  }

  if (!latest) {
    throw new Error("No valid folder fields provided to update.");
  }
  return latest;
}

export async function archiveFolder(
  workspaceId: string,
  folderId: string
): Promise<Folder> {
  const data = await apiClient.post<{ folder: Folder }>(
    `/workspaces/${workspaceId}/folders/${folderId}/archive`
  );
  return data.folder;
}

export async function restoreFolder(
  workspaceId: string,
  folderId: string
): Promise<Folder> {
  const data = await apiClient.post<{ folder: Folder }>(
    `/workspaces/${workspaceId}/folders/${folderId}/restore`
  );
  return data.folder;
}

export async function deleteFolder(
  workspaceId: string,
  folderId: string,
  options?: { deleteLists?: boolean }
): Promise<void> {
  const qs = buildQueryString({
    deleteLists: options?.deleteLists ? "true" : undefined,
  });
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/folders/${folderId}${qs}`
  );
}

export async function getListsBySpace(
  workspaceId: string,
  spaceId: string
): Promise<List[]> {
  const data = await apiClient.get<{ lists: List[] }>(
    `/workspaces/${workspaceId}/lists${buildQueryString({ spaceId })}`
  );
  return data.lists;
}

export async function createList(input: CreateListInput): Promise<List> {
  const body: Record<string, unknown> = {
    spaceId: input.spaceId,
    name: input.name.trim(),
  };
  if (input.folderId !== undefined) body.folderId = input.folderId;
  if (input.description !== undefined) {
    body.description = input.description.trim();
  }
  if (input.color !== undefined) body.color = input.color.trim();
  if (input.defaultView !== undefined) body.defaultView = input.defaultView;
  if (input.statusIds !== undefined) body.statusIds = input.statusIds;
  if (input.order !== undefined) body.order = input.order;

  const data = await apiClient.post<{ list: List }>(
    `/workspaces/${input.workspaceId}/lists`,
    body
  );
  return data.list;
}

export async function updateList(
  workspaceId: string,
  listId: string,
  updates: UpdateListInput
): Promise<List> {
  const body: Record<string, unknown> = {};
  if (updates.spaceId !== undefined) body.spaceId = updates.spaceId;
  if (updates.folderId !== undefined) body.folderId = updates.folderId;
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.description !== undefined) {
    body.description =
      updates.description === null ? null : updates.description.trim();
  }
  if (updates.color !== undefined) {
    body.color = updates.color === null ? null : updates.color.trim();
  }
  if (updates.defaultView !== undefined) body.defaultView = updates.defaultView;
  if (updates.statusIds !== undefined) body.statusIds = updates.statusIds;
  if (updates.order !== undefined) body.order = updates.order;

  let latest: List | null = null;
  if (Object.keys(body).length > 0) {
    const data = await apiClient.patch<{ list: List }>(
      `/workspaces/${workspaceId}/lists/${listId}`,
      body
    );
    latest = data.list;
  }

  if (updates.isArchived === true) {
    return archiveList(workspaceId, listId);
  }
  if (updates.isArchived === false) {
    return restoreList(workspaceId, listId);
  }

  if (!latest) {
    throw new Error("No valid list fields provided to update.");
  }
  return latest;
}

export async function archiveList(
  workspaceId: string,
  listId: string
): Promise<List> {
  const data = await apiClient.post<{ list: List }>(
    `/workspaces/${workspaceId}/lists/${listId}/archive`
  );
  return data.list;
}

export async function restoreList(
  workspaceId: string,
  listId: string
): Promise<List> {
  const data = await apiClient.post<{ list: List }>(
    `/workspaces/${workspaceId}/lists/${listId}/restore`
  );
  return data.list;
}

export async function deleteList(
  workspaceId: string,
  listId: string
): Promise<void> {
  await apiClient.delete<null>(`/workspaces/${workspaceId}/lists/${listId}`);
}

export async function createCustomStatus(
  input: CreateCustomStatusInput
): Promise<CustomStatus> {
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    color: input.color.trim(),
    category: input.category,
  };
  if (input.spaceId !== undefined) body.spaceId = input.spaceId;
  if (input.order !== undefined) body.order = input.order;
  if (input.isDefault !== undefined) body.isDefault = input.isDefault;

  const data = await apiClient.post<{ status: CustomStatus }>(
    `/workspaces/${input.workspaceId}/statuses`,
    body
  );
  return data.status;
}

export async function updateCustomStatus(
  workspaceId: string,
  statusId: string,
  updates: UpdateCustomStatusInput
): Promise<CustomStatus> {
  const body: Record<string, unknown> = {};
  if (updates.spaceId !== undefined) body.spaceId = updates.spaceId;
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.color !== undefined) body.color = updates.color.trim();
  if (updates.category !== undefined) body.category = updates.category;
  if (updates.order !== undefined) body.order = updates.order;
  if (updates.isDefault !== undefined) body.isDefault = updates.isDefault;

  const data = await apiClient.patch<{ status: CustomStatus }>(
    `/workspaces/${workspaceId}/statuses/${statusId}`,
    body
  );
  return data.status;
}

export async function deleteCustomStatus(
  workspaceId: string,
  statusId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/statuses/${statusId}`
  );
}

export async function createCustomField(
  input: CreateCustomFieldInput
): Promise<CustomField> {
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    type: input.type,
  };
  if (input.spaceId !== undefined) body.spaceId = input.spaceId;
  if (input.description !== undefined) {
    body.description = input.description.trim();
  }
  if (input.required !== undefined) body.required = Boolean(input.required);
  if (input.options !== undefined) body.options = input.options;

  const data = await apiClient.post<{ customField: CustomField }>(
    `/workspaces/${input.workspaceId}/custom-fields`,
    body
  );
  return data.customField;
}

export async function updateCustomField(
  workspaceId: string,
  fieldId: string,
  updates: UpdateCustomFieldInput
): Promise<CustomField> {
  const body: Record<string, unknown> = {};
  if (updates.spaceId !== undefined) body.spaceId = updates.spaceId;
  if (updates.name !== undefined) body.name = updates.name.trim();
  if (updates.type !== undefined) body.type = updates.type;
  if (updates.description !== undefined) {
    body.description =
      updates.description === null ? null : updates.description.trim();
  }
  if (updates.required !== undefined) body.required = updates.required;
  if (updates.options !== undefined) body.options = updates.options;

  const data = await apiClient.patch<{ customField: CustomField }>(
    `/workspaces/${workspaceId}/custom-fields/${fieldId}`,
    body
  );
  return data.customField;
}

export async function deleteCustomField(
  workspaceId: string,
  fieldId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/custom-fields/${fieldId}`
  );
}

export async function getTasksByList(
  workspaceId: string,
  listId: string
): Promise<Task[]> {
  return apiClient.get<Task[]>(
    `/workspaces/${workspaceId}/tasks${buildQueryString({
      listId,
      isArchived: "false",
      limit: 100,
    })}`
  );
}

export async function getAssignedTasks(
  workspaceId: string,
  assigneeId: string
): Promise<Task[]> {
  return apiClient.get<Task[]>(
    `/workspaces/${workspaceId}/tasks${buildQueryString({
      assigneeId,
      isArchived: "false",
      limit: 100,
    })}`
  );
}

export async function getReportedTasks(
  workspaceId: string,
  reporterId: string
): Promise<Task[]> {
  return apiClient.get<Task[]>(
    `/workspaces/${workspaceId}/tasks${buildQueryString({
      reporterId,
      isArchived: "false",
      limit: 100,
    })}`
  );
}

export async function getTaskComments(
  workspaceId: string,
  taskId: string
): Promise<CommentWithAuthor[]> {
  const data = await apiClient.get<{ comments: CommentWithAuthor[] }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments`
  );
  return data.comments;
}

export async function createTaskComment(
  workspaceId: string,
  taskId: string,
  body: string
): Promise<CommentWithAuthor> {
  const data = await apiClient.post<{ comment: CommentWithAuthor }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments`,
    { body: body.trim() }
  );
  return data.comment;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const body: Record<string, unknown> = {
    listId: input.listId,
    title: input.title.trim(),
  };
  if (input.spaceId !== undefined) body.spaceId = input.spaceId;
  if (input.folderId !== undefined) body.folderId = input.folderId;
  if (input.description !== undefined) body.description = input.description;
  if (input.statusId !== undefined) body.statusId = input.statusId;
  if (input.priority !== undefined) body.priority = input.priority;
  if (input.assigneeIds !== undefined) body.assigneeIds = input.assigneeIds;
  if (input.tags !== undefined) body.tags = input.tags;
  if (input.dueDate !== undefined) body.dueDate = input.dueDate;
  if (input.startDate !== undefined) body.startDate = input.startDate;
  if (input.estimatedMinutes !== undefined) {
    body.estimatedMinutes = input.estimatedMinutes;
  }
  if (input.storyPoints !== undefined) body.storyPoints = input.storyPoints;
  if (input.checklists !== undefined) body.checklists = input.checklists;
  if (input.order !== undefined) body.order = input.order;

  const data = await apiClient.post<{ task: Task }>(
    `/workspaces/${input.workspaceId}/tasks`,
    body
  );
  return data.task;
}

export async function updateTask(
  workspaceId: string,
  taskId: string,
  updates: UpdateTaskInput
): Promise<Task> {
  const body: Record<string, unknown> = {};
  if (updates.listId !== undefined) body.listId = updates.listId;
  if (updates.spaceId !== undefined) body.spaceId = updates.spaceId;
  if (updates.folderId !== undefined) body.folderId = updates.folderId;
  if (updates.title !== undefined) body.title = updates.title.trim();
  if (updates.description !== undefined) body.description = updates.description;
  if (updates.statusId !== undefined) body.statusId = updates.statusId;
  if (updates.priority !== undefined) body.priority = updates.priority;
  if (updates.assigneeIds !== undefined) body.assigneeIds = updates.assigneeIds;
  if (updates.tags !== undefined) body.tags = updates.tags;
  if (updates.dueDate !== undefined) body.dueDate = updates.dueDate;
  if (updates.startDate !== undefined) body.startDate = updates.startDate;
  if (updates.estimatedMinutes !== undefined) {
    body.estimatedMinutes = updates.estimatedMinutes;
  }
  if (updates.storyPoints !== undefined) body.storyPoints = updates.storyPoints;
  if (updates.customFieldValues !== undefined) {
    body.customFieldValues = updates.customFieldValues;
  }
  if (updates.checklists !== undefined) body.checklists = updates.checklists;
  if (updates.order !== undefined) body.order = updates.order;
  if (updates.isArchived !== undefined) body.isArchived = updates.isArchived;
  if (updates.recurrenceEditScope !== undefined) {
    body.recurrenceEditScope = updates.recurrenceEditScope;
  }

  const data = await apiClient.patch<{ task: Task }>(
    `/workspaces/${workspaceId}/tasks/${taskId}`,
    body
  );
  return data.task;
}

export async function reorderTasks(
  workspaceId: string,
  payload: {
    taskId: string;
    targetStatusId?: string;
    targetListId?: string;
    orderedTaskIds: string[];
  }
): Promise<{ task: Task; orderedTaskIds: string[] }> {
  const data = await apiClient.patch<{ task: Task; orderedTaskIds: string[] }>(
    `/workspaces/${workspaceId}/tasks/reorder`,
    payload
  );
  return data;
}

export async function addTaskDependency(
  workspaceId: string,
  taskId: string,
  dependsOnTaskId: string
): Promise<void> {
  await apiClient.post<{ dependency: unknown }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/dependencies`,
    { dependsOnTaskId }
  );
}

export async function removeTaskDependency(
  workspaceId: string,
  taskId: string,
  dependsOnTaskId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/tasks/${taskId}/dependencies/${dependsOnTaskId}`
  );
}

export async function deleteTask(
  workspaceId: string,
  taskId: string
): Promise<void> {
  await apiClient.delete<null>(`/workspaces/${workspaceId}/tasks/${taskId}`);
}

export async function addSubtask(
  workspaceId: string,
  taskId: string,
  title: string,
  assigneeId?: string,
  parentSubtaskId?: string
): Promise<Subtask> {
  const body: Record<string, unknown> = {
    title: title.trim(),
  };
  if (assigneeId !== undefined) {
    body.assigneeId = assigneeId;
  }
  if (parentSubtaskId !== undefined) {
    body.parentSubtaskId = parentSubtaskId;
  }
  const data = await apiClient.post<{ subtask: Subtask }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/subtasks`,
    body
  );
  return data.subtask;
}

export async function listTaskAttachments(
  workspaceId: string,
  taskId: string
): Promise<import("@/types").Attachment[]> {
  const data = await apiClient.get<{
    attachments: import("@/types").Attachment[];
  }>(`/workspaces/${workspaceId}/tasks/${taskId}/attachments`);
  return data.attachments;
}

export async function uploadTaskAttachment(
  workspaceId: string,
  taskId: string,
  file: File
): Promise<import("@/types").Attachment> {
  const formData = new FormData();
  formData.append("file", file);
  const data = await apiClient.post<{
    attachment: import("@/types").Attachment;
  }>(`/workspaces/${workspaceId}/tasks/${taskId}/attachments`, formData);
  return data.attachment;
}

export async function deleteTaskAttachment(
  workspaceId: string,
  attachmentId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/attachments/${attachmentId}`
  );
}

export async function toggleSubtask(
  workspaceId: string,
  taskId: string,
  subtaskId: string,
  completed: boolean
): Promise<Subtask> {
  const data = await apiClient.patch<{ subtask: Subtask }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/subtasks/${subtaskId}`,
    { completed }
  );
  return data.subtask;
}

export async function deleteSubtask(
  workspaceId: string,
  taskId: string,
  subtaskId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/tasks/${taskId}/subtasks/${subtaskId}`
  );
}

export async function markNotificationRead(
  workspaceId: string,
  notificationId: string
): Promise<Notification> {
  const data = await apiClient.patch<{ notification: Notification }>(
    `/workspaces/${workspaceId}/notifications/${notificationId}/read`
  );
  return data.notification;
}

export async function markAllNotificationsRead(
  workspaceId: string
): Promise<void> {
  await apiClient.post<{ modifiedCount?: number }>(
    `/workspaces/${workspaceId}/notifications/mark-all-read`
  );
}

export async function getCommentsByTask(
  workspaceId: string,
  taskId: string
): Promise<CommentWithAuthor[]> {
  const data = await apiClient.get<{ comments: CommentWithAuthor[] }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments`
  );
  return data.comments;
}

export async function getRecentComments(
  workspaceId: string,
  limit = 20
): Promise<CommentWithAuthor[]> {
  const data = await apiClient.get<{ comments: CommentWithAuthor[] }>(
    `/workspaces/${workspaceId}/comments${buildQueryString({ limit })}`
  );
  return data.comments;
}

export async function createComment(
  workspaceId: string,
  taskId: string,
  bodyText: string,
  mentions?: string[]
): Promise<CommentWithAuthor> {
  const body: Record<string, unknown> = {
    body: bodyText.trim(),
  };
  if (mentions !== undefined) {
    body.mentions = mentions;
  }
  const data = await apiClient.post<{ comment: CommentWithAuthor }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/comments`,
    body
  );
  return data.comment;
}

export async function getAttachmentsByTask(
  workspaceId: string,
  taskId: string
): Promise<Attachment[]> {
  const data = await apiClient.get<{ attachments: Attachment[] }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/attachments`
  );
  return data.attachments;
}

export async function uploadAttachment(
  workspaceId: string,
  taskId: string,
  file: File
): Promise<Attachment> {
  const data = await apiClient.uploadFile<{ attachment: Attachment }>(
    `/workspaces/${workspaceId}/tasks/${taskId}/attachments`,
    file
  );
  return data.attachment;
}

export async function deleteAttachment(
  workspaceId: string,
  attachmentId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/attachments/${attachmentId}`
  );
}

export async function listMembers(
  workspaceId: string,
  query?: {
    page?: number;
    limit?: number;
    role?: Role;
    inviteStatus?: "ACTIVE" | "PENDING" | "DEACTIVATED";
    search?: string;
  }
): Promise<{ members: WorkspaceMember[]; meta?: PaginationMeta }> {
  const qs = buildQueryString(
    query as Record<string, string | number | boolean | undefined | null>
  );
  const { data, meta } = await apiClient.getWithMeta<WorkspaceMember[]>(
    `/workspaces/${workspaceId}/members${qs}`
  );
  return { members: data, meta };
}

export async function updateMember(
  workspaceId: string,
  memberId: string,
  updates: {
    role?: Role;
    inviteStatus?: "ACTIVE" | "DEACTIVATED";
    customTagId?: string | null;
    customPermissions?: CustomPermissionOverrides;
  }
): Promise<WorkspaceMember> {
  const body: Record<string, unknown> = {};
  if (updates.role !== undefined) body.role = updates.role;
  if (updates.inviteStatus !== undefined) {
    body.inviteStatus = updates.inviteStatus;
  }
  if (updates.customTagId !== undefined) {
    body.customTagId = updates.customTagId;
  }
  if (updates.customPermissions !== undefined) {
    body.customPermissions = updates.customPermissions;
  }

  const data = await apiClient.patch<{ member: WorkspaceMember }>(
    `/workspaces/${workspaceId}/members/${memberId}`,
    body
  );
  return data.member;
}

export async function removeMember(
  workspaceId: string,
  memberId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/members/${memberId}`
  );
}
