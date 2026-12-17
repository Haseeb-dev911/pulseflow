export type AiSourceType =
  | "DOCUMENT"
  | "TASK"
  | "TASK_COMMENT"
  | "DOC_COMMENT"
  | "GOAL"
  | "SPACE"
  | "WHITEBOARD";

export type AiQueryMode = "RAG" | "STRUCTURED" | "HYBRID" | "GUEST";

export interface AiCitation {
  index: number;
  sourceType: AiSourceType;
  sourceId: string;
  title: string;
  snippet: string;
  score: number;
  spaceId?: string;
  href?: string;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: AiQueryMode;
  citations?: AiCitation[];
  requiresLoginHint?: boolean;
  createdAt: string;
}

export interface AiConversationSummary {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiConversationDetail extends AiConversationSummary {
  messages: Array<{
    role: "user" | "assistant";
    content: string;
    mode?: AiQueryMode;
    citations?: AiCitation[];
    createdAt: string;
  }>;
}

export interface GuestChatResponse {
  answer: string;
  mode: "GUEST";
  model: string;
  requiresLoginHint?: boolean;
}

export interface WorkspaceChatResponse {
  conversationId: string;
  answer: string;
  mode: Exclude<AiQueryMode, "GUEST">;
  citations: AiCitation[];
  model: string;
}
