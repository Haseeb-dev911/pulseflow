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

## 2. Chatbot Privacy & No Persistent History Collection

- PulseFlow keeps both Guest and Authenticated AI chatbot conversations **ephemeral**: recent turns are held in client session state only (`history` passed in request) and are **never** saved to MongoDB collections.
- Deleting a workspace purges all indexed vector chunks from `ai_knowledge_chunks` via `cleanupWorkspaceResources` in `backend/src/modules/index.ts`.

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
