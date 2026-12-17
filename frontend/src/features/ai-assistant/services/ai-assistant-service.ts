import { apiClient, type PaginationMeta } from "@/lib/api-client";
import type {
  AiConversationDetail,
  AiConversationSummary,
  AiSourceType,
  GuestChatResponse,
  WorkspaceChatResponse,
} from "../types/ai-assistant.types";

export interface SendGuestMessagePayload {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

export interface SendWorkspaceMessagePayload {
  message: string;
  conversationId?: string;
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

export async function listAiConversations(
  workspaceId: string
): Promise<{ conversations: AiConversationSummary[]; meta?: PaginationMeta }> {
  const res = await apiClient.getWithMeta<AiConversationSummary[]>(
    `/workspaces/${workspaceId}/ai/conversations?limit=15`
  );
  return { conversations: res.data, meta: res.meta };
}

export async function getAiConversation(
  workspaceId: string,
  conversationId: string
): Promise<AiConversationDetail> {
  return apiClient.get<AiConversationDetail>(
    `/workspaces/${workspaceId}/ai/conversations/${conversationId}`
  );
}

export async function deleteAiConversation(
  workspaceId: string,
  conversationId: string
): Promise<void> {
  await apiClient.delete(
    `/workspaces/${workspaceId}/ai/conversations/${conversationId}`
  );
}
