import type { CustomPermissionOverrides, Role } from "../../shared/constants/rbac.js";

/**
 * Supported PulseFlow source entity types ingested for RAG indexing.
 * Private 1:1 chats, document version history, and public form submissions
 * are intentionally excluded.
 */
export const RAG_SOURCE_TYPES = [
  "DOCUMENT",
  "TASK",
  "TASK_COMMENT",
  "DOC_COMMENT",
  "GOAL",
  "SPACE",
  "WHITEBOARD",
] as const;

export type RagSourceType = (typeof RAG_SOURCE_TYPES)[number];

export const RAG_VISIBILITIES = ["WORKSPACE", "PRIVATE", "TEAM"] as const;
export type RagVisibility = (typeof RAG_VISIBILITIES)[number];

export type RagQueryMode = "RAG" | "STRUCTURED" | "HYBRID" | "GUEST";

/**
 * Authoritative caller identity & permissions derived solely from middleware
 * (`authenticate`, `workspaceContext`, `req.membership`) — never from client payloads or LLM output.
 */
export interface RagAclContext {
  workspaceId: string;
  userId: string;
  role: Role;
  customPermissions?: CustomPermissionOverrides | null;
}

export interface RagChunkMetadata {
  workspaceId: string;
  sourceType: RagSourceType;
  sourceId: string;
  parentSourceId?: string | null;
  spaceId?: string | null;
  visibility: RagVisibility;
  isArchived: boolean;
  chunkIndex: number;
  title: string;
  sourceCreatedAt?: string;
  sourceUpdatedAt: string;
  ingestedAt?: string;
}

export interface RagVectorRecordInput extends RagChunkMetadata {
  content: string;
  contentHash: string;
  embedding: number[];
  embeddingModel: string;
  ingestionRunId?: string;
}

export interface RagRetrievedChunk extends RagChunkMetadata {
  id: string;
  content: string;
  score: number;
}

export interface RagCitation {
  index: number;
  sourceType: RagSourceType;
  sourceId: string;
  title: string;
  snippet: string;
  score: number;
  spaceId?: string;
  href?: string;
}

export interface RagQueryScope {
  spaceId?: string;
  sourceTypes?: RagSourceType[];
}

export interface RagConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface RagChatRequest {
  message: string;
  conversationId?: string;
  scope?: RagQueryScope;
}

export interface RagGuestChatRequest {
  message: string;
  history?: RagConversationTurn[];
}

export interface RagTokenUsage {
  promptTokens?: number;
  candidatesTokens?: number;
  totalTokens?: number;
}

export interface RagChatResponse {
  conversationId: string;
  answer: string;
  mode: RagQueryMode;
  citations: RagCitation[];
  model: string;
  usage?: RagTokenUsage;
}

export interface RagGuestChatResponse {
  answer: string;
  mode: "GUEST";
  model: string;
  requiresLoginHint?: boolean;
  usage?: RagTokenUsage;
}

export interface RagIngestionSummary {
  runId: string;
  collectionName: string;
  totalSourceRecords: number;
  eligibleRecords: number;
  skippedRecords: number;
  failedRecords: number;
  totalChunksGenerated: number;
  totalEmbeddingsGenerated: number;
  durationMs: number;
  bySourceType: Record<
    RagSourceType,
    { records: number; chunks: number; skipped: number; failed: number }
  >;
}

export interface AtlasVectorIndexStatus {
  databaseName: string;
  collectionName: string;
  indexName: string;
  exists: boolean;
  ready: boolean;
  status: string;
  supportsSearchIndexCheck: boolean;
  expectedDimensions: number;
}
