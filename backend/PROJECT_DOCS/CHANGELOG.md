# Changelog — PulseFlow Backend

Chronological milestone log for the PulseFlow Node.js + Express 5 + MongoDB backend.

---

## [M14] — Task & Project Templates Module (`2026-12-16`)
- **Core Schema Extensions (`subtasks/*`, `tasks/*`, `spaces/*`, `lists/*`, `attachments/*`):**
  - Added optional `parentSubtaskId` (`SubtaskModel`) with ancestor validation, cycle protection, and recursive child deletion for multi-level nested subtasks.
  - Added bounded `checklists: ITaskChecklistItem[]` (`<= 50`) on `TaskModel`, `enabledViews?: ViewType[]` on `SpaceModel` / `ListModel`, and reference-counted storage blob preservation in `AttachmentService.deleteAttachment` when template-cloned attachments share a `storageKey`.
- **Templates Domain Module (`src/modules/templates/`, `modules/index.ts`, `activity-logs/*`):**
  - Added `TaskTemplateModel` (`task_templates`) & `ProjectTemplateModel` (`project_templates`) with private (`visibility: "PRIVATE"`) creator-only isolation vs workspace shared visibility, text search, sorting, archival, duplication, and strict Zod validation.
  - Implemented 18 REST endpoints under `/api/v1/workspaces/:workspaceId/templates` (`GET`, `POST`, `POST /from-task/:taskId`, `POST /from-space/:spaceId`, `PATCH`, `POST /duplicate`, `POST /archive|restore`, `DELETE`, `POST /apply`) with full `withTransaction` atomicity on apply, topological parent-first subtask remapping, intra-project dependency key-to-ObjectId remapping, custom status/field remapping, and zero RBAC bypass.
- **Verification & Docs:**
  - Verified `tests/integration/templates.test.ts` (`4/4` passed), `tests/integration/tasks-dependencies.test.ts` (`7/7`), `tests/integration/engagement-modules.test.ts` (`5/5`), `tests/security/security.test.ts` (`10/10`), plus `typecheck`, `lint`, and `build` (`exit 0`); added `TEMPLATES_IMPLEMENTATION_REPORT.md` and updated `DATABASE_DESIGN.md` & `API_REFERENCE.md`.

## [M13] — Recurring Tasks Module (`2026-12-16`)
- **Recurring Series Domain (`src/modules/recurring-tasks/`):**
  - Added `RecurringTaskSeriesModel` (`recurring_task_series` collection) with embedded template (title, description, statusId, priority, assignees, watchers, tags, estimatedMinutes, storyPoints, durationDays, customFieldValues, copySubtasks, subtaskTemplates), schedule (`DAILY | WEEKLY | MONTHLY | YEARLY | CUSTOM`, `NEVER | END_DATE | AFTER_OCCURRENCES`), generation strategy (`ON_SCHEDULE | WHEN_COMPLETED | BEFORE_DUE_DATE`), and runtime cursors (`generatedCount`, `nextDueDate`, `nextTriggerAt`, `upcomingNotifiedOccurrence`, `seriesVersion`, `processingLockUntil`/`processingLockId`).
  - Added DST-aware IANA schedule math (`recurrence-schedule.util.ts`) preserving wall-clock time across transitions and clamping short months / leap days cleanly.
  - Added `RecurrenceSchedulerWorker` (`workers/recurrence-scheduler.worker.ts`) running every 60s (disabled in test mode) with atomic lease claims, transactional occurrence generation + unchecked subtask cloning, catch-up sweep for missed runs, and single-fire `TASK_RECURRING_UPCOMING` notifications.
  - Mounted 10 workspace-scoped REST endpoints at `/api/v1/workspaces/:workspaceId/recurring-tasks` (`GET /`, `GET /calendar-preview`, `POST /`, `GET /:seriesId`, `PATCH /:seriesId`, `POST /:seriesId/pause|resume|stop|generate-now`, `DELETE /:seriesId`).
- **Task Schema, Completion Hook & Edit Scopes (`src/modules/tasks/`, `src/modules/notifications/`, `src/modules/activity-logs/`):**
  - Extended `TaskModel` with `recurrenceSeriesId`, `recurrenceOccurrenceNumber`, `recurrenceScheduledFor`, `isRecurrenceDetached`, and partial unique compound index `{ workspaceId: 1, recurrenceSeriesId: 1, recurrenceOccurrenceNumber: 1 }` preventing duplicate concurrent occurrence creation.
  - Wired `TaskService.updateTask` / `reorderTasks` to auto-generate next `WHEN_COMPLETED` occurrences and handle `recurrenceEditScope` (`THIS_ONLY`, `THIS_AND_FUTURE`, `ENTIRE_SERIES`) while skipping individually detached tasks.
  - Added `TASK_RECURRING_GENERATED`, `TASK_RECURRING_UPCOMING`, `TASK_RECURRING_ENDED`, and `TASK_RECURRING_UPDATED` notifications, `"RECURRING_TASK"` activity logs, and private-space ACL Socket.IO `recurrence:created`/`updated`/`deleted` broadcasts.
- **Verification & Docs:**
  - Verified `tests/unit/recurrence-schedule.test.ts` (`5/5` passed), `tests/integration/recurring-tasks.test.ts` (`4/4` passed), plus `typecheck`, `lint`, and `build` (`0` errors); added `RECURRING_TASKS_IMPLEMENTATION_REPORT.md` and updated `DATABASE_DESIGN.md` & `API_REFERENCE.md`.

## [Global Search Phase 01] — Security & Search Backend Foundation (`2026-12-16`)
- **Search Repository & Aggregation (`src/modules/search/repositories/search.repository.ts`):**
  - Moved direct Mongoose queries out of `SearchService` into `SearchRepository` with explicit tenant, space-visibility, archival (`isArchived: { $ne: true }`), and pagination (`skip`/`limit` + exact totals) constraints.
  - Replaced full-workspace in-memory membership loading with a MongoDB `$lookup` + `$facet` pipeline querying `workspace_memberships`, `users`, and `member_tags.name` with targeted `TeamModel` hydration for matched page IDs only.
- **Security & Visibility Fixes (`search.repository.ts`, `search.service.ts`):**
  - Enforced `Document.visibility: "PRIVATE"` (`authorId`, `collaboratorIds`, or `workspace:manage`) and `spaceId` scoping in `searchDocuments`.
  - Aligned `searchTasks` with `TaskRepository.listPaginated` & `/snapshot` so private-space assignees (`assigneeIds`) and reporters (`reporterId`) retain search visibility while keeping all other private-space tasks hidden; added `description` matching.
  - Excluded `isArchived: true` records across `Task`, `Space`, `Folder`, `List`, `Document`, and `Whiteboard`.
  - Added `Whiteboard` search gated consistently by effective `doc:view`, private board ACL, and `isArchived !== true` (matching `whiteboard.routes.ts`, `socket.server.ts`, and `frontend/src/config/navigation.ts`).
- **Unified Ranked & Paginated Contract (`search.validation.ts`, `search.controller.ts`, `search.service.ts`):**
  - Added `types` filter (`TASK | SPACE | FOLDER | LIST | DOC | WHITEBOARD | MEMBER`), `page` (`1..100`), `limit` (`1..50`), deterministic relevance scoring (`items: SearchHitDto[]`), `counts`, `total`, and `PaginationMeta` (`meta`) while preserving all legacy top-level keys.
- **Verification (`tests/integration/search.test.ts`):**
  - Added 5 integration test suites verifying private docs, private-space assigned/reported tasks, archived exclusion, whiteboard `doc:view` consistency, cross-workspace isolation, custom tag search, ranking, pagination, and input validation (`5/5` targeted files / `28/28` tests passed; `typecheck`, `lint`, and `build` exited `0`).

## [Audit] — Global Search & Command Center Architecture & Security Audit (`2026-12-16`)
- Authored read-only audit report ([GLOBAL_SEARCH_COMMAND_CENTER_AUDIT.md](./GLOBAL_SEARCH_COMMAND_CENTER_AUDIT.md)) inspecting `src/modules/search/`, all workspace collections, RBAC/ACL rules, MongoDB indexes, reusable mutation APIs, and Vitest test coverage with zero application code modifications.

## [M12] — Custom Member Tags, Granular Permissions & Backend-Driven Workflow Automations (`2026-12-16`)
- **Custom Member Tags (`src/modules/member-tags/`):**
  - Added workspace-scoped `MemberTagModel` (`member_tags`), CRUD endpoints (`/member-tags`), and transactional cleanup on tag deletion clearing `customTagId` across `workspace_memberships` and pending `workspace_invitations`. Tags act strictly as organizational metadata and grant zero permissions.
- **Granular Per-Member Permission Overrides (`src/shared/constants/rbac.ts`, `src/modules/memberships/`, `src/modules/invitations/`, `src/middleware/authorize.ts`):**
  - Added `customPermissions: { grant, deny }` on `WorkspaceMembership` and `WorkspaceInvitation`, `resolveEffectivePermissions(subject)`, and `validateAndNormalizeCustomPermissions()` guardrails (`OWNER` immutable, `workspace:delete` Owner-only, elevated management perms blocked for `MEMBER`/`GUEST`, `workspace:view` non-deniable, no self-escalation, invitation accept cannot modify overrides).
  - Updated `authorize.ts`, `socket.server.ts`, `workspace.service.ts`, `search.service.ts`, `time-entry.service.ts`, and all 13 controllers to check effective permissions rather than raw `role`.
- **Backend-Driven Workflow Automations (`src/modules/automations/`, `src/modules/tasks/`):**
  - Implemented `DomainEventBus`, 11-operator `evaluateCondition()`, reusable `task`/`notification`/`workflow` actions, atomic `taskService.mutateTaskTags` (`$pull`/`$addToSet`) & `Task.watcherIds`, **23 predefined code-only rules** (Task, Subtask/Dependency, Form, Workspace/Project, Communication + Email hooks, Scheduled sweeps), `AutomationExecutionModel` (`automation_executions` with unique `idempotencyKey` & 30-day TTL), depth/visited-rule loop guard (`MAX_AUTOMATION_DEPTH = 3`), exponential retry + `DEAD_LETTER`, `AutomationSchedulerWorker` (5-min sweeps), and read-only `workspace:manage` endpoints (`GET /automations/catalog`, `GET /automations/executions`).
- **Post-Implementation Regression Audit & Fixes (`src/modules/time-tracking/`, `src/modules/invitations/`, `vitest.config.ts`):**
  - Preserved `endedAt: null` on active `toTimeEntryDto` responses and anchored manual `durationMinutes`-only updates to `existing.endedAt` so extending duration slides `startedAt` backward instead of triggering future-timestamp `400` errors.
  - Added `customPermissions` onto `InvitationPreviewDto` and `PendingUserInvitationDto`.
  - Bounded Vitest worker concurrency (`maxWorkers: 2`) to eliminate Windows `MongoMemoryReplSet` worker crash (`3221226505`), and added concurrent double-accept, actor/self grant limit, parallel tag mutation, and dead-letter regression tests.

## [M11] — Phase 2 Advanced Collaboration Modules & Cloudinary Storage (`2026-12-14`)
- **Cloudinary Storage Diagnostics (`backend/.env`):**
  - Removed duplicate blank `CLOUDINARY_CLOUD_NAME=`, `CLOUDINARY_API_KEY=`, and `CLOUDINARY_API_SECRET=` keys and switched `STORAGE_PROVIDER=cloudinary`; verified live upload/stream/delete against Cloudinary API.
- **Docs Collaboration (`src/modules/documents/`, `socket.server.ts`):**
  - Added `DocumentVersion` (`document_versions`), `DocumentComment` (`document_comments`), and `DocumentMedia` (`document_media`) collections, `visibility` (`WORKSPACE | PRIVATE`), `isArchived`, `linkedTaskIds`, version restore, Cloudinary inline image streaming, and authorized `doc:join`/`doc:leave`/`doc:sync` Socket.IO rooms.
- **Goals & Automated OKRs (`src/modules/goals/`, `src/modules/tasks/task.service.ts`):**
  - Added `GoalProgressHistory` (`goal_progress_history`), 5 target types (`NUMBER`, `CURRENCY`, `PERCENTAGE`, `BOOLEAN`, `TASK`), team/private goal ACLs, target progress endpoint, and automatic `goalService.recalculateGoalsForTask()` triggers in `TaskService`.
- **Forms & Public Intake (`src/modules/forms/`, `src/middleware/csrf.ts`, `rate-limit.ts`):**
  - Expanded fields to 15 types with validation rules, added `FormUpload` (`form_uploads`), `/api/v1/public/forms/:slugOrId` public endpoints (`PublicFormDto`), CSRF exemption strictly for unauthenticated public submissions, rate limiting, CSV export, and idempotent `convert-task`.
- **Whiteboards Engine (`src/modules/whiteboards/`, `socket.server.ts`):**
  - Added `Whiteboard`, `WhiteboardObject` (`whiteboard_objects`), `WhiteboardSnapshot` (`whiteboard_snapshots`), and `WhiteboardComment` (`whiteboard_comments`) collections, atomic `bulkWrite` sync, entity card cross-tenant validation, snapshot restore, and `whiteboard:join`/`whiteboard:leave`/`whiteboard:cursor` Socket.IO collaboration.

## [M10] — Multi-View Task Engine Support & Private-Space Socket Scoping (`2026-12-14`)
- **Atomic Kanban Reorder (`src/modules/tasks/`):**
  - Added `PATCH /api/v1/workspaces/:workspaceId/tasks/reorder` (`reorderTasksController`, `taskService.reorderTasks()`, `taskRepository.reorderBatchInWorkspace()`) executing atomic `bulkWrite` order updates and status transitions inside `withTransaction`.
- **Date-Range & Unscheduled Filters (`task.model.ts`, `task.validation.ts`, `task.repository.ts`):**
  - Added `{ workspaceId: 1, isArchived: 1, dueDate: 1, startDate: 1 }` compound index and `dueDateFrom`, `dueDateTo`, `startDateFrom`, `startDateTo`, `unscheduled`, and `statusOrder`/`startDate`/`-startDate` query options to `GET /tasks`.
- **Private-Space Socket.IO Fan-Out (`task.service.ts`):**
  - Added `emitTaskRealtime()` so task updates, deletions, reorders, and dependency mutations broadcast to `workspace:{id}` only for public spaces and strictly to authorized user rooms (`space.memberIds`, `OWNER`/`ADMIN`, `reporterId`, `assigneeIds`) for private spaces.

## [M9] — Dashboard Analytics, Strict Task/Time Ownership & HTTP Request Console (`2026-12-11`)
- **Dashboard Analytics (`src/modules/dashboards/`):**
  - Added `GET /api/v1/workspaces/:workspaceId/dashboards/analytics` (`dashboard:view`) computing live KPIs, status breakdown, priority distribution, space completion progress, member workload, 7-day velocity, and recent workspace activity.
- **Task, Comment & Time-Tracking Ownership Rules (`src/modules/tasks/`, `src/modules/comments/`, `src/modules/time-tracking/`, `src/modules/index.ts`):**
  - Added `reporterId` filter on `GET /tasks` (`task.validation.ts`, `task.repository.ts`, `task.service.ts`) and included `reporterId: userId` in `getWorkspaceSnapshotData` so users always see tasks they created even across private spaces.
  - Enforced creator/owner-only task editing & deletion, owner-only assignee reassignment (`updateTask`), and assignee-only status transitions.
  - Allowed assignees, creators, and workspace owners to view and post comments across tasks (even in private spaces) and emit real-time `task:comment` socket events.
  - Opened read-only `GET /time-entries/workload` to all workspace members with `time:track`, while restricting time entry edit/delete strictly to `OWNER`.
- **Developer Request & Error Console (`src/infrastructure/logging/logger.ts`, `src/middleware/error-handler.ts`):**
  - Replaced noisy dev JSON logs with ANSI-colored single-line HTTP request logs showing method, full URL, status code, duration (`ms`), error text, and stack trace on `5xx`.
  - Added non-production `debugError` field on `ApiErrorResponse` for browser DevTools error visibility while keeping `message` user-friendly.

## [M8] — Real-Time Socket.IO, Direct Chat, Workload & Reliability Updates (`2026-12-11`)
- **Socket.IO Real-Time Server (`src/infrastructure/socket/socket.server.ts`, `src/server.ts`):**
  - Attached authenticated Socket.IO server (`pf_access_token` cookie / Bearer token verification) with automatic `user:{userId}` and `workspace:{workspaceId}` rooms plus `chat:join`, `chat:leave`, `chat:typing`, and `chat:send` channels.
  - Wired real-time emissions for `task:created`, `task:updated`, `task:assigned`, `task:deleted`, `notification:new`, `timer:started`, `timer:stopped`, `time_entry:created`, `time_entry:deleted`, `chat:room`, and `chat:message`.
- **Direct Messaging Module (`src/modules/chat/`):**
  - Added `ChatRoom` (`chat_rooms` with unique `{ workspaceId, pairKey }`) and `ChatMessage` (`chat_messages`) models, service, controller, Zod validation, and routes (`GET /chat/rooms`, `POST /chat/rooms/direct`, `GET /chat/rooms/:roomId/messages`, `POST /chat/rooms/:roomId/messages`).
- **Task Visibility, Assignee-Only Timer & Team Workload (`tasks`, `time-tracking`, `modules/index.ts`):**
  - Updated workspace snapshot (`getWorkspaceSnapshotData`) and `task.service.ts` / `task.repository.ts` so users always receive tasks assigned to them even across private spaces.
  - Enforced assignee-only timer start when a task has assignees (`time-entry.service.ts`) and added `GET /time-entries/workload` (`time:view_all`) returning per-member open/done task counts, estimated vs logged minutes, and active timers.
- **Standalone MongoDB & Friendly Error Handling (`config/db.ts`, `shared/utils/transaction.ts`, `middleware/error-handler.ts`):**
  - Automatically disables `retryWrites` for standalone `mongodb://` URIs without `retryWrites`/`replicaSet` and extends `withTransaction` standalone fallback.
  - Logs detailed `[API ERROR]` / `[API WARN]` stack traces to the terminal while returning friendly user-safe messages on all `>= 500` errors.

## [M7] — Backend 19-File Technical Documentation Suite
- Authored all 19 Markdown documentation files under `backend/PROJECT_DOCS/` (`AI_CONTEXT.md`, `PROJECT_OVERVIEW.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `DATA_MODELS.md`, `RELATIONSHIPS.md`, `API_REFERENCE.md`, `AUTHENTICATION.md`, `RBAC.md`, `INVITATION_FLOW.md`, `SECURITY.md`, `PERFORMANCE.md`, `ENVIRONMENT_VARIABLES.md`, `DEPLOYMENT.md`, `TESTING.md`, `DECISIONS.md`, `FEATURES.md`, `PROGRESS.md`, `CHANGELOG.md`).
- Audited every endpoint, Mongoose schema, index, middleware rule, environment variable, and test suite against the implemented TypeScript codebase.

## [M4] — Automated Unit, Integration, Security & E2E Test Suite
- Configured Vitest (`vitest.config.ts`) with `mongodb-memory-server` (`MongoMemoryReplSet`) and automatic index synchronization (`tests/setup.ts`).
- Built `TestAgent` (`tests/helpers/test-client.ts`) with cookie-jar and automatic `X-CSRF-Token` tracking plus domain factories (`tests/helpers/factories.ts`).
- Implemented 15 test suites (78 tests):
  - **Unit (5 files, 26 tests):** `rbac`, `cycle-detection`, `duration`, `crypto`, `cache`.
  - **Integration (8 files, 39 tests):** `auth`, `workspaces-onboarding`, `invitations`, `teams-rbac`, `hierarchy`, `tasks-dependencies`, `time-tracking`, `engagement-modules`.
  - **Security (1 file, 10 tests):** IDOR, private-space bypass, NoSQLi, mass assignment, privilege escalation, cross-tenant references, invalid ObjectIds, refresh token reuse detection, rate limits, unauthorized file downloads & blocked upload types.
  - **E2E (1 file, 3 tests):** New user onboarding, invite new hire -> accept, existing user invite -> accept & decline.

## [M3] — Work Hierarchy, Tasks, Time Tracking & Engagement Modules
- Implemented `spaces`, `folders`, `lists`, `custom-statuses`, and `custom-fields` with private-space ACL, cascade/re-parenting delete options, task status fallback reassignment, and tenant-prefixed caching (`120s` TTL).
- Implemented `tasks` (atomic `taskSeq` keys, batch hydration of subtasks & dependencies, BFS cycle detection), `subtasks`, `comments` (`@mentions`, notifications, recent feed), and `attachments` (Multer memory upload, magic-byte validation, authorized download streaming).
- Implemented `time-tracking` (partial unique active timer index, server-side duration calculation, `Task.loggedMinutes` recomputation, `MANAGER` team-scoped filtering).
- Implemented `notifications`, immutable `activity-logs`, `dashboards` (7 widget types), `documents`, `goals`, `forms` (`Form` + `FormSubmission` -> atomic `Task` creation), and cross-module `search`.
- Wired all module hooks (`bootstrapWorkspaceDefaults`, `getWorkspaceSnapshotData`, `cleanupWorkspaceResources`, etc.) in `src/modules/index.ts` and added idempotent `scripts/seed.ts`.

## [M2] — Identity, Workspaces, Memberships, Invitations & Teams
- Implemented `User`, `RefreshToken`, `EmailVerificationToken`, and `PasswordResetToken` models plus complete auth flows (signup, 6-digit OTP + link verification, login, rotating refresh tokens with family reuse detection, logout/logout-all, forgot/reset/change password).
- Implemented `Workspace`, `WorkspaceMembership`, `WorkspaceInvitation`, and `Team` models with atomic workspace onboarding, `/snapshot`, `OWNER` protection, ownership transfer, invitation preview/accept/decline/resend/revoke, and `WORKSPACE_INVITE` notifications.
- Registered `tenant-resolver.ts` adapters in `src/modules/index.ts`.

## [M1] — Core TypeScript Architecture, Config, Middleware & Infrastructure
- Migrated legacy Express JS skeleton to strict TypeScript ESM (`NodeNext`) with `tsconfig.json`, `tsconfig.build.json`, `eslint.config.mjs`, and `vitest.config.ts`.
- Implemented Zod-validated `config/env.ts`, `config/db.ts`, `config/cookies.ts`, `config/cors.ts`, `app.ts`, and `server.ts`.
- Built Express 5-safe middleware (`sanitize.ts`, `validate.ts`, `csrf.ts`, `authenticate.ts`, `workspace-context.ts`, `authorize.ts`, `rate-limit.ts`, `upload.ts`, `request-id.ts`, `error-handler.ts`).
- Built shared utilities (`rbac.ts`, `app-error.ts`, `crypto.ts`, `pagination.ts`, `response.ts`, `serializer.ts`, `slug.ts`, `transaction.ts`) and infrastructure providers (`cache`, `email`, `logging`, `storage`).
