import { apiClient, buildQueryString } from "@/lib/api-client";
import type {
  CustomPermissionOverrides,
  Role,
  User,
  Workspace,
  WorkspaceMember,
} from "@/types";
import type {
  InvitationPreview,
  PendingUserInvitation,
  WorkspaceInvitation,
} from "@/types/workspace";

export interface AcceptInvitationApiPayload {
  token?: string;
  invitationId?: string;
  name?: string;
  password?: string;
}

export interface AcceptInvitationResponse {
  user: User;
  workspace: Workspace;
  membership: WorkspaceMember;
  csrfToken?: string;
}

export interface DeclineInvitationApiPayload {
  token?: string;
  invitationId?: string;
}

export interface CreateWorkspaceInvitationPayload {
  email: string;
  role: Exclude<Role, "OWNER">;
  teamIds?: string[];
  customTagId?: string | null;
  customPermissions?: CustomPermissionOverrides;
}

export async function previewInvitation(
  token: string
): Promise<InvitationPreview> {
  return apiClient.get<InvitationPreview>(
    `/invitations/preview${buildQueryString({ token: token.trim() })}`,
    {
      skipRefresh: true,
      skipSessionExpiredHandler: true,
    }
  );
}

export async function listPendingInvitations(): Promise<
  PendingUserInvitation[]
> {
  const data = await apiClient.get<{ invitations: PendingUserInvitation[] }>(
    "/invitations/pending"
  );
  return data.invitations;
}

export async function acceptInvitation(
  payload: AcceptInvitationApiPayload
): Promise<AcceptInvitationResponse> {
  const body: Record<string, string> = {};
  if (payload.token?.trim()) body.token = payload.token.trim();
  if (payload.invitationId?.trim()) {
    body.invitationId = payload.invitationId.trim();
  }
  if (payload.name?.trim()) body.name = payload.name.trim();
  if (payload.password) body.password = payload.password;

  const data = await apiClient.post<AcceptInvitationResponse>(
    "/invitations/accept",
    body,
    {
      skipSessionExpiredHandler: true,
    }
  );

  if (data.csrfToken) {
    apiClient.setCsrfToken(data.csrfToken);
  }
  apiClient.resetSessionExpiredFlag();
  return data;
}

export async function declineInvitation(
  payload: DeclineInvitationApiPayload
): Promise<void> {
  const body: Record<string, string> = {};
  if (payload.token?.trim()) body.token = payload.token.trim();
  if (payload.invitationId?.trim()) {
    body.invitationId = payload.invitationId.trim();
  }

  await apiClient.post<null>("/invitations/decline", body, {
    skipSessionExpiredHandler: true,
  });
}

export async function listWorkspaceInvitations(
  workspaceId: string
): Promise<WorkspaceInvitation[]> {
  const data = await apiClient.get<{ invitations: WorkspaceInvitation[] }>(
    `/workspaces/${workspaceId}/invitations`
  );
  return data.invitations;
}

export async function createWorkspaceInvitation(
  workspaceId: string,
  payload: CreateWorkspaceInvitationPayload
): Promise<WorkspaceInvitation> {
  const body: {
    email: string;
    role: Exclude<Role, "OWNER">;
    teamIds?: string[];
    customTagId?: string | null;
    customPermissions?: CustomPermissionOverrides;
  } = {
    email: payload.email.trim().toLowerCase(),
    role: payload.role,
  };
  if (payload.teamIds !== undefined) {
    body.teamIds = payload.teamIds;
  }
  if (payload.customTagId !== undefined) {
    body.customTagId = payload.customTagId;
  }
  if (payload.customPermissions !== undefined) {
    body.customPermissions = payload.customPermissions;
  }

  const data = await apiClient.post<{ invitation: WorkspaceInvitation }>(
    `/workspaces/${workspaceId}/invitations`,
    body
  );
  return data.invitation;
}

export async function resendWorkspaceInvitation(
  workspaceId: string,
  invitationId: string
): Promise<WorkspaceInvitation> {
  const data = await apiClient.post<{ invitation: WorkspaceInvitation }>(
    `/workspaces/${workspaceId}/invitations/${invitationId}/resend`
  );
  return data.invitation;
}

export async function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string
): Promise<void> {
  await apiClient.delete<null>(
    `/workspaces/${workspaceId}/invitations/${invitationId}`
  );
}
