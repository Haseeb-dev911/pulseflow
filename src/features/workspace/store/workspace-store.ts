"use client";

import { create } from "zustand";
import type {
  CustomField,
  CustomStatus,
  Dashboard,
  Document,
  Folder,
  Form,
  Goal,
  List,
  Notification,
  Space,
  Task,
  Team,
  ViewType,
  Workspace,
  WorkspaceMember,
} from "@/types";
import * as workspaceService from "../services/workspace-service";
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
} from "../types";

export interface WorkspaceStoreState {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  activeSpaceId: string | null;
  activeListId: string | null;
  activeView: ViewType;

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

  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  initializeWorkspaces: (preferredWorkspaceId?: string) => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (
    input: CreateWorkspaceInput,
    ownerId: string
  ) => Promise<Workspace>;
  updateWorkspace: (
    workspaceId: string,
    updates: UpdateWorkspaceInput
  ) => Promise<Workspace>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;

  createSpace: (input: CreateSpaceInput, createdById: string) => Promise<Space>;
  updateSpace: (spaceId: string, updates: UpdateSpaceInput) => Promise<Space>;
  archiveSpace: (spaceId: string) => Promise<Space>;
  restoreSpace: (spaceId: string) => Promise<Space>;
  deleteSpace: (spaceId: string) => Promise<void>;
  addSpaceMember: (spaceId: string, userId: string) => Promise<Space>;
  removeSpaceMember: (spaceId: string, userId: string) => Promise<Space>;

  createFolder: (
    input: CreateFolderInput,
    createdById: string
  ) => Promise<Folder>;
  updateFolder: (
    folderId: string,
    updates: UpdateFolderInput
  ) => Promise<Folder>;
  archiveFolder: (folderId: string) => Promise<Folder>;
  restoreFolder: (folderId: string) => Promise<Folder>;
  deleteFolder: (
    folderId: string,
    options?: { deleteLists?: boolean }
  ) => Promise<void>;

  createList: (input: CreateListInput, createdById: string) => Promise<List>;
  updateList: (listId: string, updates: UpdateListInput) => Promise<List>;
  archiveList: (listId: string) => Promise<List>;
  restoreList: (listId: string) => Promise<List>;
  deleteList: (listId: string) => Promise<void>;

  createCustomStatus: (
    input: CreateCustomStatusInput
  ) => Promise<CustomStatus>;
  updateCustomStatus: (
    statusId: string,
    updates: UpdateCustomStatusInput
  ) => Promise<CustomStatus>;
  deleteCustomStatus: (statusId: string) => Promise<void>;

  createCustomField: (input: CreateCustomFieldInput) => Promise<CustomField>;
  updateCustomField: (
    fieldId: string,
    updates: UpdateCustomFieldInput
  ) => Promise<CustomField>;
  deleteCustomField: (fieldId: string) => Promise<void>;
  createTask: (input: CreateTaskInput, reporterId: string) => Promise<Task>;
  updateTask: (taskId: string, updates: UpdateTaskInput) => Promise<Task>;
  deleteTask: (taskId: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<Task>;
  addSubtask: (
    taskId: string,
    title: string,
    assigneeId?: string
  ) => Promise<Task>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: (recipientId?: string) => Promise<void>;

  setActiveSpace: (spaceId: string | null) => void;
  setActiveList: (listId: string | null) => void;
  setActiveView: (view: ViewType) => void;
  clearError: () => void;
}

export const useWorkspaceStore = create<WorkspaceStoreState>()((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  activeSpaceId: null,
  activeListId: null,
  activeView: "LIST",

  spaces: [],
  folders: [],
  lists: [],
  tasks: [],
  statuses: [],
  customFields: [],
  members: [],
  teams: [],
  notifications: [],
  docs: [],
  goals: [],
  forms: [],
  dashboards: [],

  isLoading: false,
  isInitialized: false,
  error: null,

  initializeWorkspaces: async (preferredWorkspaceId) => {
    set({ isLoading: true, error: null });
    try {
      const workspaces = await workspaceService.getWorkspaces();
      const targetId =
        preferredWorkspaceId &&
        workspaces.some((w) => w.id === preferredWorkspaceId)
          ? preferredWorkspaceId
          : (get().activeWorkspaceId ?? workspaces[0]?.id ?? null);

      if (!targetId) {
        set({
          workspaces,
          isLoading: false,
          isInitialized: true,
        });
        return;
      }

      const snapshot = await workspaceService.switchWorkspace(targetId);
      set({
        workspaces,
        activeWorkspaceId: snapshot.workspace.id,
        activeSpaceId: snapshot.spaces[0]?.id ?? null,
        activeListId: snapshot.lists[0]?.id ?? null,
        activeView: snapshot.lists[0]?.defaultView ?? "LIST",
        spaces: snapshot.spaces,
        folders: snapshot.folders,
        lists: snapshot.lists,
        tasks: snapshot.tasks,
        statuses: snapshot.statuses,
        customFields: snapshot.customFields,
        members: snapshot.members,
        teams: snapshot.teams,
        notifications: snapshot.notifications,
        docs: snapshot.docs,
        goals: snapshot.goals,
        forms: snapshot.forms,
        dashboards: snapshot.dashboards,
        isLoading: false,
        isInitialized: true,
      });
    } catch (err) {
      set({
        isLoading: false,
        error:
          err instanceof Error ? err.message : "Failed to load workspaces.",
      });
    }
  },

  switchWorkspace: async (workspaceId) => {
    set({ isLoading: true, error: null });
    try {
      const snapshot = await workspaceService.switchWorkspace(workspaceId);
      set({
        activeWorkspaceId: snapshot.workspace.id,
        activeSpaceId: snapshot.spaces[0]?.id ?? null,
        activeListId: snapshot.lists[0]?.id ?? null,
        activeView: snapshot.lists[0]?.defaultView ?? "LIST",
        spaces: snapshot.spaces,
        folders: snapshot.folders,
        lists: snapshot.lists,
        tasks: snapshot.tasks,
        statuses: snapshot.statuses,
        customFields: snapshot.customFields,
        members: snapshot.members,
        teams: snapshot.teams,
        notifications: snapshot.notifications,
        docs: snapshot.docs,
        goals: snapshot.goals,
        forms: snapshot.forms,
        dashboards: snapshot.dashboards,
        isLoading: false,
      });
    } catch (err) {
      set({
        isLoading: false,
        error:
          err instanceof Error ? err.message : "Failed to switch workspace.",
      });
    }
  },

  createWorkspace: async (input, ownerId) => {
    set({ isLoading: true, error: null });
    try {
      const created = await workspaceService.createWorkspace(input, ownerId);
      const workspaces = await workspaceService.getWorkspaces();
      const snapshot = await workspaceService.switchWorkspace(created.id);
      set({
        workspaces,
        activeWorkspaceId: snapshot.workspace.id,
        activeSpaceId: snapshot.spaces[0]?.id ?? null,
        activeListId: snapshot.lists[0]?.id ?? null,
        activeView: snapshot.lists[0]?.defaultView ?? "LIST",
        spaces: snapshot.spaces,
        folders: snapshot.folders,
        lists: snapshot.lists,
        tasks: snapshot.tasks,
        statuses: snapshot.statuses,
        customFields: snapshot.customFields,
        members: snapshot.members,
        teams: snapshot.teams,
        notifications: snapshot.notifications,
        docs: snapshot.docs,
        goals: snapshot.goals,
        forms: snapshot.forms,
        dashboards: snapshot.dashboards,
        isLoading: false,
      });
      return created;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create workspace.";
      set({ isLoading: false, error: message });
      throw err;
    }
  },

  updateWorkspace: async (workspaceId, updates) => {
    const updated = await workspaceService.updateWorkspace(workspaceId, updates);
    set((state) => ({
      workspaces: state.workspaces.map((w) =>
        w.id === workspaceId ? updated : w
      ),
    }));
    return updated;
  },

  deleteWorkspace: async (workspaceId) => {
    await workspaceService.deleteWorkspace(workspaceId);
    const remaining = await workspaceService.getWorkspaces();
    const nextId =
      get().activeWorkspaceId === workspaceId
        ? (remaining[0]?.id ?? null)
        : get().activeWorkspaceId;

    set({ workspaces: remaining });
    if (nextId) {
      await get().switchWorkspace(nextId);
    } else {
      set({
        activeWorkspaceId: null,
        activeSpaceId: null,
        activeListId: null,
        spaces: [],
        folders: [],
        lists: [],
        tasks: [],
        statuses: [],
        customFields: [],
        members: [],
        teams: [],
        notifications: [],
        docs: [],
        goals: [],
        forms: [],
        dashboards: [],
      });
    }
  },

  createSpace: async (input, createdById) => {
    const space = await workspaceService.createSpace(input, createdById);
    set((state) => ({
      spaces: [...state.spaces, space],
      activeSpaceId: space.id,
    }));
    return space;
  },

  updateSpace: async (spaceId, updates) => {
    const updated = await workspaceService.updateSpace(spaceId, updates);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  archiveSpace: async (spaceId) => {
    const updated = await workspaceService.archiveSpace(spaceId);
    set((state) => {
      const nextSpaces = state.spaces.map((s) =>
        s.id === spaceId ? updated : s
      );
      const activeFallback =
        state.activeSpaceId === spaceId
          ? (nextSpaces.find((s) => !s.isArchived)?.id ?? null)
          : state.activeSpaceId;
      return {
        spaces: nextSpaces,
        activeSpaceId: activeFallback,
        activeListId:
          state.activeSpaceId === spaceId ? null : state.activeListId,
      };
    });
    return updated;
  },

  restoreSpace: async (spaceId) => {
    const updated = await workspaceService.restoreSpace(spaceId);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  deleteSpace: async (spaceId) => {
    await workspaceService.deleteSpace(spaceId);
    set((state) => {
      const nextSpaces = state.spaces.filter((s) => s.id !== spaceId);
      const nextSpaceId =
        state.activeSpaceId === spaceId
          ? (nextSpaces.find((s) => !s.isArchived)?.id ?? null)
          : state.activeSpaceId;
      return {
        spaces: nextSpaces,
        folders: state.folders.filter((f) => f.spaceId !== spaceId),
        lists: state.lists.filter((l) => l.spaceId !== spaceId),
        tasks: state.tasks.filter((t) => t.spaceId !== spaceId),
        statuses: state.statuses.filter((st) => st.spaceId !== spaceId),
        customFields: state.customFields.filter((cf) => cf.spaceId !== spaceId),
        activeSpaceId: nextSpaceId,
        activeListId:
          state.activeSpaceId === spaceId ? null : state.activeListId,
      };
    });
  },

  addSpaceMember: async (spaceId, userId) => {
    const updated = await workspaceService.addSpaceMember(spaceId, userId);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  removeSpaceMember: async (spaceId, userId) => {
    const updated = await workspaceService.removeSpaceMember(spaceId, userId);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  createFolder: async (input, createdById) => {
    const folder = await workspaceService.createFolder(input, createdById);
    set((state) => ({
      folders: [...state.folders, folder],
    }));
    return folder;
  },

  updateFolder: async (folderId, updates) => {
    const updated = await workspaceService.updateFolder(folderId, updates);
    set((state) => ({
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    }));
    return updated;
  },

  archiveFolder: async (folderId) => {
    const updated = await workspaceService.archiveFolder(folderId);
    set((state) => ({
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    }));
    return updated;
  },

  restoreFolder: async (folderId) => {
    const updated = await workspaceService.restoreFolder(folderId);
    set((state) => ({
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    }));
    return updated;
  },

  deleteFolder: async (folderId, options) => {
    await workspaceService.deleteFolder(folderId, options);
    const deleteLists = Boolean(options?.deleteLists);
    set((state) => {
      const removedListIds = deleteLists
        ? new Set(
            state.lists
              .filter((l) => l.folderId === folderId)
              .map((l) => l.id)
          )
        : new Set<string>();
      return {
        folders: state.folders.filter((f) => f.id !== folderId),
        lists: deleteLists
          ? state.lists.filter((l) => l.folderId !== folderId)
          : state.lists.map((l) =>
              l.folderId === folderId ? { ...l, folderId: undefined } : l
            ),
        tasks: deleteLists
          ? state.tasks.filter((t) => !removedListIds.has(t.listId))
          : state.tasks.map((t) =>
              t.folderId === folderId ? { ...t, folderId: undefined } : t
            ),
      };
    });
  },

  createList: async (input, createdById) => {
    const list = await workspaceService.createList(input, createdById);
    set((state) => ({
      lists: [...state.lists, list],
      activeListId: list.id,
      activeView: list.defaultView,
    }));
    return list;
  },

  updateList: async (listId, updates) => {
    const updated = await workspaceService.updateList(listId, updates);
    set((state) => ({
      lists: state.lists.map((l) => (l.id === listId ? updated : l)),
      tasks:
        updates.spaceId !== undefined || updates.folderId !== undefined
          ? state.tasks.map((t) =>
              t.listId === listId
                ? {
                    ...t,
                    spaceId: updated.spaceId,
                    folderId: updated.folderId,
                  }
                : t
            )
          : state.tasks,
    }));
    return updated;
  },

  archiveList: async (listId) => {
    const updated = await workspaceService.archiveList(listId);
    set((state) => ({
      lists: state.lists.map((l) => (l.id === listId ? updated : l)),
      activeListId: state.activeListId === listId ? null : state.activeListId,
    }));
    return updated;
  },

  restoreList: async (listId) => {
    const updated = await workspaceService.restoreList(listId);
    set((state) => ({
      lists: state.lists.map((l) => (l.id === listId ? updated : l)),
    }));
    return updated;
  },

  deleteList: async (listId) => {
    await workspaceService.deleteList(listId);
    set((state) => ({
      lists: state.lists.filter((l) => l.id !== listId),
      tasks: state.tasks.filter((t) => t.listId !== listId),
      activeListId: state.activeListId === listId ? null : state.activeListId,
    }));
  },

  createCustomStatus: async (input) => {
    const status = await workspaceService.createCustomStatus(input);
    set((state) => ({
      statuses: [...state.statuses, status],
      spaces: input.spaceId
        ? state.spaces.map((s) =>
            s.id === input.spaceId && !s.statusIds.includes(status.id)
              ? { ...s, statusIds: [...s.statusIds, status.id] }
              : s
          )
        : state.spaces,
    }));
    return status;
  },

  updateCustomStatus: async (statusId, updates) => {
    const updated = await workspaceService.updateCustomStatus(statusId, updates);
    set((state) => ({
      statuses: state.statuses.map((st) => (st.id === statusId ? updated : st)),
    }));
    return updated;
  },

  deleteCustomStatus: async (statusId) => {
    const remaining = get().statuses.filter((st) => st.id !== statusId);
    const fallback = remaining.find((st) => st.isDefault) ?? remaining[0];
    await workspaceService.deleteCustomStatus(statusId);
    set((state) => ({
      statuses: state.statuses.filter((st) => st.id !== statusId),
      tasks: fallback
        ? state.tasks.map((t) =>
            t.statusId === statusId ? { ...t, statusId: fallback.id } : t
          )
        : state.tasks,
      spaces: state.spaces.map((sp) => ({
        ...sp,
        statusIds: sp.statusIds.filter((id) => id !== statusId),
      })),
    }));
  },

  createCustomField: async (input) => {
    const field = await workspaceService.createCustomField(input);
    set((state) => ({
      customFields: [...state.customFields, field],
    }));
    return field;
  },

  updateCustomField: async (fieldId, updates) => {
    const updated = await workspaceService.updateCustomField(fieldId, updates);
    set((state) => ({
      customFields: state.customFields.map((cf) =>
        cf.id === fieldId ? updated : cf
      ),
    }));
    return updated;
  },

  deleteCustomField: async (fieldId) => {
    await workspaceService.deleteCustomField(fieldId);
    set((state) => ({
      customFields: state.customFields.filter((cf) => cf.id !== fieldId),
      tasks: state.tasks.map((t) => ({
        ...t,
        customFieldValues: t.customFieldValues.filter(
          (v) => v.fieldId !== fieldId
        ),
      })),
    }));
  },

  createTask: async (input, reporterId) => {
    const task = await workspaceService.createTask(input, reporterId);
    set((state) => ({
      tasks: [...state.tasks, task],
      lists: state.lists.map((l) =>
        l.id === task.listId ? { ...l, taskCount: l.taskCount + 1 } : l
      ),
    }));
    return task;
  },

  updateTask: async (taskId, updates) => {
    const updated = await workspaceService.updateTask(taskId, updates);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
    }));
    return updated;
  },

  deleteTask: async (taskId) => {
    const existing = get().tasks.find((t) => t.id === taskId);
    await workspaceService.deleteTask(taskId);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== taskId),
      lists: existing
        ? state.lists.map((l) =>
            l.id === existing.listId && l.taskCount > 0
              ? { ...l, taskCount: l.taskCount - 1 }
              : l
          )
        : state.lists,
    }));
  },

  toggleSubtask: async (taskId, subtaskId) => {
    const updated = await workspaceService.toggleSubtask(taskId, subtaskId);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
    }));
    return updated;
  },

  addSubtask: async (taskId, title, assigneeId) => {
    const updated = await workspaceService.addSubtask(
      taskId,
      title,
      assigneeId
    );
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
    }));
    return updated;
  },

  markNotificationRead: async (notificationId) => {
    const updated = await workspaceService.markNotificationRead(notificationId);
    if (!updated) return;
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === notificationId ? updated : n
      ),
    }));
  },

  markAllNotificationsRead: async (recipientId) => {
    const workspaceId = get().activeWorkspaceId;
    if (!workspaceId) return;
    await workspaceService.markAllNotificationsRead(workspaceId, recipientId);
    set((state) => ({
      notifications: state.notifications.map((n) =>
        !recipientId || n.recipientId === recipientId
          ? { ...n, isRead: true }
          : n
      ),
    }));
  },

  setActiveSpace: (spaceId) => set({ activeSpaceId: spaceId }),
  setActiveList: (listId) =>
    set((state) => {
      const target = state.lists.find((l) => l.id === listId);
      return {
        activeListId: listId,
        activeSpaceId: target?.spaceId ?? state.activeSpaceId,
        activeView: target?.defaultView ?? state.activeView,
      };
    }),
  setActiveView: (view) => set({ activeView: view }),
  clearError: () => set({ error: null }),
}));
