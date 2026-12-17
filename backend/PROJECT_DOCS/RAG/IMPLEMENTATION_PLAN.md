# PulseFlow RAG Implementation Status & Roadmap

## Phase Status Overview

| Phase | Name | Status | Implemented / Scope |
|---|---|---|---|
| **Phase 0 / 1** | Documentation, Env Config & Foundation | **Completed** | Audited codebase, updated `.env` & `.env.example` (Atlas + Gemini), added Zod env validation in `src/config/env.ts`, authored `PROJECT_DOCS/RAG/*` |
| **Phase 2** | RAG Ingestion Pipeline & CLI | **Completed** | Implemented `cleanTextForRag`, document-aware `splitTextIntoChunks`, `EmbeddingService` (`gemini-embedding-001` @ 768 dims with MRL normalization & retries), staging-safe `RagVectorRepository` (`ai_knowledge_chunks`), `RagIngestionService`, and `npm run rag:ingest` CLI |
| **Phase 3 / 4** | Hybrid Retrieval & Gemini Response Generation | **Completed** | Implemented intent routing (`STRUCTURED`, `RAG`, `HYBRID`), authorized `RagStructuredQueryService`, Atlas `$vectorSearch` + live Stage-2 ACL verification, and `GeminiService` (`gemini-2.5-flash`) |
| **Phase 5 / 6** | Auth-Aware Security & Chat API | **Completed** | Implemented isolated Guest (`POST /api/v1/ai/guest/chat`) & Workspace (`POST /api/v1/workspaces/:workspaceId/ai/chat`) routes with ephemeral session history (no DB persistence of prompts/responses) and `aiRateLimiter` |
| **Phase 7** | Global Draggable Frontend Chatbot | **Completed** | Implemented `GlobalAiChatbot` in `AppProviders` with viewport-clamped mouse/touch drag, guest guide mode, workspace RAG mode, ephemeral session history, and clickable citations |
| **Phase 8** | Verification & Security QA | **Completed / Ongoing Expansion** | Backend unit, ingestion integration, and security/RBAC Vitest suites plus frontend component checks; expand live `domainEventBus` auto-sync hooks next |
| **Future** | Real-Time Incremental `domainEventBus` Sync | Planned | Subscribe `ragIngestionService.syncSourceItem` & `purgeSource` to Task/Document/Comment lifecycle events |

---

## Atlas Vector Search Index Setup (`rag_vector_index`)

Standard Mongoose indexes do **not** create MongoDB Atlas Vector Search indexes automatically. Create the following Search Index in MongoDB Atlas on database `pulseflow`, collection `ai_knowledge_chunks` (see `buildAtlasVectorIndexDefinition()` in `src/rag/schemas/rag-chunk.schema.ts`):

```json
{
  "name": "rag_vector_index",
  "type": "vectorSearch",
  "definition": {
    "fields": [
      {
        "type": "vector",
        "path": "embedding",
        "numDimensions": 768,
        "similarity": "cosine"
      },
      { "type": "filter", "path": "workspaceId" },
      { "type": "filter", "path": "sourceType" },
      { "type": "filter", "path": "visibility" },
      { "type": "filter", "path": "isArchived" },
      { "type": "filter", "path": "spaceId" }
    ]
  }
}
```
