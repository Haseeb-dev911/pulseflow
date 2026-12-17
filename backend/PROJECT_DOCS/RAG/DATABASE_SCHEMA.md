# PulseFlow Database Schema & RAG Data Model

## 1. Existing PulseFlow Collections (`backend/src/modules/`)

All existing entities live in MongoDB via Mongoose models and enforce tenant isolation with `workspaceId: ObjectId`.

### Core Entities Reviewed for RAG Suitability

| Model (`File`) | Key Fields Observed | Visibility / Archive Fields | RAG Suitability |
|---|---|---|---|
| `WorkspaceModel` (`workspaces/workspace.model.ts`) | `name`, `slug`, `description`, `plan`, `ownerId`, `isArchived` | `isArchived` | Context header only (structured query) |
| `WorkspaceMembershipModel` (`memberships/membership.model.ts`) | `workspaceId`, `userId`, `role`, `customTagId`, `customPermissions { grant, deny }`, `inviteStatus` | `inviteStatus` (`ACTIVE` / `PENDING` / `DEACTIVATED`) | Authorization lookup only (never indexed as public text) |
| `SpaceModel` (`spaces/space.model.ts`) | `workspaceId`, `name`, `description`, `isPrivate`, `memberIds`, `isArchived` | `isPrivate`, `memberIds`, `isArchived` | Metadata + space overview summary; drives visibility |
| `FolderModel` (`folders/folder.model.ts`) | `workspaceId`, `spaceId`, `name`, `description`, `isArchived` | `isArchived`, inherits `spaceId` visibility | Metadata / hierarchy context |
| `ListModel` (`lists/list.model.ts`) | `workspaceId`, `spaceId`, `folderId`, `name`, `description`, `isArchived` | `isArchived`, inherits `spaceId` visibility | Metadata / hierarchy context |
| `TaskModel` (`tasks/task.model.ts`, collection `tasks`) | `key`, `workspaceId`, `spaceId`, `folderId`, `listId`, `title`, `description`, `statusId`, `priority`, `assigneeIds`, `watcherIds`, `reporterId`, `tags`, `dueDate`, `startDate`, `checklists`, `isArchived` | `isArchived`, `spaceId` visibility + `assigneeIds`/`reporterId` override | **Primary RAG + Structured source** |
| `SubtaskModel` (`subtasks/subtask.model.ts`, collection `subtasks`) | `workspaceId`, `taskId`, `parentSubtaskId`, `title`, `completed`, `assigneeId`, `dueDate` | Inherits parent `Task` access | **RAG (rolled up or linked to Task)** + Structured |
| `CommentModel` (`comments/comment.model.ts`, collection `comments`) | `workspaceId`, `taskId`, `authorId`, `body`, `mentions` | Inherits parent `Task` access | **Primary RAG narrative source** |
| `DocumentModel` (`documents/document.model.ts`, collection `documents`) | `workspaceId`, `spaceId`, `parentDocId`, `title`, `excerpt`, `content` (up to 500KB), `tags`, `authorId`, `collaboratorIds`, `linkedTaskIds`, `visibility`, `isArchived` | `visibility` (`WORKSPACE` \| `PRIVATE`), `authorId`, `collaboratorIds`, `spaceId`, `isArchived` | **Primary RAG source** |
| `DocumentCommentModel` (`documents/document-comment.model.ts`, collection `document_comments`) | `workspaceId`, `docId`, `authorId`, `body`, `quote`, `resolved` | Inherits parent `Document` visibility | **Secondary RAG source** |
| `DocumentVersionModel` (`documents/document-version.model.ts`, collection `document_versions`) | `workspaceId`, `docId`, `versionNumber`, `title`, `content` | Historical snapshots | Exclude from primary index to avoid stale duplicate hits |
| `GoalModel` (`goals/goal.model.ts`, collection `goals`) | `workspaceId`, `spaceId`, `title`, `description`, `status`, `progressPercent`, `visibility`, `ownerId`, `memberIds`, `teamId`, `dueDate`, `keyResults[]`, `linkedTaskIds`, `isArchived` | `visibility` (`WORKSPACE` \| `TEAM` \| `PRIVATE`), `ownerId`, `memberIds`, `teamId`, `spaceId`, `isArchived` | **Primary RAG + Structured source** |
| `WhiteboardModel` (`whiteboards/whiteboard.model.ts`) | `workspaceId`, `spaceId`, `title`, `description`, `visibility`, `authorId`, `collaboratorIds`, `isArchived` | `visibility` (`WORKSPACE` \| `PRIVATE`), `authorId`, `collaboratorIds`, `spaceId`, `isArchived` | Secondary RAG (title/description/sticky text) |
| `FormModel` (`forms/form.model.ts`) & `FormSubmissionModel` (`forms/form-submission.model.ts`) | Form `title`, `description`, `spaceId`, `fields[]`; Submission `answers[]`, `submitterEmail` | Space access + `form:view` / `form:manage`; external PII in submissions | **Forms metadata optional; Form submissions excluded from general RAG by default (PII/ACL risk)** |
| `ChatRoomModel` (`chat/chat-room.model.ts`, `chat_rooms`) & `ChatMessageModel` (`chat/chat-message.model.ts`, `chat_messages`) | Direct 1:1 `participantIds`, `content` | Strictly private between two `participantIds` | **Excluded by default** (high privacy sensitivity; 1:1 DM leakage risk) |
| `DashboardModel` (`dashboards/dashboard.model.ts`) | `name`, `description`, `isShared`, `createdById`, `widgets[]` | `isShared` / `createdById` | Structured analytics only (not RAG text) |

---

## 2. Planned RAG Collections (`Planned — Not Created Yet`)

No duplicate task, doc, or goal collections will be created. Instead, a dedicated vector index collection stores chunked text embeddings referencing canonical PulseFlow `_id`s.

### Collection: `ai_knowledge_chunks` (`RAG_VECTOR_COLLECTION`)
Documented as a TypeScript contract in `backend/src/rag/schemas/rag-chunk.schema.ts`:

```ts
{
  _id: ObjectId,
  workspaceId: ObjectId,        // Required tenant isolation key
  sourceType: "TASK" | "DOCUMENT" | "DOC_COMMENT" | "TASK_COMMENT" | "GOAL" | "SPACE" | "WHITEBOARD",
  sourceId: ObjectId,           // Canonical entity _id in PulseFlow collection
  parentSourceId?: ObjectId,    // e.g., taskId for comment/subtask, docId for doc_comment
  spaceId?: ObjectId | null,    // Copy for Atlas pre-filtering; verified live at query time
  visibility: "WORKSPACE" | "PRIVATE" | "TEAM",
  isArchived: boolean,          // Synced so Atlas pre-filter drops archived chunks fast
  chunkIndex: number,           // 0..N chunk offset within entity
  title: string,                // Entity title / task key prefix for citation & BM25 context
  content: string,              // Cleaned plain text chunk (bounded token/char budget)
  contentHash: string,          // SHA-256 hash of chunk input to skip redundant re-embeddings
  embedding: number[],          // Dense vector from GEMINI_EMBEDDING_MODEL (length = GEMINI_EMBEDDING_DIMENSIONS)
  embeddingModel: string,       // Recorded model ID to detect stale vectors on model upgrades
  sourceUpdatedAt: Date,        // Source entity updatedAt for freshness checks
  createdAt: Date,
  updatedAt: Date
}
```

### Planned Supporting Collections (Optional Phase 8)
- `rag_conversations` & `rag_messages`: Store user-scoped AI conversation threads (`workspaceId`, `userId`, `title`, `messages[]` or bounded per-message docs with `citations[]`). Strictly isolated to `(workspaceId, userId)` so one user cannot read another user's AI chat history.

---

## 3. Indexes (`ai_knowledge_chunks`)

1. **Standard MongoDB Compound Indexes (Operational & Sync):**
   - `{ workspaceId: 1, sourceType: 1, sourceId: 1, chunkIndex: 1 }` (`unique: true`) — idempotent chunk upserts & targeted deletions.
   - `{ workspaceId: 1, sourceType: 1, sourceId: 1, contentHash: 1 }` — incremental change detection.
   - `{ workspaceId: 1, parentSourceId: 1 }` — cascade delete comments/subtasks when parent task/doc is deleted.
2. **MongoDB Atlas Vector Search Index (`ATLAS_VECTOR_INDEX_NAME`, default `rag_vector_index`):**
   - Configured in MongoDB Atlas on `pulseflow.ai_knowledge_chunks` (`RAG_VECTOR_COLLECTION`) with:
     - Vector field: `embedding` (`numDimensions`: **must match `GEMINI_EMBEDDING_DIMENSIONS`** — `768` for `gemini-embedding-001`; `similarity: "cosine"`).
     - Filter fields: `workspaceId` (ObjectId/string token), `sourceType`, `isArchived`, `visibility`, `spaceId`.
   - **Compatibility Rule:** Changing `GEMINI_EMBEDDING_DIMENSIONS` (supported MRL range `128–3072` on `gemini-embedding-001`, e.g. `768`, `1536`, `3072`) requires updating the Atlas Vector Search index definition to the exact same integer and re-embedding existing `ai_knowledge_chunks`.
