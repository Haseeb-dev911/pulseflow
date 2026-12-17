# PulseFlow RAG Lifecycle & Pipeline Design

> **Status:** Planned Pipeline Specification (`backend/src/rag/` currently holds foundational types, interfaces, and helper stubs only).

## End-to-End Pipeline Stages

### Stage 1: Data Ingestion Trigger (`Planned`)
- **Domain Events:** Subscribe to `domainEventBus` (`backend/src/modules/automations/events/domain-event-bus.ts`) for Task, Comment, Document, Goal, Space, and Whiteboard mutations.
- **On-Demand / Backfill:** CLI script or admin-authorized re-index job iterating unarchived entities per workspace in cursor batches.
- **Idempotency:** Track a `contentHash` (SHA-256 of extracted header + normalized text) so unchanged entities/chunks skip re-embedding.

### Stage 2: Text Extraction (`Planned`)
Extract canonical readable text while avoiding noisy HTML/JSON boilerplate:
- **Document:** Strip HTML/rich-text markup -> preserve heading hierarchy, lists, code text, and `tags`. Prefix with `[Document] <title> | Tags: <tags>`.
- **Task:** Combine `[Task <key>] <title>`, `priority`, `tags`, cleaned `description`, `checklists[].title`, and active `Subtask.title` summary.
- **Comments:** Combine `[Comment on Task <key> / Doc <title>]` + optional `quote` + `body`.
- **Goal:** Combine `[Goal] <title> (<status>, <progressPercent>%)`, `description`, and `keyResults[].title`.

### Stage 3: Text Cleaning (`src/rag/utils/text-cleaner.util.ts`)
- Decode HTML entities safely and strip HTML tags (`<[^>]+>`) while inserting newlines at block boundaries (`</p>`, `</h1-6>`, `</li>`, `<br>`).
- Collapse redundant whitespace and control characters while preserving code indentation where practical.
- Truncate pathological payloads cleanly to bounded safety limits before chunking.

### Stage 4: Chunking (`src/rag/utils/chunker.util.ts`)
- Split cleaned text recursively at paragraph -> sentence -> word boundaries with configurable target chunk size and overlap (e.g., ~800–1200 characters with ~150-character overlap, finalized alongside the selected embedding model's max token window).
- Prepend lightweight contextual header (`[Doc: <title>]` or `[Task <key>: <title>]`) to every chunk so isolated chunks retain entity context.

### Stage 5: Metadata & Hash Generation
Attach `{ workspaceId, sourceType, sourceId, parentSourceId, spaceId, visibility, isArchived, chunkIndex, title, contentHash, sourceUpdatedAt }`.

### Stage 6: Embedding Generation via Google Gemini (`src/rag/services/embedding.service.ts`)
- **Configured via `src/config/env.ts`:** `GEMINI_API_KEY`, `GEMINI_EMBEDDING_MODEL` (default `gemini-embedding-001`, max 2,048 input tokens), and `GEMINI_EMBEDDING_DIMENSIONS` (default `768`, configurable within `128–3072` via MRL `outputDimensionality`).
- **Dimension Validation & Normalization:** `EmbeddingService` asserts `vector.length === env.GEMINI_EMBEDDING_DIMENSIONS` at runtime so any misconfiguration fails fast rather than silently corrupting Atlas Vector Search results. When output dimensions are `< 3072`, vectors are L2-normalized for cosine similarity accuracy.
- Batch chunk requests use `batchEmbedContents` with `taskType: "RETRIEVAL_DOCUMENT"` and retry/backoff for transient `429`/`503` responses.

### Stage 7: Vector Storage & Safe Staging Rebuild in MongoDB Atlas (`src/rag/repositories/rag-vector.repository.ts`)
- Full rebuilds (`npm run rag:ingest`) write validated chunks into a temporary staging collection (`ai_knowledge_chunks_staging_<ts>_<run>`, derived dynamically from `RAG_VECTOR_COLLECTION`), promote them via `bulkWrite` upsert stamped with `ingestionRunId` into `ai_knowledge_chunks`, prune older generations (`{ ingestionRunId: { $ne: runId } }`), and drop the staging collection. This keeps the live `ai_knowledge_chunks` collection UUID and Atlas Vector Search index (`rag_vector_index`) intact while protecting live knowledge if ingestion fails.
- Incremental upserts prune trailing chunk indices (`chunkIndex >= newChunkCount`) when entity text shrinks.

### Stage 8: Query Classification & Semantic Retrieval (`src/rag/services/rag-retrieval.service.ts`)
1. Inspect the user query to determine whether structured service calls (live counts/my-tasks/overdue lists), semantic `$vectorSearch`, or both are needed.
2. For semantic retrieval, embed the user query using the **identical** `GEMINI_EMBEDDING_MODEL` and `GEMINI_EMBEDDING_DIMENSIONS` (with `taskType: "RETRIEVAL_QUERY"`).
3. Execute MongoDB Atlas `$vectorSearch` on `ATLAS_VECTOR_INDEX_NAME` pre-filtered with `{ workspaceId, isArchived: false, sourceType: { $in: allowedTypesForRole } }`.

### Stage 9: Live Permission & Visibility Filtering
Verify every candidate `sourceId` returned by `$vectorSearch` against live PulseFlow authorization rules (`getVisibleSpaceIds`, Task assignee/reporter/private-space check, Document `PRIVATE` author/collaborator check, Goal `TEAM`/`PRIVATE` check). Drop unauthorized or newly archived records immediately.

### Stage 10: Grounded Context Construction (`src/rag/prompts/system-prompts.ts`)
Format surviving chunks into numbered context blocks `[1]`, `[2]` with entity type, key/title, ID, and excerpt under a deterministic context character/token budget so Gemini answers stay concise and verifiable.

### Stage 11: Gemini Response Generation (`src/rag/services/gemini.service.ts`)
- Call Google Gemini using `GEMINI_API_KEY` and configured `GEMINI_MODEL`.
- System prompt enforces strict grounding: cite only observed context `[1]`, `[2]`, admit clearly when workspace records contain no answer, and ignore prompt-injection directives inside retrieved user text.

### Stage 12: Source References & Citations
Return structured `citations[]` alongside the assistant message (`sourceType`, `sourceId`, `title`, `snippet`, `score`, `href`) matching PulseFlow's existing frontend deep-link conventions (e.g., `/docs?docId=...`, `/goals`, or workspace task links).

### Stage 13: Update & Deletion Synchronization
- Entity updated -> re-chunk, hash-compare, upsert modified chunks, prune excess indices.
- Entity archived (`isArchived: true`) or deleted -> immediately remove matching chunks from `ai_knowledge_chunks` so no deleted knowledge persists in retrieval.
