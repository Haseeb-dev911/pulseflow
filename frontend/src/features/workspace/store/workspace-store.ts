"use client";

import { create } from "zustand";
import type {
  CustomField,
  CustomPermissionOverrides,
  CustomStatus,
  Dashboard,
  Document,
  Folder,
  Form,
  Goal,
  List,
  Notification,
  RecurringTaskSeries,
  Role,
  Space,
  Task,
  Team,
  TimeEntry,
  ViewType,
  Workspace,
  WorkspaceMember,
} from "@/types";
import type {
  CommentWithAuthor,
  MemberTag,
  PendingUserInvitation,
  WorkspaceInvitation,
} from "@/types/workspace";
import * as chatService from "../services/chat-service";
import type { ChatMessage, ChatRoom } from "../services/chat-service";
import * as dashboardService from "../services/dashboard-service";
import type { DashboardAnalytics } from "../services/dashboard-service";
import * as invitationService from "../services/invitation-service";
import * as memberTagService from "../services/member-tag-service";
import * as recurringTasksService from "@/features/recurring-tasks/services/recurring-tasks-service";
import type {
  CreateRecurringSeriesInput,
  UpdateRecurringSeriesInput,
} from "@/features/recurring-tasks/services/recurring-tasks-service";
import * as teamService from "../services/team-service";
import * as timeTrackingService from "../services/time-tracking-service";
import type { TeamWorkloadResponse } from "../services/time-tracking-service";
import * as workspaceService from "../services/workspace-service";
import type {
  CreateCustomFieldInput,
  CreateCustomStatusInput,
  CreateFolderInput,
  CreateListInput,
  CreateManualTimeEntryInput,
  CreateSpaceInput,
  CreateTaskInput,
  CreateTeamInput,
  CreateWorkspaceInput,
  ListTimeEntriesQuery,
  StartTimerInput,
  UpdateCustomFieldInput,
  UpdateCustomStatusInput,
  UpdateFolderInput,
  UpdateListInput,
  UpdateSpaceInput,
  UpdateTaskInput,
  UpdateTeamInput,
  UpdateWorkspaceInput,
} from "../types";

function syncMemberTeamIds(
  members: WorkspaceMember[],
  teams: Team[]
): WorkspaceMember[] {
  return members.map((member) => ({
    ...member,
    teamIds: teams
      .filter(
        (t) => t.leadId === member.userId || t.memberIds.includes(member.userId)
      )
      .map((t) => t.id),
  }));
}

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
  memberTags: MemberTag[];
  teams: Team[];
  notifications: Notification[];
  docs: Document[];
  goals: Goal[];
  forms: Form[];
  dashboards: Dashboard[];
  recentComments: CommentWithAuthor[];
  recurringSeries: RecurringTaskSeries[];
  pendingInvitations: PendingUserInvitation[];
  workspaceInvitations: WorkspaceInvitation[];
  timeEntries: TimeEntry[];
  activeTimer: TimeEntry | null;
  teamWorkload: TeamWorkloadResponse | null;
  dashboardAnalytics: DashboardAnalytics | null;
  chatRooms: ChatRoom[];
  activeChatRoomId: string | null;
  chatMessagesByRoomId: Record<string, ChatMessage[]>;

  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  initializeWorkspaces: (preferredWorkspaceId?: string) => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  createWorkspace: (
    input: CreateWorkspaceInput,
    ownerId?: string
  ) => Promise<Workspace>;
  updateWorkspace: (
    workspaceId: string,
    updates: UpdateWorkspaceInput
  ) => Promise<Workspace>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;
  transferOwnership: (
    targetUserId: string,
    workspaceId?: string
  ) => Promise<Workspace>;

  createSpace: (input: CreateSpaceInput, createdById?: string) => Promise<Space>;
  updateSpace: (spaceId: string, updates: UpdateSpaceInput) => Promise<Space>;
  archiveSpace: (spaceId: string) => Promise<Space>;
  restoreSpace: (spaceId: string) => Promise<Space>;
  deleteSpace: (spaceId: string) => Promise<void>;
  addSpaceMember: (spaceId: string, userId: string) => Promise<Space>;
  removeSpaceMember: (spaceId: string, userId: string) => Promise<Space>;

  createFolder: (
    input: CreateFolderInput,
    createdById?: string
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

  createList: (input: CreateListInput, createdById?: string) => Promise<List>;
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

  createTask: (input: CreateTaskInput, reporterId?: string) => Promise<Task>;
  updateTask: (taskId: string, updates: UpdateTaskInput) => Promise<Task>;
  reorderTasks: (payload: {
    taskId: string;
    targetStatusId?: string;
    targetListId?: string;
    orderedTaskIds: string[];
  }) => Promise<Task>;
  addTaskDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  removeTaskDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<Task>;
  addSubtask: (
    taskId: string,
    title: string,
    assigneeId?: string,
    parentSubtaskId?: string
  ) => Promise<Task>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  refreshActiveWorkspace: () => Promise<void>;

  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: (recipientId?: string) => Promise<void>;

  fetchPendingInvitations: () => Promise<PendingUserInvitation[]>;
  acceptPendingInvitation: (invitationId: string) => Promise<void>;
  declinePendingInvitation: (invitationId: string) => Promise<void>;
  fetchWorkspaceInvitations: (
    workspaceId?: string
  ) => Promise<WorkspaceInvitation[]>;
  inviteMember: (
    input: {
      email: string;
      role: Exclude<Role, "OWNER">;
      teamIds?: string[];
      customTagId?: string | null;
      customPermissions?: CustomPermissionOverrides;
    },
    workspaceId?: string
  ) => Promise<WorkspaceInvitation>;
  resendInvitation: (
    invitationId: string,
    workspaceId?: string
  ) => Promise<WorkspaceInvitation>;
  revokeInvitation: (
    invitationId: string,
    workspaceId?: string
  ) => Promise<void>;
  updateMemberRole: (
    memberId: string,
    role: Role,
    workspaceId?: string
  ) => Promise<WorkspaceMember>;
  updateMemberAccess: (
    memberId: string,
    updates: {
      role?: Role;
      customTagId?: string | null;
      customPermissions?: CustomPermissionOverrides;
      inviteStatus?: "ACTIVE" | "DEACTIVATED";
    },
    workspaceId?: string
  ) => Promise<WorkspaceMember>;
  removeMember: (memberId: string, workspaceId?: string) => Promise<void>;

  createMemberTag: (
    input: { name: string; color?: string; description?: string },
    workspaceId?: string
  ) => Promise<MemberTag>;
  updateMemberTag: (
    tagId: string,
    updates: { name?: string; color?: string; description?: string },
    workspaceId?: string
  ) => Promise<MemberTag>;
  deleteMemberTag: (tagId: string, workspaceId?: string) => Promise<void>;

  createTeam: (input: CreateTeamInput, workspaceId?: string) => Promise<Team>;
  updateTeam: (
    teamId: string,
    updates: UpdateTeamInput,
    workspaceId?: string
  ) => Promise<Team>;
  deleteTeam: (teamId: string, workspaceId?: string) => Promise<void>;

  fetchTimeEntries: (
    query?: ListTimeEntriesQuery,
    workspaceId?: string
  ) => Promise<TimeEntry[]>;
  fetchActiveTimer: (workspaceId?: string) => Promise<TimeEntry | null>;
  startTimer: (
    payload: StartTimerInput,
    workspaceId?: string
  ) => Promise<TimeEntry>;
  stopTimer: (entryId: string, workspaceId?: string) => Promise<TimeEntry>;
  createManualTimeEntry: (
    payload: CreateManualTimeEntryInput,
    workspaceId?: string
  ) => Promise<TimeEntry>;
  deleteTimeEntry: (entryId: string, workspaceId?: string) => Promise<void>;

  fetchAssignedTasks: (
    assigneeId: string,
    workspaceId?: string
  ) => Promise<Task[]>;
  fetchReportedTasks: (
    reporterId: string,
    workspaceId?: string
  ) => Promise<Task[]>;
  fetchTeamWorkload: (workspaceId?: string) => Promise<TeamWorkloadResponse>;
  fetchDashboardAnalytics: (workspaceId?: string) => Promise<DashboardAnalytics>;
  createDashboard: (
    input: { name: string; description?: string; isShared?: boolean },
    workspaceId?: string
  ) => Promise<Dashboard>;
  deleteDashboard: (dashboardId: string, workspaceId?: string) => Promise<void>;
  addDashboardWidget: (
    dashboardId: string,
    input: {
      title: string;
      type: Dashboard["widgets"][number]["type"];
      spaceId?: string;
      dateRangeDays?: number;
    },
    workspaceId?: string
  ) => Promise<Dashboard>;
  deleteDashboardWidget: (
    dashboardId: string,
    widgetId: string,
    workspaceId?: string
  ) => Promise<Dashboard>;
  fetchChatRooms: (workspaceId?: string) => Promise<ChatRoom[]>;
  openDirectChatRoom: (
    targetUserId: string,
    workspaceId?: string
  ) => Promise<ChatRoom>;
  setActiveChatRoomId: (roomId: string | null) => void;
  fetchChatMessages: (
    roomId: string,
    workspaceId?: string
  ) => Promise<ChatMessage[]>;
  sendChatMessage: (
    roomId: string,
    content: string,
    workspaceId?: string
  ) => Promise<ChatMessage>;

  createRecurringSeries: (
    input: CreateRecurringSeriesInput,
    workspaceId?: string
  ) => Promise<{ series: RecurringTaskSeries; initialTask?: Task }>;
  updateRecurringSeries: (
    seriesId: string,
    input: UpdateRecurringSeriesInput,
    workspaceId?: string
  ) => Promise<{ series: RecurringTaskSeries; updatedTaskCount: number }>;
  pauseRecurringSeries: (
    seriesId: string,
    workspaceId?: string
  ) => Promise<RecurringTaskSeries>;
  resumeRecurringSeries: (
    seriesId: string,
    workspaceId?: string
  ) => Promise<RecurringTaskSeries>;
  stopRecurringSeries: (
    seriesId: string,
    workspaceId?: string
  ) => Promise<RecurringTaskSeries>;
  generateRecurringOccurrence: (
    seriesId: string,
    workspaceId?: string
  ) => Promise<{ task: Task | null; series: RecurringTaskSeries; created: boolean }>;
  deleteRecurringSeries: (
    seriesId: string,
    deleteOccurrences?: boolean,
    workspaceId?: string
  ) => Promise<void>;

  upsertRecurringSeriesFromSocket: (series: RecurringTaskSeries) => void;
  removeRecurringSeriesFromSocket: (
    seriesId: string,
    deleteOccurrences?: boolean
  ) => void;

  upsertTaskFromSocket: (task: Task) => void;
  applyReorderedTasksFromSocket: (payload: {
    task: Task;
    orderedTaskIds: string[];
  }) => void;
  removeTaskFromSocket: (taskId: string) => void;
  prependNotificationFromSocket: (notification: Notification) => void;
  syncTimeEntryFromSocket: (params: {
    type: "started" | "stopped" | "created" | "deleted";
    timeEntry?: TimeEntry;
    entryId?: string;
    taskId?: string;
    taskLoggedMinutes?: number;
    currentUserId?: string;
  }) => void;
  syncChatRoomFromSocket: (room: ChatRoom) => void;
  receiveChatMessageFromSocket: (payload: {
    roomId: string;
    message: ChatMessage;
    room?: ChatRoom;
  }) => void;
  upsertDocFromSocket: (doc: Document) => void;
  removeDocFromSocket: (docId: string) => void;
  upsertGoalFromSocket: (goal: Goal) => void;
  removeGoalFromSocket: (goalId: string) => void;
  upsertFormFromSocket: (form: Form) => void;
  removeFormFromSocket: (formId: string) => void;
  upsertMemberFromSocket: (member: WorkspaceMember) => void;
  upsertMemberTagFromSocket: (tag: MemberTag) => void;
  removeMemberTagFromSocket: (tagId: string) => void;

  setActiveSpace: (spaceId: string | null) => void;
  setActiveList: (listId: string | null) => void;
  setActiveView: (view: ViewType) => void;
  resetWorkspaceState: () => void;
  clearError: () => void;
}

const INITIAL_SNAPSHOT_STATE = {
  activeWorkspaceId: null as string | null,
  activeSpaceId: null as string | null,
  activeListId: null as string | null,
  activeView: "LIST" as ViewType,
  spaces: [] as Space[],
  folders: [] as Folder[],
  lists: [] as List[],
  tasks: [] as Task[],
  statuses: [] as CustomStatus[],
  customFields: [] as CustomField[],
  members: [] as WorkspaceMember[],
  memberTags: [] as MemberTag[],
  teams: [] as Team[],
  notifications: [] as Notification[],
  docs: [] as Document[],
  goals: [] as Goal[],
  forms: [] as Form[],
  dashboards: [] as Dashboard[],
  recentComments: [] as CommentWithAuthor[],
  recurringSeries: [] as RecurringTaskSeries[],
  workspaceInvitations: [] as WorkspaceInvitation[],
  timeEntries: [] as TimeEntry[],
  activeTimer: null as TimeEntry | null,
  teamWorkload: null as TeamWorkloadResponse | null,
  dashboardAnalytics: null as DashboardAnalytics | null,
  chatRooms: [] as ChatRoom[],
  activeChatRoomId: null as string | null,
  chatMessagesByRoomId: {} as Record<string, ChatMessage[]>,
};

function requireWorkspaceId(
  provided: string | undefined,
  active: string | null
): string {
  const resolved = provided ?? active;
  if (!resolved) {
    throw new Error("No active workspace selected.");
  }
  return resolved;
}

export const useWorkspaceStore = create<WorkspaceStoreState>()((set, get) => ({
  workspaces: [],
  ...INITIAL_SNAPSHOT_STATE,
  pendingInvitations: [],

  isLoading: false,
  isInitialized: false,
  error: null,

  initializeWorkspaces: async (preferredWorkspaceId) => {
    set({ isLoading: true, error: null });
    try {
      const workspaces = await workspaceService.getWorkspaces();
      const currentActive = get().activeWorkspaceId;
      const targetId =
        preferredWorkspaceId &&
        workspaces.some((w) => w.id === preferredWorkspaceId)
          ? preferredWorkspaceId
          : currentActive && workspaces.some((w) => w.id === currentActive)
            ? currentActive
            : (workspaces[0]?.id ?? null);

      if (!targetId) {
        set({
          workspaces,
          ...INITIAL_SNAPSHOT_STATE,
          isLoading: false,
          isInitialized: true,
        });
        return;
      }

      const snapshot = await workspaceService.getWorkspaceSnapshot(targetId);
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
        memberTags: snapshot.memberTags ?? [],
        teams: snapshot.teams,
        notifications: snapshot.notifications,
        docs: snapshot.docs,
        goals: snapshot.goals,
        forms: snapshot.forms,
        dashboards: snapshot.dashboards,
        recentComments: snapshot.recentComments ?? [],
        recurringSeries: snapshot.recurringSeries ?? [],
        workspaceInvitations: [],
        timeEntries: [],
        activeTimer: null,
        teamWorkload: null,
        dashboardAnalytics: null,
        chatRooms: [],
        activeChatRoomId: null,
        chatMessagesByRoomId: {},
        isLoading: false,
        isInitialized: true,
      });
    } catch (err) {
      set({
        isLoading: false,
        isInitialized: true,
        error:
          err instanceof Error ? err.message : "Failed to load workspaces.",
      });
    }
  },

  switchWorkspace: async (workspaceId) => {
    set({ isLoading: true, error: null });
    try {
      const snapshot = await workspaceService.switchWorkspace(workspaceId);
      set((state) => ({
        workspaces: state.workspaces.some((w) => w.id === snapshot.workspace.id)
          ? state.workspaces.map((w) =>
              w.id === snapshot.workspace.id
                ? { ...w, ...snapshot.workspace }
                : w
            )
          : [...state.workspaces, snapshot.workspace],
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
        memberTags: snapshot.memberTags ?? [],
        teams: snapshot.teams,
        notifications: snapshot.notifications,
        docs: snapshot.docs,
        goals: snapshot.goals,
        forms: snapshot.forms,
        dashboards: snapshot.dashboards,
        recentComments: snapshot.recentComments ?? [],
        recurringSeries: snapshot.recurringSeries ?? [],
        workspaceInvitations: [],
        timeEntries: [],
        activeTimer: null,
        teamWorkload: null,
        dashboardAnalytics: null,
        chatRooms: [],
        activeChatRoomId: null,
        chatMessagesByRoomId: {},
        isLoading: false,
        isInitialized: true,
      }));
    } catch (err) {
      set({
        isLoading: false,
        error:
          err instanceof Error ? err.message : "Failed to switch workspace.",
      });
    }
  },

  createWorkspace: async (input, ownerId) => {
    void ownerId;
    set({ isLoading: true, error: null });
    try {
      const created = await workspaceService.createWorkspace(input);
      const [workspaces, snapshot] = await Promise.all([
        workspaceService.getWorkspaces(),
        workspaceService.getWorkspaceSnapshot(created.id),
      ]);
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
        memberTags: snapshot.memberTags ?? [],
        teams: snapshot.teams,
        notifications: snapshot.notifications,
        docs: snapshot.docs,
        goals: snapshot.goals,
        forms: snapshot.forms,
        dashboards: snapshot.dashboards,
        recentComments: snapshot.recentComments ?? [],
        workspaceInvitations: [],
        timeEntries: [],
        activeTimer: null,
        isLoading: false,
        isInitialized: true,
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
        w.id === workspaceId ? { ...w, ...updated } : w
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
      set({ ...INITIAL_SNAPSHOT_STATE });
    }
  },

  transferOwnership: async (targetUserId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await workspaceService.transferOwnership(wsId, targetUserId);
    set((state) => ({
      workspaces: state.workspaces.map((w) =>
        w.id === wsId ? { ...w, ...updated } : w
      ),
      members: state.members.map((m) => {
        if (m.userId === updated.ownerId) {
          return { ...m, role: "OWNER" as Role };
        }
        if (m.role === "OWNER" && m.userId !== updated.ownerId) {
          return { ...m, role: "ADMIN" as Role };
        }
        return m;
      }),
    }));
    return updated;
  },

  createSpace: async (input, createdById) => {
    void createdById;
    const space = await workspaceService.createSpace(input);
    set((state) => ({
      spaces: [...state.spaces, space],
      activeSpaceId: space.id,
    }));
    return space;
  },

  updateSpace: async (spaceId, updates) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.updateSpace(wsId, spaceId, updates);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  archiveSpace: async (spaceId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.archiveSpace(wsId, spaceId);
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
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.restoreSpace(wsId, spaceId);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  deleteSpace: async (spaceId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.deleteSpace(wsId, spaceId);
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
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.addSpaceMember(wsId, spaceId, userId);
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  removeSpaceMember: async (spaceId, userId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.removeSpaceMember(
      wsId,
      spaceId,
      userId
    );
    set((state) => ({
      spaces: state.spaces.map((s) => (s.id === spaceId ? updated : s)),
    }));
    return updated;
  },

  createFolder: async (input, createdById) => {
    void createdById;
    const folder = await workspaceService.createFolder(input);
    set((state) => ({
      folders: [...state.folders, folder],
    }));
    return folder;
  },

  updateFolder: async (folderId, updates) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.updateFolder(wsId, folderId, updates);
    set((state) => ({
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    }));
    return updated;
  },

  archiveFolder: async (folderId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.archiveFolder(wsId, folderId);
    set((state) => ({
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    }));
    return updated;
  },

  restoreFolder: async (folderId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.restoreFolder(wsId, folderId);
    set((state) => ({
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    }));
    return updated;
  },

  deleteFolder: async (folderId, options) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.deleteFolder(wsId, folderId, options);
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
    void createdById;
    const list = await workspaceService.createList(input);
    set((state) => ({
      lists: [...state.lists, list],
      activeListId: list.id,
      activeView: list.defaultView,
    }));
    return list;
  },

  updateList: async (listId, updates) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.updateList(wsId, listId, updates);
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
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.archiveList(wsId, listId);
    set((state) => ({
      lists: state.lists.map((l) => (l.id === listId ? updated : l)),
      activeListId: state.activeListId === listId ? null : state.activeListId,
    }));
    return updated;
  },

  restoreList: async (listId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.restoreList(wsId, listId);
    set((state) => ({
      lists: state.lists.map((l) => (l.id === listId ? updated : l)),
    }));
    return updated;
  },

  deleteList: async (listId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.deleteList(wsId, listId);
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
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.updateCustomStatus(
      wsId,
      statusId,
      updates
    );
    set((state) => ({
      statuses: state.statuses.map((st) => (st.id === statusId ? updated : st)),
    }));
    return updated;
  },

  deleteCustomStatus: async (statusId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const remaining = get().statuses.filter((st) => st.id !== statusId);
    const fallback = remaining.find((st) => st.isDefault) ?? remaining[0];
    await workspaceService.deleteCustomStatus(wsId, statusId);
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
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.updateCustomField(
      wsId,
      fieldId,
      updates
    );
    set((state) => ({
      customFields: state.customFields.map((cf) =>
        cf.id === fieldId ? updated : cf
      ),
    }));
    return updated;
  },

  deleteCustomField: async (fieldId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.deleteCustomField(wsId, fieldId);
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
    void reporterId;
    const task = await workspaceService.createTask(input);
    set((state) => {
      const alreadyExists = state.tasks.some((t) => t.id === task.id);
      return {
        tasks: alreadyExists
          ? state.tasks.map((t) => (t.id === task.id ? task : t))
          : [task, ...state.tasks],
        lists: alreadyExists
          ? state.lists
          : state.lists.map((l) =>
              l.id === task.listId ? { ...l, taskCount: l.taskCount + 1 } : l
            ),
      };
    });
    return task;
  },

  updateTask: async (taskId, updates) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const updated = await workspaceService.updateTask(wsId, taskId, updates);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
    }));
    return updated;
  },

  reorderTasks: async ({ taskId, targetStatusId, targetListId, orderedTaskIds }) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const previousTasks = get().tasks;
    const orderIndexMap = new Map(orderedTaskIds.map((id, idx) => [id, idx]));

    // Optimistic board movement & ordering
    set((state) => ({
      tasks: state.tasks.map((t) => {
        const nextOrder = orderIndexMap.get(t.id);
        if (t.id === taskId) {
          return {
            ...t,
            ...(targetStatusId !== undefined ? { statusId: targetStatusId } : {}),
            ...(targetListId !== undefined ? { listId: targetListId } : {}),
            ...(nextOrder !== undefined ? { order: nextOrder } : {}),
          };
        }
        if (nextOrder !== undefined) {
          return { ...t, order: nextOrder };
        }
        return t;
      }),
    }));

    try {
      const result = await workspaceService.reorderTasks(wsId, {
        taskId,
        targetStatusId,
        targetListId,
        orderedTaskIds,
      });
      get().applyReorderedTasksFromSocket({
        task: result.task,
        orderedTaskIds: result.orderedTaskIds,
      });
      return result.task;
    } catch (err) {
      // Roll back optimistic state cleanly on API/permission failure
      set({ tasks: previousTasks });
      throw err;
    }
  },

  addTaskDependency: async (taskId, dependsOnTaskId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.addTaskDependency(wsId, taskId, dependsOnTaskId);
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId && !t.dependencyTaskIds.includes(dependsOnTaskId)
          ? { ...t, dependencyTaskIds: [...t.dependencyTaskIds, dependsOnTaskId] }
          : t
      ),
    }));
  },

  removeTaskDependency: async (taskId, dependsOnTaskId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.removeTaskDependency(wsId, taskId, dependsOnTaskId);
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              dependencyTaskIds: t.dependencyTaskIds.filter(
                (id) => id !== dependsOnTaskId
              ),
            }
          : t
      ),
    }));
  },

  deleteTask: async (taskId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const existing = get().tasks.find((t) => t.id === taskId);
    await workspaceService.deleteTask(wsId, taskId);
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
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error(`Task "${taskId}" not found.`);
    }
    const targetSubtask = task.subtasks.find((st) => st.id === subtaskId);
    if (!targetSubtask) {
      throw new Error(`Subtask "${subtaskId}" not found.`);
    }

    const updatedSubtask = await workspaceService.toggleSubtask(
      wsId,
      taskId,
      subtaskId,
      !targetSubtask.completed
    );

    let nextTask: Task = {
      ...task,
      subtasks: task.subtasks.map((st) =>
        st.id === subtaskId ? updatedSubtask : st
      ),
    };

    set((state) => ({
      tasks: state.tasks.map((t) => {
        if (t.id !== taskId) return t;
        nextTask = {
          ...t,
          subtasks: t.subtasks.map((st) =>
            st.id === subtaskId ? updatedSubtask : st
          ),
        };
        return nextTask;
      }),
    }));

    return nextTask;
  },

  addSubtask: async (taskId, title, assigneeId, parentSubtaskId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error(`Task "${taskId}" not found.`);
    }

    const createdSubtask = await workspaceService.addSubtask(
      wsId,
      taskId,
      title,
      assigneeId,
      parentSubtaskId
    );

    let nextTask: Task = {
      ...task,
      subtasks: [...task.subtasks, createdSubtask],
    };

    set((state) => ({
      tasks: state.tasks.map((t) => {
        if (t.id !== taskId) return t;
        nextTask = {
          ...t,
          subtasks: [...t.subtasks, createdSubtask],
        };
        return nextTask;
      }),
    }));

    return nextTask;
  },

  deleteSubtask: async (taskId, subtaskId) => {
    const wsId = requireWorkspaceId(undefined, get().activeWorkspaceId);
    await workspaceService.deleteSubtask(wsId, taskId, subtaskId);
    set((state) => ({
      tasks: state.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const removeIds = new Set<string>([subtaskId]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const st of t.subtasks) {
            if (st.parentSubtaskId && removeIds.has(st.parentSubtaskId) && !removeIds.has(st.id)) {
              removeIds.add(st.id);
              changed = true;
            }
          }
        }
        return {
          ...t,
          subtasks: t.subtasks.filter((st) => !removeIds.has(st.id)),
        };
      }),
    }));
  },

  refreshActiveWorkspace: async () => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    await get().switchWorkspace(wsId);
  },

  markNotificationRead: async (notificationId) => {
    const wsId = get().activeWorkspaceId;
    if (!wsId) return;
    const updated = await workspaceService.markNotificationRead(
      wsId,
      notificationId
    );
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === notificationId ? updated : n
      ),
    }));
  },

  markAllNotificationsRead: async (recipientId) => {
    const workspaceId = get().activeWorkspaceId;
    if (!workspaceId) return;
    await workspaceService.markAllNotificationsRead(workspaceId);
    set((state) => ({
      notifications: state.notifications.map((n) =>
        !recipientId || n.recipientId === recipientId
          ? { ...n, isRead: true }
          : n
      ),
    }));
  },

  fetchPendingInvitations: async () => {
    const invitations = await invitationService.listPendingInvitations();
    set({ pendingInvitations: invitations });
    return invitations;
  },

  acceptPendingInvitation: async (invitationId) => {
    const result = await invitationService.acceptInvitation({ invitationId });
    set((state) => ({
      pendingInvitations: state.pendingInvitations.filter(
        (inv) => inv.id !== invitationId
      ),
    }));
    await get().initializeWorkspaces(result.workspace.id);
  },

  declinePendingInvitation: async (invitationId) => {
    await invitationService.declineInvitation({ invitationId });
    set((state) => ({
      pendingInvitations: state.pendingInvitations.filter(
        (inv) => inv.id !== invitationId
      ),
    }));
  },

  fetchWorkspaceInvitations: async (workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const invitations = await invitationService.listWorkspaceInvitations(wsId);
    set({ workspaceInvitations: invitations });
    return invitations;
  },

  inviteMember: async (input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const invitation = await invitationService.createWorkspaceInvitation(
      wsId,
      input
    );
    set((state) => ({
      workspaceInvitations: [
        invitation,
        ...state.workspaceInvitations.filter((i) => i.id !== invitation.id),
      ],
    }));
    return invitation;
  },

  resendInvitation: async (invitationId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await invitationService.resendWorkspaceInvitation(
      wsId,
      invitationId
    );
    set((state) => ({
      workspaceInvitations: state.workspaceInvitations.map((inv) =>
        inv.id === invitationId ? updated : inv
      ),
    }));
    return updated;
  },

  revokeInvitation: async (invitationId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    await invitationService.revokeWorkspaceInvitation(wsId, invitationId);
    set((state) => ({
      workspaceInvitations: state.workspaceInvitations.map((inv) =>
        inv.id === invitationId ? { ...inv, status: "REVOKED" } : inv
      ),
    }));
  },

  updateMemberRole: async (memberId, role, workspaceId) => {
    return get().updateMemberAccess(memberId, { role }, workspaceId);
  },

  updateMemberAccess: async (memberId, updates, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await workspaceService.updateMember(wsId, memberId, updates);
    set((state) => ({
      members: state.members.map((m) =>
        m.id === memberId || m.userId === memberId ? updated : m
      ),
    }));
    return updated;
  },

  createMemberTag: async (input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const created = await memberTagService.createMemberTag(wsId, input);
    set((state) => {
      const exists = state.memberTags.some((t) => t.id === created.id);
      return {
        memberTags: exists
          ? state.memberTags.map((t) => (t.id === created.id ? created : t))
          : [...state.memberTags, created].sort((a, b) =>
              a.name.localeCompare(b.name)
            ),
      };
    });
    return created;
  },

  updateMemberTag: async (tagId, updates, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await memberTagService.updateMemberTag(wsId, tagId, updates);
    set((state) => ({
      memberTags: state.memberTags
        .map((t) => (t.id === tagId ? updated : t))
        .sort((a, b) => a.name.localeCompare(b.name)),
      members: state.members.map((m) =>
        m.customTagId === tagId ? { ...m, customTag: updated } : m
      ),
      workspaceInvitations: state.workspaceInvitations.map((inv) =>
        inv.customTagId === tagId ? { ...inv, customTag: updated } : inv
      ),
    }));
    return updated;
  },

  deleteMemberTag: async (tagId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    await memberTagService.deleteMemberTag(wsId, tagId);
    set((state) => ({
      memberTags: state.memberTags.filter((t) => t.id !== tagId),
      members: state.members.map((m) =>
        m.customTagId === tagId ? { ...m, customTagId: null, customTag: null } : m
      ),
      workspaceInvitations: state.workspaceInvitations.map((inv) =>
        inv.customTagId === tagId
          ? { ...inv, customTagId: null, customTag: null }
          : inv
      ),
    }));
  },

  removeMember: async (memberId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const targetMember = get().members.find(
      (m) => m.id === memberId || m.userId === memberId
    );
    await workspaceService.removeMember(wsId, memberId);
    set((state) => {
      const removedUserId = targetMember?.userId;
      const nextMembers = state.members.filter(
        (m) => m.id !== memberId && m.userId !== memberId
      );
      return {
        members: nextMembers,
        spaces: removedUserId
          ? state.spaces.map((sp) => ({
              ...sp,
              memberIds: sp.memberIds.filter((uid) => uid !== removedUserId),
            }))
          : state.spaces,
        teams: removedUserId
          ? state.teams.map((t) => ({
              ...t,
              memberIds: t.memberIds.filter((uid) => uid !== removedUserId),
            }))
          : state.teams,
        workspaces: state.workspaces.map((w) =>
          w.id === wsId && w.memberCount > 0
            ? { ...w, memberCount: w.memberCount - 1 }
            : w
        ),
      };
    });
  },

  createTeam: async (input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const created = await teamService.createTeam(wsId, input);
    set((state) => {
      const nextTeams = [...state.teams, created];
      return {
        teams: nextTeams,
        members: syncMemberTeamIds(state.members, nextTeams),
      };
    });
    return created;
  },

  updateTeam: async (teamId, updates, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await teamService.updateTeam(wsId, teamId, updates);
    set((state) => {
      const nextTeams = state.teams.map((t) => (t.id === teamId ? updated : t));
      return {
        teams: nextTeams,
        members: syncMemberTeamIds(state.members, nextTeams),
      };
    });
    return updated;
  },

  deleteTeam: async (teamId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    await teamService.deleteTeam(wsId, teamId);
    set((state) => {
      const nextTeams = state.teams.filter((t) => t.id !== teamId);
      return {
        teams: nextTeams,
        members: syncMemberTeamIds(state.members, nextTeams),
      };
    });
  },

  fetchTimeEntries: async (query, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const { entries } = await timeTrackingService.listTimeEntries(wsId, query);
    set({ timeEntries: entries });
    return entries;
  },

  fetchActiveTimer: async (workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const activeTimer = await timeTrackingService.getActiveTimer(wsId);
    set({ activeTimer });
    return activeTimer;
  },

  startTimer: async (payload, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const entry = await timeTrackingService.startTimer(wsId, payload);
    set((state) => {
      const exists = state.timeEntries.some((te) => te.id === entry.id);
      return {
        activeTimer: entry,
        timeEntries: exists
          ? state.timeEntries.map((te) => (te.id === entry.id ? entry : te))
          : [entry, ...state.timeEntries],
      };
    });
    return entry;
  },

  stopTimer: async (entryId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const stopped = await timeTrackingService.stopTimer(wsId, entryId);
    set((state) => ({
      activeTimer:
        state.activeTimer?.id === entryId ? null : state.activeTimer,
      timeEntries: state.timeEntries.map((te) =>
        te.id === entryId ? stopped : te
      ),
      tasks: state.tasks.map((t) =>
        t.id === stopped.taskId
          ? { ...t, loggedMinutes: t.loggedMinutes + stopped.durationMinutes }
          : t
      ),
    }));
    return stopped;
  },

  createManualTimeEntry: async (payload, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const entry = await timeTrackingService.createManualTimeEntry(
      wsId,
      payload
    );
    set((state) => {
      const exists = state.timeEntries.some((te) => te.id === entry.id);
      return {
        timeEntries: exists
          ? state.timeEntries.map((te) => (te.id === entry.id ? entry : te))
          : [entry, ...state.timeEntries],
        tasks: state.tasks.map((t) =>
          t.id === entry.taskId
            ? { ...t, loggedMinutes: t.loggedMinutes + entry.durationMinutes }
            : t
        ),
      };
    });
    return entry;
  },

  deleteTimeEntry: async (entryId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const existing = get().timeEntries.find((te) => te.id === entryId);
    await timeTrackingService.deleteTimeEntry(wsId, entryId);
    set((state) => ({
      activeTimer:
        state.activeTimer?.id === entryId ? null : state.activeTimer,
      timeEntries: state.timeEntries.filter((te) => te.id !== entryId),
      tasks: existing
        ? state.tasks.map((t) =>
            t.id === existing.taskId
              ? {
                  ...t,
                  loggedMinutes: Math.max(
                    0,
                    t.loggedMinutes - existing.durationMinutes
                  ),
                }
              : t
          )
        : state.tasks,
    }));
  },

  fetchAssignedTasks: async (assigneeId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const assigned = await workspaceService.getAssignedTasks(wsId, assigneeId);
    set((state) => {
      const merged = new Map(state.tasks.map((t) => [t.id, t]));
      for (const task of assigned) {
        merged.set(task.id, task);
      }
      return { tasks: Array.from(merged.values()) };
    });
    return assigned;
  },

  fetchReportedTasks: async (reporterId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const reported = await workspaceService.getReportedTasks(wsId, reporterId);
    set((state) => {
      const merged = new Map(state.tasks.map((t) => [t.id, t]));
      for (const task of reported) {
        merged.set(task.id, task);
      }
      return { tasks: Array.from(merged.values()) };
    });
    return reported;
  },

  fetchTeamWorkload: async (workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const workload = await timeTrackingService.getTeamWorkload(wsId);
    set({ teamWorkload: workload });
    return workload;
  },

  fetchDashboardAnalytics: async (workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const analytics = await dashboardService.getDashboardAnalytics(wsId);
    set({ dashboardAnalytics: analytics });
    return analytics;
  },

  createDashboard: async (input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const created = await dashboardService.createDashboard(wsId, input);
    set((state) => ({
      dashboards: [...state.dashboards, created],
    }));
    return created;
  },

  deleteDashboard: async (dashboardId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    await dashboardService.deleteDashboard(wsId, dashboardId);
    set((state) => ({
      dashboards: state.dashboards.filter((d) => d.id !== dashboardId),
    }));
  },

  addDashboardWidget: async (dashboardId, input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await dashboardService.addDashboardWidget(
      wsId,
      dashboardId,
      input
    );
    set((state) => ({
      dashboards: state.dashboards.map((d) =>
        d.id === dashboardId ? updated : d
      ),
    }));
    return updated;
  },

  deleteDashboardWidget: async (dashboardId, widgetId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const updated = await dashboardService.deleteDashboardWidget(
      wsId,
      dashboardId,
      widgetId
    );
    set((state) => ({
      dashboards: state.dashboards.map((d) =>
        d.id === dashboardId ? updated : d
      ),
    }));
    return updated;
  },

  fetchChatRooms: async (workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const rooms = await chatService.listChatRooms(wsId);
    set({ chatRooms: rooms });
    return rooms;
  },

  openDirectChatRoom: async (targetUserId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const room = await chatService.createOrGetDirectRoom(wsId, targetUserId);
    set((state) => {
      const exists = state.chatRooms.some((r) => r.id === room.id);
      const nextRooms = exists
        ? state.chatRooms.map((r) => (r.id === room.id ? room : r))
        : [room, ...state.chatRooms];
      return {
        chatRooms: nextRooms,
        activeChatRoomId: room.id,
      };
    });
    return room;
  },

  setActiveChatRoomId: (roomId) => set({ activeChatRoomId: roomId }),

  fetchChatMessages: async (roomId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const messages = await chatService.listChatMessages(wsId, roomId);
    set((state) => ({
      chatMessagesByRoomId: {
        ...state.chatMessagesByRoomId,
        [roomId]: messages,
      },
    }));
    return messages;
  },

  sendChatMessage: async (roomId, content, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const { message, room } = await chatService.sendChatMessage(
      wsId,
      roomId,
      content
    );
    get().receiveChatMessageFromSocket({ roomId, message, room });
    return message;
  },

  createRecurringSeries: async (input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const res = await recurringTasksService.createRecurringSeries(wsId, input);
    set((state) => {
      const hasSeries = state.recurringSeries.some((s) => s.id === res.series.id);
      const nextSeries = hasSeries
        ? state.recurringSeries.map((s) =>
            s.id === res.series.id ? res.series : s
          )
        : [res.series, ...state.recurringSeries];
      let nextTasks = state.tasks;
      if (res.initialTask) {
        const taskExists = state.tasks.some((t) => t.id === res.initialTask!.id);
        nextTasks = taskExists
          ? state.tasks.map((t) =>
              t.id === res.initialTask!.id ? res.initialTask! : t
            )
          : [res.initialTask, ...state.tasks];
      }
      return { recurringSeries: nextSeries, tasks: nextTasks };
    });
    return res;
  },

  updateRecurringSeries: async (seriesId, input, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const res = await recurringTasksService.updateRecurringSeries(
      wsId,
      seriesId,
      input
    );
    set((state) => ({
      recurringSeries: state.recurringSeries.map((s) =>
        s.id === seriesId ? res.series : s
      ),
    }));
    return res;
  },

  pauseRecurringSeries: async (seriesId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const series = await recurringTasksService.pauseRecurringSeries(wsId, seriesId);
    set((state) => ({
      recurringSeries: state.recurringSeries.map((s) =>
        s.id === seriesId ? series : s
      ),
    }));
    return series;
  },

  resumeRecurringSeries: async (seriesId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const series = await recurringTasksService.resumeRecurringSeries(wsId, seriesId);
    set((state) => ({
      recurringSeries: state.recurringSeries.map((s) =>
        s.id === seriesId ? series : s
      ),
    }));
    return series;
  },

  stopRecurringSeries: async (seriesId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const series = await recurringTasksService.stopRecurringSeries(wsId, seriesId);
    set((state) => ({
      recurringSeries: state.recurringSeries.map((s) =>
        s.id === seriesId ? series : s
      ),
    }));
    return series;
  },

  generateRecurringOccurrence: async (seriesId, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    const res = await recurringTasksService.generateNowRecurringSeries(
      wsId,
      seriesId
    );
    set((state) => {
      const nextSeries = state.recurringSeries.map((s) =>
        s.id === seriesId ? res.series : s
      );
      let nextTasks = state.tasks;
      if (res.task) {
        const exists = state.tasks.some((t) => t.id === res.task!.id);
        nextTasks = exists
          ? state.tasks.map((t) => (t.id === res.task!.id ? res.task! : t))
          : [res.task, ...state.tasks];
      }
      return { recurringSeries: nextSeries, tasks: nextTasks };
    });
    return res;
  },

  deleteRecurringSeries: async (seriesId, deleteOccurrences = false, workspaceId) => {
    const wsId = requireWorkspaceId(workspaceId, get().activeWorkspaceId);
    await recurringTasksService.deleteRecurringSeries(
      wsId,
      seriesId,
      deleteOccurrences
    );
    get().removeRecurringSeriesFromSocket(seriesId, deleteOccurrences);
  },

  upsertRecurringSeriesFromSocket: (series) =>
    set((state) => {
      if (
        state.activeWorkspaceId &&
        series.workspaceId !== state.activeWorkspaceId
      ) {
        return state;
      }
      if (series.isArchived) {
        return {
          recurringSeries: state.recurringSeries.filter(
            (s) => s.id !== series.id
          ),
        };
      }
      const exists = state.recurringSeries.some((s) => s.id === series.id);
      return {
        recurringSeries: exists
          ? state.recurringSeries.map((s) => (s.id === series.id ? series : s))
          : [series, ...state.recurringSeries],
      };
    }),

  removeRecurringSeriesFromSocket: (seriesId, deleteOccurrences = false) =>
    set((state) => ({
      recurringSeries: state.recurringSeries.filter((s) => s.id !== seriesId),
      tasks: deleteOccurrences
        ? state.tasks.filter((t) => t.recurrenceSeriesId !== seriesId)
        : state.tasks.map((t) =>
            t.recurrenceSeriesId === seriesId
              ? {
                  ...t,
                  recurrenceSeriesId: undefined,
                  recurrenceOccurrenceNumber: undefined,
                  recurrenceScheduledFor: undefined,
                  isRecurrenceDetached: false,
                }
              : t
          ),
    })),

  upsertTaskFromSocket: (task) =>
    set((state) => {
      if (state.activeWorkspaceId && task.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      const exists = state.tasks.some((t) => t.id === task.id);
      return {
        tasks: exists
          ? state.tasks.map((t) => (t.id === task.id ? task : t))
          : [task, ...state.tasks],
      };
    }),

  applyReorderedTasksFromSocket: ({ task, orderedTaskIds }) =>
    set((state) => {
      if (state.activeWorkspaceId && task.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      const orderIndexMap = new Map(orderedTaskIds.map((id, idx) => [id, idx]));
      const exists = state.tasks.some((t) => t.id === task.id);
      const mapped = state.tasks.map((t) => {
        if (t.id === task.id) return task;
        const nextOrder = orderIndexMap.get(t.id);
        return nextOrder !== undefined ? { ...t, order: nextOrder } : t;
      });
      return {
        tasks: exists ? mapped : [task, ...mapped],
      };
    }),

  removeTaskFromSocket: (taskId) =>
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== taskId),
    })),

  prependNotificationFromSocket: (notification) =>
    set((state) => {
      if (
        state.activeWorkspaceId &&
        notification.workspaceId !== state.activeWorkspaceId
      ) {
        return state;
      }
      const exists = state.notifications.some((n) => n.id === notification.id);
      if (exists) return state;
      return {
        notifications: [notification, ...state.notifications],
      };
    }),

  syncTimeEntryFromSocket: ({
    type,
    timeEntry,
    entryId,
    taskId,
    taskLoggedMinutes,
    currentUserId,
  }) =>
    set((state) => {
      const targetWs = timeEntry?.workspaceId ?? state.activeWorkspaceId;
      if (state.activeWorkspaceId && targetWs && targetWs !== state.activeWorkspaceId) {
        return state;
      }

      let nextEntries = state.timeEntries;
      let nextActiveTimer = state.activeTimer;
      let nextTasks = state.tasks;

      if (type === "started" && timeEntry) {
        const exists = state.timeEntries.some((te) => te.id === timeEntry.id);
        nextEntries = exists
          ? state.timeEntries.map((te) => (te.id === timeEntry.id ? timeEntry : te))
          : [timeEntry, ...state.timeEntries];
        if (currentUserId && timeEntry.userId === currentUserId) {
          nextActiveTimer = timeEntry;
        }
      } else if (type === "stopped" && timeEntry) {
        const exists = state.timeEntries.some((te) => te.id === timeEntry.id);
        nextEntries = exists
          ? state.timeEntries.map((te) => (te.id === timeEntry.id ? timeEntry : te))
          : [timeEntry, ...state.timeEntries];
        if (state.activeTimer?.id === timeEntry.id) {
          nextActiveTimer = null;
        }
      } else if (type === "created" && timeEntry) {
        const exists = state.timeEntries.some((te) => te.id === timeEntry.id);
        if (!exists) {
          nextEntries = [timeEntry, ...state.timeEntries];
        }
      } else if (type === "deleted" && entryId) {
        nextEntries = state.timeEntries.filter((te) => te.id !== entryId);
        if (state.activeTimer?.id === entryId) {
          nextActiveTimer = null;
        }
      }

      const resolvedTaskId = timeEntry?.taskId ?? taskId;
      if (resolvedTaskId && taskLoggedMinutes !== undefined) {
        nextTasks = state.tasks.map((t) =>
          t.id === resolvedTaskId ? { ...t, loggedMinutes: taskLoggedMinutes } : t
        );
      }

      return {
        timeEntries: nextEntries,
        activeTimer: nextActiveTimer,
        tasks: nextTasks,
      };
    }),

  syncChatRoomFromSocket: (room) =>
    set((state) => {
      if (state.activeWorkspaceId && room.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      const exists = state.chatRooms.some((r) => r.id === room.id);
      const nextRooms = exists
        ? state.chatRooms.map((r) => (r.id === room.id ? room : r))
        : [room, ...state.chatRooms];
      return { chatRooms: nextRooms };
    }),

  receiveChatMessageFromSocket: ({ roomId, message, room }) =>
    set((state) => {
      if (
        state.activeWorkspaceId &&
        message.workspaceId !== state.activeWorkspaceId
      ) {
        return state;
      }
      const existingMessages = state.chatMessagesByRoomId[roomId] ?? [];
      const alreadyExists = existingMessages.some((m) => m.id === message.id);
      const nextMessages = alreadyExists
        ? existingMessages
        : [...existingMessages, message];

      let nextRooms = state.chatRooms;
      if (room) {
        const roomExists = state.chatRooms.some((r) => r.id === room.id);
        const updatedList = roomExists
          ? state.chatRooms.map((r) => (r.id === room.id ? room : r))
          : [room, ...state.chatRooms];
        nextRooms = [...updatedList].sort((a, b) => {
          const aTime = new Date(a.lastMessageAt ?? a.updatedAt).getTime();
          const bTime = new Date(b.lastMessageAt ?? b.updatedAt).getTime();
          return bTime - aTime;
        });
      }

      return {
        chatMessagesByRoomId: {
          ...state.chatMessagesByRoomId,
          [roomId]: nextMessages,
        },
        chatRooms: nextRooms,
      };
    }),

  upsertDocFromSocket: (doc) =>
    set((state) => {
      if (state.activeWorkspaceId && doc.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      if (doc.isArchived) {
        return {
          docs: state.docs.filter((d) => d.id !== doc.id),
        };
      }
      const exists = state.docs.some((d) => d.id === doc.id);
      return {
        docs: exists
          ? state.docs.map((d) => (d.id === doc.id ? doc : d))
          : [doc, ...state.docs],
      };
    }),

  removeDocFromSocket: (docId) =>
    set((state) => ({
      docs: state.docs.filter((d) => d.id !== docId),
    })),

  upsertGoalFromSocket: (goal) =>
    set((state) => {
      if (state.activeWorkspaceId && goal.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      if (goal.isArchived) {
        return {
          goals: state.goals.filter((g) => g.id !== goal.id),
        };
      }
      const exists = state.goals.some((g) => g.id === goal.id);
      return {
        goals: exists
          ? state.goals.map((g) => (g.id === goal.id ? goal : g))
          : [goal, ...state.goals],
      };
    }),

  removeGoalFromSocket: (goalId) =>
    set((state) => ({
      goals: state.goals.filter((g) => g.id !== goalId),
    })),

  upsertFormFromSocket: (form) =>
    set((state) => {
      if (state.activeWorkspaceId && form.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      if (form.isArchived) {
        return {
          forms: state.forms.filter((f) => f.id !== form.id),
        };
      }
      const exists = state.forms.some((f) => f.id === form.id);
      return {
        forms: exists
          ? state.forms.map((f) => (f.id === form.id ? form : f))
          : [form, ...state.forms],
      };
    }),

  removeFormFromSocket: (formId) =>
    set((state) => ({
      forms: state.forms.filter((f) => f.id !== formId),
    })),

  upsertMemberFromSocket: (member) =>
    set((state) => {
      if (state.activeWorkspaceId && member.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      const exists = state.members.some(
        (m) => m.id === member.id || m.userId === member.userId
      );
      return {
        members: exists
          ? state.members.map((m) =>
              m.id === member.id || m.userId === member.userId ? member : m
            )
          : [...state.members, member],
      };
    }),

  upsertMemberTagFromSocket: (tag) =>
    set((state) => {
      if (state.activeWorkspaceId && tag.workspaceId !== state.activeWorkspaceId) {
        return state;
      }
      const exists = state.memberTags.some((t) => t.id === tag.id);
      return {
        memberTags: exists
          ? state.memberTags.map((t) => (t.id === tag.id ? tag : t))
          : [...state.memberTags, tag].sort((a, b) =>
              a.name.localeCompare(b.name)
            ),
        members: state.members.map((m) =>
          m.customTagId === tag.id ? { ...m, customTag: tag } : m
        ),
      };
    }),

  removeMemberTagFromSocket: (tagId) =>
    set((state) => ({
      memberTags: state.memberTags.filter((t) => t.id !== tagId),
      members: state.members.map((m) =>
        m.customTagId === tagId ? { ...m, customTagId: null, customTag: null } : m
      ),
    })),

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
  resetWorkspaceState: () =>
    set({
      workspaces: [],
      ...INITIAL_SNAPSHOT_STATE,
      pendingInvitations: [],
      isLoading: false,
      isInitialized: false,
      error: null,
    }),
  clearError: () => set({ error: null }),
}));
