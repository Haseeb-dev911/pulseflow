# PulseFlow Knowledge Data Sources & Ingestion Strategy

## 1. Candidate Knowledge Sources

### Tier 1 — High-Value Narrative Sources & Approved Product Documentation
0. **Approved Public PulseFlow Documentation (`PRODUCT_DOC` via `doc-manifest.ts`):**
   - **Controlled Classification:** Explicit allowlist of 9 user-facing feature & product guides (`PUBLIC_PRODUCT`) under `backend/PROJECT_DOCS/` and `frontend/PROJECT_DOCS/`. Internal engineering/security/schema/RAG/deployment docs and secrets (`.env`, source code, `INTERNAL_ENGINEERING`) are strictly excluded and sanitized.
   - **Chunking & Sync:** Heading-aware Markdown chunking preserving fenced code blocks and lists; stored under `workspaceId = 000000000000000000000001` with `visibility = "PUBLIC_PRODUCT"`; supports full staging rebuild and hash-based incremental sync (`--docs-incremental`).
1. **Documents (`DocumentModel` / `documents`)**
   - **Fields extracted:** `title`, `excerpt`, stripped plain text of `content` (Tiptap HTML/JSON/Markdown), `tags`, `spaceId`.
   - **Why:** Longest-form knowledge (specs, meeting notes, SOPs, RFCs).
2. **Tasks (`TaskModel` / `tasks`) & Subtasks (`SubtaskModel` / `subtasks`)**
   - **Fields extracted:** `key`, `title`, `description`, `tags`, `priority`, checklist titles (`checklists[].title`), and associated `Subtask.title` items rolled into structured task context.
   - **Why:** Core unit of project execution and technical requirements.
3. **Task Comments (`CommentModel` / `comments`) & Doc Comments (`DocumentCommentModel` / `document_comments`)**
   - **Fields extracted:** `body` (plus optional `quote` on document comments), prefixed with parent task `key`/`title` or document `title`.
   - **Why:** Discussions often hold rationale, blocker explanations, and final decisions omitted from descriptions.
4. **Goals & Key Results (`GoalModel` / `goals`)**
   - **Fields extracted:** `title`, `description`, `status`, `progressPercent`, and `keyResults[].title` / target summary.
   - **Why:** Strategic OKR context explaining *why* projects exist.

### Tier 2 — Secondary / Optional Sources (Later Sub-Phases)
5. **Spaces, Folders, Lists (`SpaceModel`, `FolderModel`, `ListModel`):** Concise structural summaries (`name`, `description`) so the assistant recognizes project boundaries.
6. **Whiteboards (`WhiteboardModel` + whiteboard text objects):** `title`, `description`, and sticky-note/text-block content if `WhiteboardObject` text extraction is added.

### Explicitly Excluded From Vector RAG Indexing
- **Users / Auth Tokens / Passwords / Invitations:** Security-critical PII; lookup via authorized membership APIs only.
- **Direct Chat (`ChatRoomModel`, `ChatMessageModel`):** Strictly 1:1 private messages; cross-exposing DMs is high risk.
- **Public Form Submissions (`FormSubmissionModel`):** Can include external `submitterEmail` and unvetted external text (prompt-injection risk!).
- **Document Version History (`DocumentVersionModel`) & Archived Entities (`isArchived: true`):** Prevents outdated/deleted content from polluting answers.
- **Raw Analytics / Time Entries (`TimeEntryModel`, `DashboardModel`):** Quantitative time/KPI data should be queried directly via structured services.

---

## 2. Metadata Attached to Each Chunk

Every chunk stores compact, queryable metadata (avoiding bloated nested arrays):

| Field | Type | Purpose |
|---|---|---|
| `workspaceId` | `ObjectId` | Mandatory Atlas `$vectorSearch` pre-filter |
| `sourceType` | enum string | Distinguishes `TASK`, `DOCUMENT`, `TASK_COMMENT`, `DOC_COMMENT`, `GOAL`, etc. |
| `sourceId` | `ObjectId` | Canonical record ID used for live ACL verification and UI deep-links |
| `parentSourceId` | `ObjectId?` | Parent Task/Doc ID so comments inherit live parent visibility |
| `spaceId` | `ObjectId \| null` | Enables fast space-level narrowing and pre-filtering |
| `visibility` | string | Mirror of `WORKSPACE` / `PRIVATE` / `TEAM` (verified against source at retrieval!) |
| `isArchived` | boolean | Allows Atlas pre-filter `{ isArchived: false }` |
| `sourceUpdatedAt` | Date | Helps detect stale chunks & weight recency |

---

## 3. Synchronization, Updates & Deletion Strategy

PulseFlow services already emit lifecycle events on `domainEventBus` (`backend/src/modules/automations/events/domain-event-bus.ts`). Planned synchronization follows a **dual-path reliability model**:

1. **Event-Driven Incremental Sync (Near Real-Time — Planned):**
   - Subscribe RAG ingestion handlers to domain events (e.g., task created/updated/deleted/archived, comment created, document updated/archived/deleted, goal updated).
   - Compute `contentHash` per generated chunk; only call Gemini Embeddings API (`EmbeddingService`) for chunks whose hash changed.
   - Replace/prune trailing chunks if an edited document becomes shorter than before.
2. **Deletion & Archival Purge (Immediate Priority):**
   - When a task, document, comment, or goal is deleted or `isArchived` flips to `true`, immediately delete matching chunks from `ai_knowledge_chunks` by `{ workspaceId, sourceId }` (and `parentSourceId` for child comments).
   - Register workspace cleanup in `workspace-hooks.port.ts` (`cleanupWorkspaceRagChunks` — planned) when a workspace is deleted.
3. **Periodic / Manual Backfill Reconciler (Planned):**
   - CLI/background backfill script (`scripts/`) or admin trigger to index pre-existing workspace content cleanly with rate-limit throttling toward the Gemini API.
