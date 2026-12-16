import type { ClientSession } from "mongoose";

export type ActivityEntityType =
  | "WORKSPACE"
  | "MEMBER"
  | "MEMBER_TAG"
  | "INVITATION"
  | "TEAM"
  | "SPACE"
  | "FOLDER"
  | "LIST"
  | "TASK"
  | "SUBTASK"
  | "COMMENT"
  | "ATTACHMENT"
  | "TIME_ENTRY"
  | "STATUS"
  | "CUSTOM_FIELD"
  | "DASHBOARD"
  | "DOC"
  | "GOAL"
  | "FORM"
  | "WHITEBOARD"
  | "AUTOMATION"
  | "RECURRING_TASK"
  | "TASK_TEMPLATE"
  | "PROJECT_TEMPLATE";

export type NotificationType =
  | "TASK_ASSIGNED"
  | "TASK_COMMENT"
  | "TASK_STATUS_CHANGED"
  | "MENTION"
  | "DUE_SOON"
  | "WORKSPACE_INVITE"
  | "GOAL_UPDATE"
  | "TASK_RECURRING_GENERATED"
  | "TASK_RECURRING_UPCOMING"
  | "TASK_RECURRING_ENDED"
  | "TASK_RECURRING_UPDATED";

export type NotificationEntityType =
  | "TASK"
  | "DOC"
  | "GOAL"
  | "WORKSPACE"
  | "RECURRING_TASK";

export interface BootstrapWorkspaceDefaultsInput {
  workspaceId: string;
  ownerId: string;
  initialSpace?: {
    name?: string;
    color?: string;
    icon?: string;
  };
  initialList?: {
    name?: string;
  };
  session?: ClientSession;
}

export interface BootstrapWorkspaceDefaultsResult {
  defaultStatusIds: string[];
  defaultSpaceId?: string;
  defaultListId?: string;
}

export interface WorkspaceSnapshotDataInput {
  workspaceId: string;
  userId: string;
  canManageWorkspace: boolean;
}

export interface WorkspaceSnapshotDataResult {
  spaces: unknown[];
  folders: unknown[];
  lists: unknown[];
  tasks: unknown[];
  statuses: unknown[];
  customFields: unknown[];
  notifications: unknown[];
  docs: unknown[];
  goals: unknown[];
  forms: unknown[];
  dashboards: unknown[];
  recentComments: unknown[];
  recurringSeries?: unknown[];
}

export interface RecordActivityInput {
  workspaceId: string;
  actorId: string;
  action: string;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  session?: ClientSession;
}

export interface CreateNotificationInput {
  workspaceId: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
  session?: ClientSession;
}

export interface MarkInvitationNotificationsReadInput {
  userId: string;
  invitationId: string;
  session?: ClientSession;
}

export interface CleanupMemberFromSpacesInput {
  workspaceId: string;
  userId: string;
  session?: ClientSession;
}

export interface CleanupWorkspaceResourcesInput {
  workspaceId: string;
  session?: ClientSession;
}

export interface WorkspaceHooks {
  bootstrapWorkspaceDefaults: (
    input: BootstrapWorkspaceDefaultsInput
  ) => Promise<BootstrapWorkspaceDefaultsResult>;
  getWorkspaceSnapshotData: (
    input: WorkspaceSnapshotDataInput
  ) => Promise<WorkspaceSnapshotDataResult>;
  recordActivity: (input: RecordActivityInput) => Promise<void>;
  createNotification: (input: CreateNotificationInput) => Promise<void>;
  markInvitationNotificationsRead: (
    input: MarkInvitationNotificationsReadInput
  ) => Promise<void>;
  cleanupMemberFromSpaces: (
    input: CleanupMemberFromSpacesInput
  ) => Promise<void>;
  cleanupWorkspaceResources: (
    input: CleanupWorkspaceResourcesInput
  ) => Promise<void>;
}

const defaultHooks: WorkspaceHooks = {
  async bootstrapWorkspaceDefaults() {
    return {
      defaultStatusIds: [],
    };
  },
  async getWorkspaceSnapshotData() {
    return {
      spaces: [],
      folders: [],
      lists: [],
      tasks: [],
      statuses: [],
      customFields: [],
      notifications: [],
      docs: [],
      goals: [],
      forms: [],
      dashboards: [],
      recentComments: [],
      recurringSeries: [],
    };
  },
  async recordActivity() {
    // No-op until M3 activity-logs module registers its implementation
  },
  async createNotification() {
    // No-op until M3 notifications module registers its implementation
  },
  async markInvitationNotificationsRead() {
    // No-op until M3 notifications module registers its implementation
  },
  async cleanupMemberFromSpaces() {
    // No-op until M3 spaces module registers its implementation
  },
  async cleanupWorkspaceResources() {
    // No-op until M3 resource modules register their implementations
  },
};

let activeHooks: WorkspaceHooks = { ...defaultHooks };

export function registerWorkspaceHooks(
  partialHooks: Partial<WorkspaceHooks>
): void {
  activeHooks = {
    ...activeHooks,
    ...partialHooks,
  };
}

export function getWorkspaceHooks(): WorkspaceHooks {
  return activeHooks;
}

export function resetWorkspaceHooks(): void {
  activeHooks = { ...defaultHooks };
}
