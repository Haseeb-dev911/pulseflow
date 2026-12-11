import { apiClient, buildQueryString } from "@/lib/api-client";

export interface ChatParticipant {
  id: string;
  name: string;
  email: string;
  title?: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
}

export interface ChatRoom {
  id: string;
  workspaceId: string;
  type: "DIRECT";
  participantIds: string[];
  participants: ChatParticipant[];
  lastMessageText: string;
  lastMessageAt?: string;
  lastMessageSenderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  workspaceId: string;
  roomId: string;
  senderId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export async function listChatRooms(workspaceId: string): Promise<ChatRoom[]> {
  const data = await apiClient.get<{ rooms: ChatRoom[] }>(
    `/workspaces/${workspaceId}/chat/rooms`
  );
  return data.rooms;
}

export async function createOrGetDirectRoom(
  workspaceId: string,
  targetUserId: string
): Promise<ChatRoom> {
  const data = await apiClient.post<{ room: ChatRoom }>(
    `/workspaces/${workspaceId}/chat/rooms/direct`,
    { targetUserId }
  );
  return data.room;
}

export async function listChatMessages(
  workspaceId: string,
  roomId: string,
  limit = 100
): Promise<ChatMessage[]> {
  const qs = buildQueryString({ limit });
  const data = await apiClient.get<{ messages: ChatMessage[] }>(
    `/workspaces/${workspaceId}/chat/rooms/${roomId}/messages${qs}`
  );
  return data.messages;
}

export async function sendChatMessage(
  workspaceId: string,
  roomId: string,
  content: string
): Promise<{ message: ChatMessage; room: ChatRoom }> {
  return apiClient.post<{ message: ChatMessage; room: ChatRoom }>(
    `/workspaces/${workspaceId}/chat/rooms/${roomId}/messages`,
    { content: content.trim() }
  );
}
