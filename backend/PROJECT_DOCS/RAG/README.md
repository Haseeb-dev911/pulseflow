# PulseFlow RAG & AI Assistant Documentation

> **Status:** Implemented Core RAG System (`Active`) — Ingestion CLI (`npm run rag:ingest`), Guest & Workspace Chat APIs, and Global Frontend Draggable Assistant.
> **Module Location:** `backend/src/rag/` & `frontend/src/features/ai-assistant/`

## 1. Purpose & Scope

This directory documents the architecture, security model, data lifecycle, API design, and rollout status for the **PulseFlow AI Chatbot / Retrieval-Augmented Generation (RAG)** system.

The assistant answers general PulseFlow product questions for guests (from curated static knowledge only) and workspace-specific questions for authenticated members while strictly enforcing PulseFlow's **multi-tenancy**, **RBAC permissions**, and **private Space / Document / Goal visibility rules**.

### What Is Implemented
- Controlled Markdown documentation ingestion (`doc-manifest.ts` classifying 9 `PUBLIC_PRODUCT` docs vs excluded `INTERNAL_ENGINEERING` docs) and safe staging rebuild (`npm run rag:ingest`, plus incremental hash sync `--docs-incremental`) into `ai_knowledge_chunks`.
- Google Gemini `EmbeddingService` (`gemini-embedding-001` @ `768` dims) and `GeminiService` (`gemini-3.5-flash-lite`).
- Strict PulseFlow-only `RagGuardrailService` blocking off-topic requests, prompt-injection attempts, and secret exfiltration before DB/vector/LLM calls.
- Hybrid query router combining **timezone-aware authorized structured MongoDB queries** (including `TaskDependency` blockers and proactive `GET /api/v1/workspaces/:workspaceId/ai/summary` workload briefing) and **MongoDB Atlas Vector Search** (`rag_vector_index`) with two-stage ACL verification.
- Separate Guest (`POST /api/v1/ai/guest/chat`) and Workspace (`POST /api/v1/workspaces/:workspaceId/ai/chat`) APIs using ephemeral session conversation context (no MongoDB persistence of chatbot prompts or responses).
- Global draggable floating AI assistant (`GlobalAiChatbot`) with safe React Markdown rendering and proactive workload summary across all frontend routes.

### Future Enhancements
- Automatic incremental re-indexing via `domainEventBus` listeners on Task/Document/Comment updates.
- Server-Sent Events (SSE) token streaming if needed later.
- External AI transmission note: chatbot prompts and grounded snippets are sent to Google's Gemini API for generation and are governed by Google's Gemini API data-handling terms.

---

## 2. Implemented Technology Stack

| Component | Technology | Current Repo Status |
|---|---|---|
| **LLM / Response Generation** | Google Gemini API (`GEMINI_MODEL`) | Implemented in `GeminiService` (`gemini-2.5-flash` configurable in `env.ts`) |
| **Embedding Generation** | Google Gemini Embeddings (`GEMINI_EMBEDDING_MODEL`) | Implemented in `EmbeddingService` (`gemini-embedding-001` @ `768` dims configurable in `env.ts`) |
| **Vector Store & Retrieval** | MongoDB Atlas Vector Search (`ai_knowledge_chunks`) | Implemented in `RagVectorRepository`; requires `rag_vector_index` created in MongoDB Atlas UI/CLI |
| **Structured Data Queries** | Existing PulseFlow Services & Models | Implemented in `RagStructuredQueryService` (`TaskModel`, `SpaceModel`, `GoalModel`, `DocumentModel`) |
| **Backend Runtime** | Node.js ESM + TypeScript 6 + Express 5 + Zod | Active in `backend/` |
| **Frontend Assistant** | Next.js + React + Zustand + `apiClient` | Implemented in `GlobalAiChatbot` (`AppProviders`) |

---

## 3. Documentation Navigation

| Document | Focus Area |
|---|---|
| [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) | Product overview, implemented PulseFlow modules, and how the AI assistant helps users |
| [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) | End-to-end architecture, RAG vs structured query routing, Google Gemini, and MongoDB Atlas flows |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Existing MongoDB collections & relationships, `ai_knowledge_chunks` schema, and index strategy |
| [DATA_SOURCES.md](./DATA_SOURCES.md) | Knowledge sources, extraction fields, chunking targets, exclusions, and sync/deletion strategy |
| [RBAC_AND_PERMISSIONS.md](./RBAC_AND_PERMISSIONS.md) | Existing auth/CSRF/RBAC/visibility enforcement and multi-tenant isolation rules for AI |
| [RAG_PIPELINE.md](./RAG_PIPELINE.md) | Complete planned pipeline from ingestion & chunking to grounded citations & deletions |
| [AI_API_DESIGN.md](./AI_API_DESIGN.md) | Planned HTTP API contracts, validation, chat history, and error handling conventions |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Phased delivery roadmap separating completed preparation from future coding phases |

---

## 4. Key Architectural Guardrails

1. **Hybrid Query Routing (Do Not Force Everything Through Vector Search):** Quantitative and deterministic questions (*"How many tasks are overdue?"*, *"Which tasks are assigned to me?"*) must use authorized backend MongoDB services/repositories, never approximate vector chunks.
2. **No Unrestricted Database Access:** Gemini must never generate arbitrary MongoDB queries or bypass service-layer authorization. Any future tool calls must map to validated, permission-checked backend handlers.
3. **Zero Trust Toward Client or LLM IDs:** `userId`, `workspaceId`, and effective permissions always come from `authenticate`, `workspaceContext`, and `req.membership` on the server—never from request bodies or model output.
4. **Verify Model & Dimension Alignment:** Embedding model ID (`GEMINI_EMBEDDING_MODEL`, e.g., `gemini-embedding-001`), configured output dimensions (`GEMINI_EMBEDDING_DIMENSIONS`, e.g., `768`, `1536`, or `3072`), and the MongoDB Atlas Vector Search index (`numDimensions`) must match identically across `EmbeddingService`, `ai_knowledge_chunks`, and Atlas.
