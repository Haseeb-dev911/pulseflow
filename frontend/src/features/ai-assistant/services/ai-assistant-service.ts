import { apiClient } from "@/lib/api-client";
import type {
  AiSourceType,
  GuestChatResponse,
  WorkspaceChatResponse,
  WorkspaceWorkloadSummary,
} from "../types/ai-assistant.types";

export interface EphemeralChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface SendGuestMessagePayload {
  message: string;
  history?: EphemeralChatTurn[];
}

export interface SendWorkspaceMessagePayload {
  message: string;
  history?: EphemeralChatTurn[];
  scope?: {
    spaceId?: string;
    sourceTypes?: AiSourceType[];
  };
}

export async function sendGuestAiMessage(
  payload: SendGuestMessagePayload
): Promise<GuestChatResponse> {
  return apiClient.post<GuestChatResponse>("/ai/guest/chat", payload, {
    skipRefresh: true,
    skipSessionExpiredHandler: true,
  });
}

export async function sendWorkspaceAiMessage(
  workspaceId: string,
  payload: SendWorkspaceMessagePayload
): Promise<WorkspaceChatResponse> {
  return apiClient.post<WorkspaceChatResponse>(
    `/workspaces/${workspaceId}/ai/chat`,
    payload
  );
}

export async function fetchWorkspaceAiSummary(
  workspaceId: string
): Promise<WorkspaceWorkloadSummary> {
  return apiClient.get<WorkspaceWorkloadSummary>(
    `/workspaces/${workspaceId}/ai/summary`
  );
}
