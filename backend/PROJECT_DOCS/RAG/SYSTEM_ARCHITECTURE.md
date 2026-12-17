# PulseFlow RAG System Architecture

> **Status:** Architectural Blueprint (`Prepared / Runtime Chat Planned`). PulseFlow uses **Google Gemini** exclusively for both embeddings and text generation, and **MongoDB Atlas** exclusively for operational storage and Vector Search.

## 1. High-Level Architecture

PulseFlow's RAG system fits directly inside the existing **Express 5 modular monolith** (`backend/src/`) using the existing MongoDB Atlas cluster—no microservices, local MongoDB fallback, or separate vector database are introduced.

```text
+---------------------------------------------------------------------------+
|                          Frontend (Next.js App)                           |
|  - Existing HTTP client: frontend/src/lib/api-client.ts                   |
|    (credentials: include, X-CSRF-Token header, 401 refresh rotation)      |
|  - Planned UI: Workspace AI Assistant Drawer / Panel                      |
+------------------------------------+--------------------------------------+
                                     | HTTPS JSON (or SSE planned later)
                                     v
+---------------------------------------------------------------------------+
|                     Backend API Gateway (app.ts / v1)                     |
|  requestId -> pino HTTP logger -> helmet -> cors -> cookieParser          |
|  -> express.json(2mb) -> sanitizeRequest -> globalRateLimiter             |
|  -> csrfProtection -> /api/v1/workspaces/:workspaceId/ai/* [Planned]      |
+------------------------------------+--------------------------------------+
                                     |
        authenticate -> workspaceContext -> requirePermission(...) -> validate
                                     |
                                     v
+---------------------------------------------------------------------------+
|                        RAG Orchestrator (src/rag/)                        |
|                                                                           |
|   +-------------------------- Query Router --------------------------+   |
|   | Classifies user intent into:                                     |   |
|   | 1) Semantic Knowledge Query  -> Vector Retrieval + RBAC Filter   |   |
|   | 2) Structured Live Query     -> Existing Authorized Services     |   |
|   | 3) Hybrid Query              -> Both Signals Combined            |   |
|   +-------------------+------------------------------+---------------+   |
|                       |                              |                   |
|                       v                              v                   |
|        +-----------------------------+   +---------------------------+    |
|        |   RAG Retrieval Pipeline    |   | Existing Domain Services  |    |
|        | - Gemini Embedding (query)  |   | - taskService             |    |
|        | - Atlas $vectorSearch       |   | - goalService             |    |
|        |   (pre-filtered workspaceId)|   | - documentService         |    |
|        | - Post-filter ACLs (Mongo)  |   | - spaceService            |    |
|        +--------------+--------------+   +-------------+-------------+    |
|                       |                                |                  |
|                       +---------------+----------------+                  |
|                                       v                                   |
|                       +-------------------------------+                   |
|                       |  Grounded Prompt Builder      |                   |
|                       |  (src/rag/prompts/)           |                   |
|                       +---------------+---------------+                   |
|                                       |                                   |
|                                       v                                   |
|                       +-------------------------------+                   |
|                       |  Google Gemini Service        |                   |
|                       |  (GEMINI_API_KEY + model)     |                   |
|                       +-------------------------------+                   |
+---------------------------------------------------------------------------+
                                     ^
                                     | Async Ingestion (domainEventBus + jobs)
+------------------------------------+--------------------------------------+
|  PulseFlow Services (Task, Doc, Comment, Goal, Whiteboard)                |
|  emit domain events -> RAG Ingestion Pipeline -> Gemini Embeddings ->       |
|  MongoDB Atlas (`ai_knowledge_chunks` + Atlas Vector Search index)         |
+---------------------------------------------------------------------------+
```

---

## 2. Frontend-to-Backend Communication

As implemented in `frontend/src/lib/api-client.ts`:
- Base URL defaults to `NEXT_PUBLIC_API_URL` (`http://localhost:5000/api/v1`).
- Every request sends HTTP-only cookies (`credentials: "include"`).
- Mutating requests (`POST`, `PATCH`, `DELETE`) attach `X-CSRF-Token` matching the `pf_csrf_token` cookie (`csrfProtection` in `backend/src/middleware/csrf.ts`).
- `401` responses trigger single-flight token refresh via `/auth/refresh` automatically.

Future AI endpoints will follow this exact client contract—no separate auth tokens, custom headers, or alternate API gateway are needed.

---

## 3. External & Atlas Integrations

### A. Google Gemini Embeddings (`EmbeddingService`)
- **Env configuration:** `GEMINI_API_KEY`, `GEMINI_EMBEDDING_MODEL` (default `gemini-embedding-001`), `GEMINI_EMBEDDING_DIMENSIONS` (default `768`; supported MRL range `128–3072`, Google-recommended `768`, `1536`, `3072`), validated in `backend/src/config/env.ts`.
- **Responsibility (`src/rag/services/embedding.service.ts`):**
  - Call Google Gemini Embeddings API (`embedContent` / `batchEmbedContents`) using `taskType` hints (`RETRIEVAL_DOCUMENT` during indexing, `RETRIEVAL_QUERY` at query time) and `outputDimensionality`.
  - Validate every returned vector matches `GEMINI_EMBEDDING_DIMENSIONS`, and L2-normalize truncated MRL vectors (`< 3072` dims) before cosine similarity storage/search.

### B. MongoDB Atlas Vector Search (`RagVectorRepository`)
- **Env configuration:** Uses the required MongoDB Atlas `MONGODB_URI` connection via `backend/src/config/db.ts` (local MongoDB URIs are disabled/commented out), plus `ATLAS_VECTOR_INDEX_NAME` (`rag_vector_index`) and `RAG_VECTOR_COLLECTION` (`ai_knowledge_chunks`).
- **Responsibility (`src/rag/repositories/rag-vector.repository.ts`):**
  - Upsert chunk documents `{ workspaceId, sourceType, sourceId, chunkIndex, content, metadata, embedding }` into `ai_knowledge_chunks`.
  - Execute `$vectorSearch` aggregation pre-filtered by `workspaceId`, `isArchived: false`, and coarse visibility metadata, followed by exact ACL verification against source collections.
  - Delete stale chunks when source entities are archived, deleted, or modified.

### C. Google Gemini Text Generation (`GeminiService` — Planned Runtime)
- **Env configuration:** Uses the same `GEMINI_API_KEY`, plus configurable `GEMINI_MODEL` (default `gemini-2.5-flash`).
- **Responsibility (`src/rag/services/gemini.service.ts`):**
  - Receive the system grounding prompt, retrieved context snippets (with source IDs/titles), and conversation turns.
  - Produce concise, cited answers grounded **only** in the supplied workspace context and authorized structured query outputs.
  - Never issue raw DB queries, fabricate tasks/dates, or inspect cross-workspace data.

---

## 4. Component Responsibilities (`backend/src/rag/`)

| Folder | Planned Responsibility |
|---|---|
| `routes/` | Express 5 router mounting `authenticate`, `workspaceContext`, `requirePermission`, and `validate` |
| `controllers/` | Thin HTTP request/response adapters using `getValidatedBody`/`Params`/`Query` and `sendSuccess` |
| `services/` | Query routing, ingestion orchestration, Gemini embedding client (`EmbeddingService`), Gemini chat client (`GeminiService`), ACL-safe retrieval |
| `repositories/` | MongoDB persistence for `ai_knowledge_chunks` (`$vectorSearch` aggregation, upserts, cascading deletes) |
| `schemas/` | Mongoose schema blueprint and Zod request/response validation schemas |
| `types/` | Strict TypeScript contracts (zero `any`) for sources, chunks, ACL context, citations, and chat turns |
| `utils/` | HTML/Markdown/rich-text stripping, token-safe chunking with overlap, deterministic content hashing |
| `prompts/` | System instructions, grounding rules, and structured context formatting templates |

---

## 5. RAG vs. Structured Database Queries

Vector search retrieves **unstructured semantic text** poorly suited to exact filters or math, while MongoDB queries provide **exact real-time truth**.

| Question Pattern | Execution Path | Why |
|---|---|---|
| *"How many urgent tasks are open?"* | Existing `TaskModel` / `taskService` query | Top-K vector chunks cannot count all records accurately |
| *"What tasks are assigned to me this week?"* | Existing `taskService` (filtered by `assigneeIds`, `dueDate`) | Exact field match & live status required |
| *"What is our goal completion rate?"* | Existing `goalService` | Live computed `progressPercent` on `Goal` |
| *"What did we decide about caching in the architecture doc?"* | RAG Vector Search over `Document` + `Comment` chunks | Semantic meaning & passage retrieval |
| *"Summarize risks mentioned in Q3 project tasks and comments"* | Hybrid: structured task list + RAG over descriptions/comments | Combines live task metadata with narrative text |
