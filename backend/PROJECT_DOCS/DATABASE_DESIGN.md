# Database Design — PulseFlow Backend

## 1. Overview

PulseFlow uses **MongoDB** (MongoDB Atlas Replica Set in production, `MongoMemoryReplSet` in automated tests) accessed through **Mongoose 9** (`strictQuery: true`, `maxPoolSize: 20`, `serverSelectionTimeoutMS: 10000`).

The schema spans **40 collections** across five logical domains (plus M8 `chat_rooms`/`chat_messages`, M11 Docs/Goals/Forms/Whiteboards child collections, M12 `member_tags`/`automation_executions`, M13 `recurring_task_series`, and M14 `task_templates`/`project_templates`):
- **Identity & Auth (4):** `users`, `refresh_tokens`, `email_verification_tokens`, `password_reset_tokens`
- **Workspace & Collaboration (7):** `workspaces`, `workspace_memberships`, `workspace_invitations`, `member_tags`, `teams`, `chat_rooms`, `chat_messages`
- **Hierarchy & Configuration (5):** `spaces`, `folders`, `lists`, `custom_statuses`, `custom_fields`
- **Task Execution & Time Tracking (7):** `tasks`, `subtasks`, `task_dependencies`, `comments`, `attachments`, `time_entries`, `recurring_task_series`
- **Engagement, Audit, Automations, Templates & Advanced Modules (17):** `activity_logs`, `automation_executions`, `notifications`, `dashboards`, `task_templates`, `project_templates`, `documents`, `document_versions`, `document_comments`, `document_media`, `goals`, `goal_progress_history`, `forms`, `form_submissions`, `form_uploads`, `whiteboards`, `whiteboard_objects`, `whiteboard_snapshots`, `whiteboard_comments`

---

## 2. Global Design Invariants

1. **Multi-Tenancy Isolation:**
   - All 22 workspace-owned collections store a required, indexed `workspaceId: ObjectId`.
   - Every repository query filters explicitly by `{ workspaceId, ... }`—never by `_id` alone.
   - `User` stores no authorization role; effective role is always read from `WorkspaceMembership` (`{ workspaceId, userId, inviteStatus: "ACTIVE" }`).

2. **Zero Unbounded Arrays:**
   - High-cardinality child entities (`Subtask`, `TaskDependency`, `Comment`, `Attachment`, `TimeEntry`, `ActivityLog`, `Notification`, `FormSubmission`) live in **standalone collections** rather than growing parent documents toward MongoDB's 16 MB BSON limit.
   - Bounded embedded arrays enforce schema-level validators:
     - `Workspace.defaultStatusIds` <= 25
     - `WorkspaceInvitation.teamIds` <= 20
     - `Team.memberIds` <= 200
     - `Space.memberIds` <= 500, `Space.statusIds` <= 25
     - `List.statusIds` <= 25
     - `Task.assigneeIds` <= 25, `Task.tags` <= 25, `Task.customFieldValues` <= 50
     - `Comment.mentions` <= 25
     - `CustomField.options` <= 50
     - `Document.tags` <= 20, `Document.collaboratorIds` <= 100
     - `Goal.keyResults` <= 20, `Goal.linkedTaskIds` <= 50
     - `Form.fields` <= 50, `FormSubmission.answers` <= 50
     - `Dashboard.widgets` <= 30

3. **Cross-Workspace ObjectId Consistency:**
   - Before writing references (`spaceId`, `folderId`, `listId`, `statusId`, `assigneeIds`, `dependsOnTaskId`, `teamId`, `leadId`, `memberIds`, `targetListId`, `linkedTaskIds`, `mentions`, `parentDocId`, `customFieldValues[].fieldId`), services verify all targets exist in the exact same `workspaceId` (and matching `spaceId`/`folderId` hierarchy). Violations fail with `400 CROSS_TENANT_REFERENCE`.

4. **Immutable Audit Trail (`activity_logs`):**
   - `ActivityLogSchema` registers Mongoose `pre` hooks on `updateOne`, `updateMany`, `findOneAndUpdate`, `replaceOne`, `deleteOne`, `deleteMany`, and `findOneAndDelete` (both query and document middleware) to throw an immutability error.

---

## 3. Complete Index Strategy Across All 40 Collections

| Collection | Indexes | Type / Purpose |
| :--- | :--- | :--- |
| `users` | `{ email: 1 }` | **Unique** login & signup lookup |
| | `{ status: 1 }` | Account status filtering |
| `refresh_tokens` | `{ tokenHash: 1 }` | **Unique** SHA-256 token lookup |
| | `{ userId: 1, revokedAt: 1 }` | Active session lookup & bulk revocation |
| | `{ familyId: 1 }` | Rotation chain & reuse-detection revocation |
| | `{ expiresAt: 1 }` (`expireAfterSeconds: 2592000`) | **TTL** cleanup 30 days after expiry (retains history for reuse detection) |
| `email_verification_tokens` | `{ tokenHash: 1 }` | **Unique** link token lookup |
| | `{ userId: 1, createdAt: -1 }` | Latest token / invalidation query |
| | `{ expiresAt: 1 }` (`expireAfterSeconds: 86400`) | **TTL** cleanup 24h after expiry |
| `password_reset_tokens` | `{ tokenHash: 1 }` | **Unique** reset token lookup |
| | `{ userId: 1, createdAt: -1 }` | Invalidation query |
| | `{ expiresAt: 1 }` (`expireAfterSeconds: 86400`) | **TTL** cleanup 24h after expiry |
| `workspaces` | `{ slug: 1 }` | **Unique** workspace slug lookup |
| | `{ ownerId: 1 }` | Owner workspace lookup |
| | `{ isArchived: 1 }` | Active workspace filtering |
| `workspace_memberships` | `{ workspaceId: 1, userId: 1 }` | **Unique** single membership per user/workspace |
| | `{ userId: 1, inviteStatus: 1 }` | User workspace list (`GET /workspaces`) |
| | `{ workspaceId: 1, role: 1, inviteStatus: 1 }` | Filtered roster & role queries |
| `workspace_invitations` | `{ tokenHash: 1 }` | **Unique** invitation token lookup |
| | `{ workspaceId: 1, email: 1 }` (`partialFilterExpression: { status: "PENDING" }`) | **Partial Unique** prevents duplicate pending invites per email/workspace |
| | `{ email: 1, status: 1, expiresAt: 1 }` | User pending invitations & `/auth/me` count |
| `teams` | `{ workspaceId: 1, name: 1 }` | **Unique** team name per workspace |
| | `{ workspaceId: 1, leadId: 1 }` | `MANAGER` led-team time-tracking scope |
| | `{ workspaceId: 1, memberIds: 1 }` | User team membership derivation |
| `spaces` | `{ workspaceId: 1, isArchived: 1, order: 1 }` | Ordered workspace space tree |
| | `{ workspaceId: 1, memberIds: 1 }` | Private space member lookup/cleanup |
| `folders` | `{ workspaceId: 1, spaceId: 1, isArchived: 1, order: 1 }` | Ordered space folder tree |
| `lists` | `{ workspaceId: 1, spaceId: 1, folderId: 1, isArchived: 1, order: 1 }` | Ordered folder/root list tree |
| `custom_statuses` | `{ workspaceId: 1, spaceId: 1, order: 1 }` | Ordered workspace/space statuses |
| `custom_fields` | `{ workspaceId: 1, spaceId: 1 }` | Workspace/space custom field definitions |
| `tasks` | `{ workspaceId: 1, key: 1 }` | **Unique** task key (`PF-101`) per workspace |
| | `{ workspaceId: 1, listId: 1, isArchived: 1, statusId: 1, order: 1 }` | Board/list task queries |
| | `{ workspaceId: 1, spaceId: 1, isArchived: 1 }` | Space-scoped task queries & snapshot |
| | `{ workspaceId: 1, assigneeIds: 1, dueDate: 1 }` | Assignee & due-date filters |
| | `{ workspaceId: 1, isArchived: 1, dueDate: 1, startDate: 1 }` | Calendar & Timeline date-range / unscheduled queries |
| | `{ workspaceId: 1, recurrenceSeriesId: 1, recurrenceOccurrenceNumber: 1 }` (`partialFilterExpression: { recurrenceSeriesId: { $type: "objectId" }, recurrenceOccurrenceNumber: { $type: "number" } }`) | **Partial Unique** idempotency guarantee preventing duplicate recurring occurrences per series |
| | `{ workspaceId: 1, title: "text", key: "text", tags: "text" }` | **Text** search index |
| `recurring_task_series` | `{ status: 1, isArchived: 1, "generation.strategy": 1, nextTriggerAt: 1 }` | Background scheduler due-series sweep |
| | `{ workspaceId: 1, isArchived: 1, status: 1, nextDueDate: 1 }` | Calendar upcoming repeat previews & 24h upcoming notification lookup |
| | `{ workspaceId: 1, spaceId: 1, isArchived: 1, createdAt: -1 }` | Space-filtered recurring series list |
| | `{ workspaceId: 1, listId: 1, isArchived: 1 }` | List-scoped recurring series lookup |
| `subtasks` | `{ workspaceId: 1, taskId: 1, order: 1 }`, `{ workspaceId: 1, taskId: 1, parentSubtaskId: 1, order: 1 }` | Batch subtask & nested child hydration |
| `task_dependencies` | `{ workspaceId: 1, taskId: 1, dependsOnTaskId: 1 }` | **Unique** edge deduplication |
| | `{ workspaceId: 1, dependsOnTaskId: 1 }` | Reverse dependency lookup & cleanup |
| `comments` | `{ workspaceId: 1, taskId: 1, createdAt: 1 }` | Chronological task comments |
| | `{ workspaceId: 1, createdAt: -1 }` | Recent workspace comments feed |
| `attachments` | `{ workspaceId: 1, taskId: 1, uploadedAt: -1 }` | Task attachments list |
| `time_entries` | `{ workspaceId: 1, userId: 1, startedAt: -1 }` | User time logs |
| | `{ workspaceId: 1, taskId: 1, startedAt: -1 }` | Task time logs & `loggedMinutes` aggregation |
| | `{ workspaceId: 1, userId: 1 }` (`partialFilterExpression: { endedAt: null }`) | **Partial Unique** enforces max 1 active timer per user/workspace at DB level |
| `activity_logs` | `{ workspaceId: 1, createdAt: -1 }` | Workspace activity feed |
| | `{ workspaceId: 1, entityType: 1, entityId: 1, createdAt: -1 }` | Entity-filtered activity feed |
| `notifications` | `{ recipientId: 1, workspaceId: 1, isArchived: 1, isRead: 1, createdAt: -1 }` | Recipient workspace inbox |
| | `{ recipientId: 1, isRead: 1, createdAt: -1 }` | Unread recipient notifications |
| `documents` | `{ workspaceId: 1, spaceId: 1, updatedAt: -1 }`, `{ workspaceId: 1, isArchived: 1, updatedAt: -1 }`, `{ workspaceId: 1, visibility: 1, authorId: 1 }` | Space-filtered, archived, & private docs list |
| | `{ workspaceId: 1, title: "text", excerpt: "text", tags: "text" }` | **Text** search index |
| `document_versions` | `{ workspaceId: 1, docId: 1, versionNumber: -1 }` | Chronological doc version history |
| `document_comments` | `{ workspaceId: 1, docId: 1, createdAt: 1 }` | Document comment threads & resolve state |
| `document_media` | `{ workspaceId: 1, docId: 1, createdAt: -1 }` | Cloudinary-backed inline document images |
| `goals` | `{ workspaceId: 1, spaceId: 1, status: 1 }`, `{ workspaceId: 1, isArchived: 1, dueDate: 1 }`, `{ workspaceId: 1, linkedTaskIds: 1 }` | Filtered goals & auto task-progress triggers |
| `goal_progress_history` | `{ workspaceId: 1, goalId: 1, createdAt: 1 }` | Historical goal progress checkpoints |
| `forms` | `{ workspaceId: 1, spaceId: 1, isActive: 1 }`, `{ publicSlug: 1 }` (unique) | Workspace forms & unauthenticated public slug lookup |
| `form_submissions` | `{ workspaceId: 1, formId: 1, createdAt: -1 }` | Paginated submissions per form |
| `form_uploads` | `{ workspaceId: 1, formId: 1, createdAt: -1 }` | Uploaded form files (Cloudinary / local) |
| `whiteboards` | `{ workspaceId: 1, spaceId: 1, isArchived: 1, updatedAt: -1 }`, `{ workspaceId: 1, visibility: 1, authorId: 1 }` | Accessible workspace & private boards |
| `whiteboard_objects` | `{ workspaceId: 1, whiteboardId: 1, clientId: 1 }` (unique), `{ workspaceId: 1, whiteboardId: 1, zIndex: 1 }` | Canvas shapes, connectors, freehand paths, & entity cards |
| `whiteboard_snapshots` | `{ workspaceId: 1, whiteboardId: 1, createdAt: -1 }` | Named whiteboard restore snapshots |
| `whiteboard_comments` | `{ workspaceId: 1, whiteboardId: 1, createdAt: 1 }` | Spatial canvas comments |
| `dashboards` | `{ workspaceId: 1, createdById: 1, isShared: 1 }` | Shared & personal user dashboards |
| `member_tags` | `{ workspaceId: 1, slug: 1 }` (**Unique**), `{ workspaceId: 1, name: 1 }` | Workspace-scoped organizational member tags |
| `automation_executions` | `{ idempotencyKey: 1 }` (**Unique**), `{ workspaceId: 1, createdAt: -1 }`, `{ workspaceId: 1, ruleId: 1, createdAt: -1 }`, `{ status: 1, nextRetryAt: 1, lockedUntil: 1 }`, `{ createdAt: 1 }` (**30-day TTL**) | Automation execution ledger, idempotency lock, retry queue, & automatic pruning |
| `task_templates` | `{ workspaceId: 1, isArchived: 1, visibility: 1, updatedAt: -1 }`, `{ workspaceId: 1, createdById: 1, visibility: 1, isArchived: 1 }`, `{ workspaceId: 1, name: "text", description: "text", category: "text", tags: "text" }` | Workspace/private task template listing, sorting, & text search |
| `project_templates` | `{ workspaceId: 1, isArchived: 1, visibility: 1, updatedAt: -1 }`, `{ workspaceId: 1, createdById: 1, visibility: 1, isArchived: 1 }`, `{ workspaceId: 1, name: "text", description: "text", category: "text", tags: "text" }` | Workspace/private project blueprint listing, sorting, & text search |

---

## 4. Query, Projection & Pagination Strategies

- **Pagination Bounds (`shared/utils/pagination.ts`):** All paginated endpoints (`members`, `tasks`, `time-entries`, `notifications`, `activity-logs`, `forms/:id/submissions`) parse `page >= 1` and clamp `limit` to `1..100` (default `20`), returning `PaginationMeta { page, limit, total, totalPages }`. Search clamps `limit` to `1..50` (default `10`).
- **Selective Field Suppression:** `User.passwordHash` and `Attachment.storageKey` define `select: false` in Mongoose schemas and are fetched only via explicit `.select("+passwordHash")` / `.select("+storageKey")` in auth/download paths.
- **Lean Projections & Batch Hydration:**
  - `taskRepository.findDependenciesByTaskIds` uses `.lean()`, and `TaskService.hydrateTasks()` fetches subtasks and dependencies for an entire page/snapshot in 2 parallel `$in` queries (avoiding N+1 queries).
  - `CommentService.listRecentWorkspaceComments()`, `TimeEntryService.getLedTeamUserIds()`, `SpaceService.cascadeDeleteSpaceChildren()`, `FolderService`, and `ListService` use `.lean()` with narrow field projections (`{ _id: 1, key: 1, title: 1 }`, `{ leadId: 1, memberIds: 1 }`) for internal joins and cascades.
  - `TimeEntryRepository.recomputeTaskLoggedMinutes()` executes a MongoDB aggregation `$group` sum (`$match: { workspaceId, taskId, endedAt: { $ne: null } }`) inside the active session/transaction to keep `Task.loggedMinutes` exact.
