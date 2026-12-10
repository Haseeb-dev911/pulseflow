import {
  MOCK_ATTACHMENTS,
  MOCK_COMMENTS,
  MOCK_CUSTOM_FIELDS,
  MOCK_CUSTOM_STATUSES,
  MOCK_DASHBOARDS,
  MOCK_DOCUMENTS,
  MOCK_FOLDERS,
  MOCK_FORMS,
  MOCK_GOALS,
  MOCK_LISTS,
  MOCK_NOTIFICATIONS,
  MOCK_SPACES,
  MOCK_TASKS,
  MOCK_TEAMS,
  MOCK_TIME_ENTRIES,
  MOCK_WORKSPACES,
  MOCK_WORKSPACE_MEMBERS,
} from "@/mock-data";
import type {
  Attachment,
  Comment,
  CustomField,
  CustomStatus,
  Dashboard,
  Document,
  Folder,
  Form,
  Goal,
  List,
  Notification,
  Role,
  Space,
  Subtask,
  Task,
  Team,
  TimeEntry,
  Workspace,
  WorkspaceMember,
} from "@/types";
import type {
  CreateCustomFieldInput,
  CreateCustomStatusInput,
  CreateFolderInput,
  CreateListInput,
  CreateSpaceInput,
  CreateTaskInput,
  CreateWorkspaceInput,
  InviteMemberInput,
  UpdateCustomFieldInput,
  UpdateCustomStatusInput,
  UpdateFolderInput,
  UpdateListInput,
  UpdateSpaceInput,
  UpdateTaskInput,
  UpdateWorkspaceInput,
  WorkspaceSnapshot,
} from "../types";

/**
 * Workspace Service Abstraction (Mock-backed).
 *
 * Isolates all workspace, hierarchy, task, and notification data operations
 * behind async functions so API routes or MongoDB endpoints can swap in later
 * without changing UI components or Zustand store callers.
 */

interface MockRepository {
  workspaces: Workspace[];
  spaces: Space[];
  folders: Folder[];
  lists: List[];
  tasks: Task[];
  statuses: CustomStatus[];
  customFields: CustomField[];
  members: WorkspaceMember[];
  teams: Team[];
  notifications: Notification[];
  docs: Document[];
  goals: Goal[];
  forms: Form[];
  dashboards: Dashboard[];
  comments: Comment[];
  attachments: Attachment[];
  timeEntries: TimeEntry[];
}

function createSeedRepository(): MockRepository {
  return {
    workspaces: MOCK_WORKSPACES.map((w) => ({
      ...w,
      defaultStatusIds: [...w.defaultStatusIds],
    })),
    spaces: MOCK_SPACES.map((s) => ({
      ...s,
      memberIds: [...s.memberIds],
      statusIds: [...s.statusIds],
    })),
    folders: MOCK_FOLDERS.map((f) => ({ ...f })),
    lists: MOCK_LISTS.map((l) => ({ ...l, statusIds: [...l.statusIds] })),
    tasks: MOCK_TASKS.map((t) => ({
      ...t,
      assigneeIds: [...t.assigneeIds],
      tags: [...t.tags],
      subtasks: t.subtasks.map((st) => ({ ...st })),
      customFieldValues: t.customFieldValues.map((cfv) => ({ ...cfv })),
      dependencyTaskIds: [...t.dependencyTaskIds],
    })),
    statuses: MOCK_CUSTOM_STATUSES.map((s) => ({ ...s })),
    customFields: MOCK_CUSTOM_FIELDS.map((cf) => ({
      ...cf,
      options: cf.options?.map((o) => ({ ...o })),
    })),
    members: MOCK_WORKSPACE_MEMBERS.map((m) => ({
      ...m,
      teamIds: [...m.teamIds],
    })),
    teams: MOCK_TEAMS.map((t) => ({ ...t, memberIds: [...t.memberIds] })),
    notifications: MOCK_NOTIFICATIONS.map((n) => ({ ...n })),
    docs: MOCK_DOCUMENTS.map((d) => ({
      ...d,
      tags: [...d.tags],
      collaboratorIds: [...d.collaboratorIds],
    })),
    goals: MOCK_GOALS.map((g) => ({
      ...g,
      keyResults: g.keyResults.map((kr) => ({ ...kr })),
      linkedTaskIds: [...g.linkedTaskIds],
    })),
    forms: MOCK_FORMS.map((f) => ({
      ...f,
      fields: f.fields.map((ff) => ({
        ...ff,
        options: ff.options ? [...ff.options] : undefined,
      })),
    })),
    dashboards: MOCK_DASHBOARDS.map((d) => ({
      ...d,
      widgets: d.widgets.map((w) => ({
        ...w,
        layout: { ...w.layout },
        config: { ...w.config },
      })),
    })),
    comments: MOCK_COMMENTS.map((c) => ({ ...c, mentions: [...c.mentions] })),
    attachments: MOCK_ATTACHMENTS.map((a) => ({ ...a })),
    timeEntries: MOCK_TIME_ENTRIES.map((te) => ({ ...te })),
  };
}

const repo: MockRepository = createSeedRepository();

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export async function getWorkspaces(): Promise<Workspace[]> {
  return repo.workspaces.map((w) => ({ ...w }));
}

export async function getWorkspaceById(
  workspaceId: string
): Promise<Workspace | null> {
  const found = repo.workspaces.find((w) => w.id === workspaceId);
  return found ? { ...found } : null;
}

export async function createWorkspace(
  input: CreateWorkspaceInput,
  ownerId: string
): Promise<Workspace> {
  const now = new Date().toISOString();
  const id = `ws-${Date.now()}`;
  const defaultStatuses: CustomStatus[] = [
    {
      id: `st-${id}-todo`,
      workspaceId: id,
      name: "To Do",
      color: "#3B82F6",
      category: "NOT_STARTED",
      order: 0,
      isDefault: true,
    },
    {
      id: `st-${id}-progress`,
      workspaceId: id,
      name: "In Progress",
      color: "#8B5CF6",
      category: "ACTIVE",
      order: 1,
    },
    {
      id: `st-${id}-review`,
      workspaceId: id,
      name: "In Review",
      color: "#F59E0B",
      category: "REVIEW",
      order: 2,
    },
    {
      id: `st-${id}-done`,
      workspaceId: id,
      name: "Done",
      color: "#10B981",
      category: "DONE",
      order: 3,
    },
  ];
  repo.statuses.push(...defaultStatuses);

  const workspace: Workspace = {
    id,
    name: input.name.trim(),
    slug: slugify(input.name) || id,
    description:
      input.description?.trim() || "Workspace created in PulseFlow.",
    logoColor: input.logoColor || "#6366F1",
    logoInitials: initialsFromName(input.name),
    plan: input.plan ?? "FREE",
    ownerId,
    defaultStatusIds: defaultStatuses.map((s) => s.id),
    memberCount: 1,
    createdAt: now,
    updatedAt: now,
  };

  repo.workspaces.push(workspace);
  repo.members.push({
    id: `mem-${Date.now()}`,
    workspaceId: id,
    userId: ownerId,
    role: "OWNER",
    inviteStatus: "ACTIVE",
    teamIds: [],
    joinedAt: now,
  });

  // Seed one default space and direct list so new workspaces are immediately usable
  const defaultSpace = await createSpace(
    {
      workspaceId: id,
      name: "General",
      description: "Default workspace space for initial tasks and planning.",
      color: "#6366F1",
      icon: "Layers",
      defaultView: "LIST",
    },
    ownerId
  );

  await createList(
    {
      workspaceId: id,
      spaceId: defaultSpace.id,
      name: "Getting Started",
      description: "Initial tasks for your new workspace.",
      defaultView: "LIST",
    },
    ownerId
  );

  return { ...workspace };
}

export async function updateWorkspace(
  workspaceId: string,
  updates: UpdateWorkspaceInput
): Promise<Workspace> {
  const idx = repo.workspaces.findIndex((w) => w.id === workspaceId);
  if (idx === -1) {
    throw new Error(`Workspace "${workspaceId}" not found.`);
  }
  const current = repo.workspaces[idx];
  const nextName = updates.name?.trim() ?? current.name;
  const updated: Workspace = {
    ...current,
    ...updates,
    name: nextName,
    slug: updates.name ? slugify(nextName) || current.slug : current.slug,
    logoInitials: updates.name
      ? initialsFromName(nextName)
      : current.logoInitials,
    updatedAt: new Date().toISOString(),
  };
  repo.workspaces[idx] = updated;
  return { ...updated };
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  repo.workspaces = repo.workspaces.filter((w) => w.id !== workspaceId);
  repo.spaces = repo.spaces.filter((s) => s.workspaceId !== workspaceId);
  repo.folders = repo.folders.filter((f) => f.workspaceId !== workspaceId);
  repo.lists = repo.lists.filter((l) => l.workspaceId !== workspaceId);
  repo.tasks = repo.tasks.filter((t) => t.workspaceId !== workspaceId);
  repo.statuses = repo.statuses.filter((st) => st.workspaceId !== workspaceId);
  repo.customFields = repo.customFields.filter(
    (cf) => cf.workspaceId !== workspaceId
  );
  repo.members = repo.members.filter((m) => m.workspaceId !== workspaceId);
  repo.teams = repo.teams.filter((t) => t.workspaceId !== workspaceId);
  repo.notifications = repo.notifications.filter(
    (n) => n.workspaceId !== workspaceId
  );
}

export async function switchWorkspace(
  workspaceId: string
): Promise<WorkspaceSnapshot> {
  return getWorkspaceSnapshot(workspaceId);
}

export async function getWorkspaceSnapshot(
  workspaceId: string
): Promise<WorkspaceSnapshot> {
  const workspace = repo.workspaces.find((w) => w.id === workspaceId);
  if (!workspace) {
    throw new Error(`Workspace "${workspaceId}" not found.`);
  }

  return {
    workspace: { ...workspace },
    spaces: repo.spaces
      .filter((s) => s.workspaceId === workspaceId)
      .sort((a, b) => a.order - b.order)
      .map((s) => ({ ...s })),
    folders: repo.folders
      .filter((f) => f.workspaceId === workspaceId)
      .sort((a, b) => a.order - b.order)
      .map((f) => ({ ...f })),
    lists: repo.lists
      .filter((l) => l.workspaceId === workspaceId)
      .sort((a, b) => a.order - b.order)
      .map((l) => ({ ...l })),
    tasks: repo.tasks
      .filter((t) => t.workspaceId === workspaceId)
      .sort((a, b) => a.order - b.order)
      .map((t) => ({ ...t, subtasks: t.subtasks.map((st) => ({ ...st })) })),
    statuses: repo.statuses
      .filter((st) => st.workspaceId === workspaceId)
      .sort((a, b) => a.order - b.order)
      .map((st) => ({ ...st })),
    customFields: repo.customFields
      .filter((cf) => cf.workspaceId === workspaceId)
      .map((cf) => ({ ...cf })),
    members: repo.members
      .filter((m) => m.workspaceId === workspaceId)
      .map((m) => ({ ...m })),
    teams: repo.teams
      .filter((t) => t.workspaceId === workspaceId)
      .map((t) => ({ ...t })),
    notifications: repo.notifications
      .filter((n) => n.workspaceId === workspaceId)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .map((n) => ({ ...n })),
    docs: repo.docs
      .filter((d) => d.workspaceId === workspaceId)
      .map((d) => ({ ...d })),
    goals: repo.goals
      .filter((g) => g.workspaceId === workspaceId)
      .map((g) => ({ ...g })),
    forms: repo.forms
      .filter((f) => f.workspaceId === workspaceId)
      .map((f) => ({ ...f })),
    dashboards: repo.dashboards
      .filter((d) => d.workspaceId === workspaceId)
      .map((d) => ({ ...d })),
  };
}

export async function getSpacesByWorkspace(
  workspaceId: string
): Promise<Space[]> {
  return repo.spaces
    .filter((s) => s.workspaceId === workspaceId)
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ ...s }));
}

export async function createSpace(
  input: CreateSpaceInput,
  createdById: string
): Promise<Space> {
  const workspace = repo.workspaces.find((w) => w.id === input.workspaceId);
  const existingCount = repo.spaces.filter(
    (s) => s.workspaceId === input.workspaceId
  ).length;

  const newSpace: Space = {
    id: `sp-${Date.now()}`,
    workspaceId: input.workspaceId,
    name: input.name.trim(),
    description: input.description?.trim() || "",
    color: input.color || "#6366F1",
    icon: input.icon || "FolderKanban",
    isPrivate: Boolean(input.isPrivate),
    memberIds: [createdById],
    defaultView: input.defaultView ?? "LIST",
    statusIds: workspace ? [...workspace.defaultStatusIds] : [],
    order: existingCount,
    createdById,
    createdAt: new Date().toISOString(),
  };

  repo.spaces.push(newSpace);
  return { ...newSpace };
}

export async function updateSpace(
  spaceId: string,
  updates: UpdateSpaceInput
): Promise<Space> {
  const idx = repo.spaces.findIndex((s) => s.id === spaceId);
  if (idx === -1) {
    throw new Error(`Space "${spaceId}" not found.`);
  }
  const current = repo.spaces[idx];
  const updated: Space = {
    ...current,
    ...updates,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    description:
      updates.description !== undefined
        ? updates.description.trim()
        : current.description,
    memberIds: updates.memberIds ? [...updates.memberIds] : [...current.memberIds],
    statusIds: updates.statusIds ? [...updates.statusIds] : [...current.statusIds],
  };
  repo.spaces[idx] = updated;
  return { ...updated };
}

export async function archiveSpace(spaceId: string): Promise<Space> {
  return updateSpace(spaceId, {
    isArchived: true,
    archivedAt: new Date().toISOString(),
  });
}

export async function restoreSpace(spaceId: string): Promise<Space> {
  return updateSpace(spaceId, {
    isArchived: false,
    archivedAt: undefined,
  });
}

export async function deleteSpace(spaceId: string): Promise<void> {
  repo.spaces = repo.spaces.filter((s) => s.id !== spaceId);
  repo.folders = repo.folders.filter((f) => f.spaceId !== spaceId);
  repo.lists = repo.lists.filter((l) => l.spaceId !== spaceId);
  repo.tasks = repo.tasks.filter((t) => t.spaceId !== spaceId);
  repo.statuses = repo.statuses.filter((st) => st.spaceId !== spaceId);
  repo.customFields = repo.customFields.filter((cf) => cf.spaceId !== spaceId);
}

export async function addSpaceMember(
  spaceId: string,
  userId: string
): Promise<Space> {
  const space = repo.spaces.find((s) => s.id === spaceId);
  if (!space) throw new Error(`Space "${spaceId}" not found.`);
  if (space.memberIds.includes(userId)) return { ...space };
  return updateSpace(spaceId, { memberIds: [...space.memberIds, userId] });
}

export async function removeSpaceMember(
  spaceId: string,
  userId: string
): Promise<Space> {
  const space = repo.spaces.find((s) => s.id === spaceId);
  if (!space) throw new Error(`Space "${spaceId}" not found.`);
  return updateSpace(spaceId, {
    memberIds: space.memberIds.filter((id) => id !== userId),
  });
}

export async function getFoldersBySpace(spaceId: string): Promise<Folder[]> {
  return repo.folders
    .filter((f) => f.spaceId === spaceId)
    .sort((a, b) => a.order - b.order)
    .map((f) => ({ ...f }));
}

export async function createFolder(
  input: CreateFolderInput,
  createdById: string
): Promise<Folder> {
  const existingCount = repo.folders.filter(
    (f) => f.spaceId === input.spaceId
  ).length;

  const folder: Folder = {
    id: `fld-${Date.now()}`,
    workspaceId: input.workspaceId,
    spaceId: input.spaceId,
    name: input.name.trim(),
    description: input.description?.trim(),
    color: input.color || "#6366F1",
    isCollapsed: false,
    order: existingCount,
    createdById,
    createdAt: new Date().toISOString(),
  };

  repo.folders.push(folder);
  return { ...folder };
}

export async function updateFolder(
  folderId: string,
  updates: UpdateFolderInput
): Promise<Folder> {
  const idx = repo.folders.findIndex((f) => f.id === folderId);
  if (idx === -1) {
    throw new Error(`Folder "${folderId}" not found.`);
  }
  const current = repo.folders[idx];
  const updated: Folder = {
    ...current,
    ...updates,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    description:
      updates.description !== undefined
        ? updates.description.trim()
        : current.description,
  };
  repo.folders[idx] = updated;
  return { ...updated };
}

export async function archiveFolder(folderId: string): Promise<Folder> {
  return updateFolder(folderId, {
    isArchived: true,
    archivedAt: new Date().toISOString(),
  });
}

export async function restoreFolder(folderId: string): Promise<Folder> {
  return updateFolder(folderId, {
    isArchived: false,
    archivedAt: undefined,
  });
}

export async function deleteFolder(
  folderId: string,
  options?: { deleteLists?: boolean }
): Promise<void> {
  const deleteLists = Boolean(options?.deleteLists);
  repo.folders = repo.folders.filter((f) => f.id !== folderId);
  if (deleteLists) {
    const removedListIds = new Set(
      repo.lists.filter((l) => l.folderId === folderId).map((l) => l.id)
    );
    repo.lists = repo.lists.filter((l) => l.folderId !== folderId);
    repo.tasks = repo.tasks.filter((t) => !removedListIds.has(t.listId));
  } else {
    // Move child lists directly to Space root so tasks are preserved safely
    repo.lists = repo.lists.map((l) =>
      l.folderId === folderId ? { ...l, folderId: undefined } : l
    );
    repo.tasks = repo.tasks.map((t) =>
      t.folderId === folderId ? { ...t, folderId: undefined } : t
    );
  }
}

export async function getListsBySpace(spaceId: string): Promise<List[]> {
  return repo.lists
    .filter((l) => l.spaceId === spaceId)
    .sort((a, b) => a.order - b.order)
    .map((l) => ({ ...l }));
}

export async function createList(
  input: CreateListInput,
  createdById: string
): Promise<List> {
  const space = repo.spaces.find((s) => s.id === input.spaceId);
  const siblingCount = repo.lists.filter(
    (l) => l.spaceId === input.spaceId && l.folderId === input.folderId
  ).length;

  const list: List = {
    id: `lst-${Date.now()}`,
    workspaceId: input.workspaceId,
    spaceId: input.spaceId,
    folderId: input.folderId,
    name: input.name.trim(),
    description: input.description?.trim(),
    color: input.color || space?.color || "#6366F1",
    defaultView: input.defaultView ?? space?.defaultView ?? "LIST",
    statusIds: space ? [...space.statusIds] : [],
    taskCount: 0,
    order: siblingCount,
    createdById,
    createdAt: new Date().toISOString(),
  };

  repo.lists.push(list);
  return { ...list };
}

export async function updateList(
  listId: string,
  updates: UpdateListInput
): Promise<List> {
  const idx = repo.lists.findIndex((l) => l.id === listId);
  if (idx === -1) {
    throw new Error(`List "${listId}" not found.`);
  }
  const current = repo.lists[idx];
  const nextSpaceId = updates.spaceId ?? current.spaceId;
  const nextFolderId =
    updates.folderId === null
      ? undefined
      : updates.folderId !== undefined
        ? updates.folderId
        : current.folderId;

  const updated: List = {
    ...current,
    ...updates,
    spaceId: nextSpaceId,
    folderId: nextFolderId,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    description:
      updates.description !== undefined
        ? updates.description.trim()
        : current.description,
    statusIds: updates.statusIds ? [...updates.statusIds] : [...current.statusIds],
  };
  repo.lists[idx] = updated;

  // Keep tasks synchronized if List moved across Space/Folder
  if (updates.spaceId !== undefined || updates.folderId !== undefined) {
    repo.tasks = repo.tasks.map((t) =>
      t.listId === listId
        ? { ...t, spaceId: nextSpaceId, folderId: nextFolderId }
        : t
    );
  }

  return { ...updated };
}

export async function archiveList(listId: string): Promise<List> {
  return updateList(listId, {
    isArchived: true,
    archivedAt: new Date().toISOString(),
  });
}

export async function restoreList(listId: string): Promise<List> {
  return updateList(listId, {
    isArchived: false,
    archivedAt: undefined,
  });
}

export async function deleteList(listId: string): Promise<void> {
  repo.lists = repo.lists.filter((l) => l.id !== listId);
  repo.tasks = repo.tasks.filter((t) => t.listId !== listId);
}

export async function createCustomStatus(
  input: CreateCustomStatusInput
): Promise<CustomStatus> {
  const siblings = repo.statuses.filter(
    (s) => s.workspaceId === input.workspaceId && s.spaceId === input.spaceId
  );
  const status: CustomStatus = {
    id: `st-${Date.now()}`,
    workspaceId: input.workspaceId,
    spaceId: input.spaceId,
    name: input.name.trim(),
    color: input.color,
    category: input.category,
    order: siblings.length,
  };
  repo.statuses.push(status);

  if (input.spaceId) {
    const sp = repo.spaces.find((s) => s.id === input.spaceId);
    if (sp && !sp.statusIds.includes(status.id)) {
      sp.statusIds.push(status.id);
    }
  } else {
    const ws = repo.workspaces.find((w) => w.id === input.workspaceId);
    if (ws && !ws.defaultStatusIds.includes(status.id)) {
      ws.defaultStatusIds.push(status.id);
    }
  }

  return { ...status };
}

export async function updateCustomStatus(
  statusId: string,
  updates: UpdateCustomStatusInput
): Promise<CustomStatus> {
  const idx = repo.statuses.findIndex((s) => s.id === statusId);
  if (idx === -1) {
    throw new Error(`Status "${statusId}" not found.`);
  }
  const current = repo.statuses[idx];
  const updated: CustomStatus = {
    ...current,
    ...updates,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
  };
  repo.statuses[idx] = updated;
  return { ...updated };
}

export async function deleteCustomStatus(statusId: string): Promise<void> {
  const target = repo.statuses.find((s) => s.id === statusId);
  if (!target) return;
  const workspaceRemaining = repo.statuses.filter(
    (s) => s.workspaceId === target.workspaceId && s.id !== statusId
  );
  if (workspaceRemaining.length === 0) {
    throw new Error("A workspace must keep at least one status.");
  }
  const fallbackStatus =
    workspaceRemaining.find((s) => s.isDefault) ?? workspaceRemaining[0];

  repo.statuses = repo.statuses.filter((s) => s.id !== statusId);
  repo.tasks = repo.tasks.map((t) =>
    t.statusId === statusId ? { ...t, statusId: fallbackStatus.id } : t
  );
  repo.spaces = repo.spaces.map((sp) => ({
    ...sp,
    statusIds: sp.statusIds.filter((id) => id !== statusId),
  }));
}

export async function createCustomField(
  input: CreateCustomFieldInput
): Promise<CustomField> {
  const field: CustomField = {
    id: `cf-${Date.now()}`,
    workspaceId: input.workspaceId,
    spaceId: input.spaceId,
    name: input.name.trim(),
    type: input.type,
    description: input.description?.trim(),
    required: Boolean(input.required),
    options: input.options?.map((o) => ({ ...o })),
    createdAt: new Date().toISOString(),
  };
  repo.customFields.push(field);
  return { ...field };
}

export async function updateCustomField(
  fieldId: string,
  updates: UpdateCustomFieldInput
): Promise<CustomField> {
  const idx = repo.customFields.findIndex((cf) => cf.id === fieldId);
  if (idx === -1) {
    throw new Error(`Custom field "${fieldId}" not found.`);
  }
  const current = repo.customFields[idx];
  const updated: CustomField = {
    ...current,
    ...updates,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    description:
      updates.description !== undefined
        ? updates.description.trim()
        : current.description,
    options: updates.options
      ? updates.options.map((o) => ({ ...o }))
      : current.options,
  };
  repo.customFields[idx] = updated;
  return { ...updated };
}

export async function deleteCustomField(fieldId: string): Promise<void> {
  repo.customFields = repo.customFields.filter((cf) => cf.id !== fieldId);
  repo.tasks = repo.tasks.map((t) => ({
    ...t,
    customFieldValues: t.customFieldValues.filter((v) => v.fieldId !== fieldId),
  }));
}

export async function getTasksByList(listId: string): Promise<Task[]> {
  return repo.tasks
    .filter((t) => t.listId === listId && !t.isArchived)
    .sort((a, b) => a.order - b.order)
    .map((t) => ({ ...t, subtasks: t.subtasks.map((st) => ({ ...st })) }));
}

export async function createTask(
  input: CreateTaskInput,
  reporterId: string
): Promise<Task> {
  const now = new Date().toISOString();
  const list = repo.lists.find((l) => l.id === input.listId);
  const workspaceStatuses = repo.statuses.filter(
    (s) => s.workspaceId === input.workspaceId
  );
  const defaultStatusId =
    input.statusId ||
    list?.statusIds[0] ||
    workspaceStatuses.find((s) => s.isDefault)?.id ||
    workspaceStatuses[0]?.id ||
    "st-todo";

  const existingCount = repo.tasks.filter(
    (t) => t.listId === input.listId
  ).length;
  const workspace = repo.workspaces.find((w) => w.id === input.workspaceId);
  const keyPrefix = workspace?.logoInitials || "PF";
  const nextNumber = repo.tasks.length + 101;

  const newTask: Task = {
    id: `tsk-${Date.now()}`,
    key: `${keyPrefix}-${nextNumber}`,
    workspaceId: input.workspaceId,
    spaceId: input.spaceId,
    folderId: input.folderId ?? list?.folderId,
    listId: input.listId,
    title: input.title.trim(),
    description: input.description?.trim() || "",
    statusId: defaultStatusId,
    priority: input.priority ?? "NORMAL",
    assigneeIds: input.assigneeIds ? [...input.assigneeIds] : [],
    reporterId,
    tags: input.tags ? [...input.tags] : [],
    dueDate: input.dueDate,
    estimatedMinutes: input.estimatedMinutes,
    loggedMinutes: 0,
    storyPoints: input.storyPoints,
    subtasks: [],
    commentCount: 0,
    attachmentCount: 0,
    customFieldValues: [],
    dependencyTaskIds: [],
    order: existingCount,
    createdAt: now,
    updatedAt: now,
  };

  repo.tasks.push(newTask);
  if (list) {
    list.taskCount += 1;
  }

  return { ...newTask };
}

export async function updateTask(
  taskId: string,
  updates: UpdateTaskInput
): Promise<Task> {
  const idx = repo.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) {
    throw new Error(`Task "${taskId}" not found.`);
  }

  const updated: Task = {
    ...repo.tasks[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  repo.tasks[idx] = updated;
  return { ...updated, subtasks: updated.subtasks.map((st) => ({ ...st })) };
}

export async function deleteTask(taskId: string): Promise<void> {
  const idx = repo.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return;

  const [removed] = repo.tasks.splice(idx, 1);
  const list = repo.lists.find((l) => l.id === removed.listId);
  if (list && list.taskCount > 0) {
    list.taskCount -= 1;
  }
}

export async function toggleSubtask(
  taskId: string,
  subtaskId: string
): Promise<Task> {
  const task = repo.tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error(`Task "${taskId}" not found.`);
  }

  const nextSubtasks = task.subtasks.map((st) =>
    st.id === subtaskId ? { ...st, completed: !st.completed } : st
  );

  return updateTask(taskId, { subtasks: nextSubtasks });
}

export async function addSubtask(
  taskId: string,
  title: string,
  assigneeId?: string
): Promise<Task> {
  const task = repo.tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error(`Task "${taskId}" not found.`);
  }

  const subtask: Subtask = {
    id: `sub-${Date.now()}`,
    taskId,
    title: title.trim(),
    completed: false,
    assigneeId,
    order: task.subtasks.length,
    createdAt: new Date().toISOString(),
  };

  return updateTask(taskId, { subtasks: [...task.subtasks, subtask] });
}

export async function markNotificationRead(
  notificationId: string
): Promise<Notification | null> {
  const notification = repo.notifications.find((n) => n.id === notificationId);
  if (!notification) return null;

  notification.isRead = true;
  return { ...notification };
}

export async function markAllNotificationsRead(
  workspaceId: string,
  recipientId?: string
): Promise<void> {
  for (const notification of repo.notifications) {
    if (
      notification.workspaceId === workspaceId &&
      (!recipientId || notification.recipientId === recipientId)
    ) {
      notification.isRead = true;
    }
  }
}

export async function getCommentsByTask(taskId: string): Promise<Comment[]> {
  return repo.comments
    .filter((c) => c.taskId === taskId)
    .map((c) => ({ ...c }));
}

export async function getAttachmentsByTask(
  taskId: string
): Promise<Attachment[]> {
  return repo.attachments
    .filter((a) => a.taskId === taskId)
    .map((a) => ({ ...a }));
}

export async function getTimeEntriesByWorkspace(
  workspaceId: string
): Promise<TimeEntry[]> {
  return repo.timeEntries
    .filter((te) => te.workspaceId === workspaceId)
    .map((te) => ({ ...te }));
}

export async function inviteWorkspaceMember(
  input: InviteMemberInput
): Promise<WorkspaceMember> {
  const member: WorkspaceMember = {
    id: `mem-${Date.now()}`,
    workspaceId: input.workspaceId,
    userId: input.userId,
    role: input.role,
    inviteStatus: "PENDING",
    teamIds: input.teamIds ?? [],
    joinedAt: new Date().toISOString(),
    invitedById: input.invitedById,
  };
  repo.members.push(member);
  const workspace = repo.workspaces.find((w) => w.id === input.workspaceId);
  if (workspace) {
    workspace.memberCount += 1;
  }
  return { ...member };
}

export async function updateMemberRole(
  memberId: string,
  role: Role
): Promise<WorkspaceMember | null> {
  const member = repo.members.find((m) => m.id === memberId);
  if (!member) return null;
  member.role = role;
  return { ...member };
}
