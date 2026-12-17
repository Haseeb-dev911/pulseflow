export type AiSourceType =
  | "DOCUMENT"
  | "TASK"
  | "TASK_COMMENT"
  | "DOC_COMMENT"
  | "GOAL"
  | "SPACE"
  | "WHITEBOARD"
  | "PRODUCT_DOC";

export type AiQueryMode = "RAG" | "STRUCTURED" | "HYBRID" | "GUEST" | "GUARDRAIL";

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
  guardrailBlocked?: boolean;
  createdAt: string;
}

export interface GuestChatResponse {
  answer: string;
  mode: "GUEST" | "GUARDRAIL";
  citations?: AiCitation[];
  model: string;
  requiresLoginHint?: boolean;
  guardrailBlocked?: boolean;
}

export interface WorkspaceChatResponse {
  answer: string;
  mode: Exclude<AiQueryMode, "GUEST">;
  citations: AiCitation[];
  model: string;
  guardrailBlocked?: boolean;
}

export interface WorkspaceWorkloadSummary {
  workspaceId: string;
  timezone: string;
  dueTodayCount: number;
  overdueCount: number;
  pendingCount: number;
  inProgressCount: number;
  urgentCount: number;
  blockedCount: number;
  canViewTasks: boolean;
}
