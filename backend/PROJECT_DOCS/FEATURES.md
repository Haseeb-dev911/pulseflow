# Implemented Feature Inventory — PulseFlow Backend

Mapped to backend engineering requirements **R1–R8** and corresponding Next.js frontend modules.

---

## R1: Core Architecture, Config, Security & Infrastructure
- **Modular Monolith (`src/app.ts`, `src/server.ts`, `src/modules/index.ts`):** Express 5 TypeScript ESM service with graceful shutdown (`SIGINT`, `SIGTERM`, `unhandledRejection`, `uncaughtException`) and `/`, `/health`, `/api/v1/health`.
- **Validated Config (`src/config/env.ts`):** Zod schema validating server, DB, JWT, cookies, SMTP + Gmail fallback, Redis, local/Cloudinary storage, and rate limits.
- **Middleware Suite (`src/middleware/`):** `requestIdMiddleware`, `createHttpLogger` (Pino redaction), `helmet`, `cors` allowlist, `sanitizeRequest` (Express 5-safe in-place), `validate` (`req.validated*` + `.strict()`), `rate-limit` (5 limiters), `csrfProtection`, `authenticate`, `workspaceContext`, `authorize`, `uploadSingleFile` (MIME/ext/magic-byte), and global `errorHandler`.
- **Infrastructure (`src/infrastructure/`):** `RedisCacheProvider` + `MemoryCacheProvider`, `LocalDiskStorageProvider` + `CloudinaryStorageProvider`, `EmailService` (SMTP, Gmail fallback, in-memory test outbox, 3 responsive HTML templates), and Pino structured logger.

## R2: Authentication & Account Lifecycle (`/api/v1/auth`, `/api/v1/users`)
- Email/password signup with `bcryptjs` hashing.
- Dual-mode email verification (6-digit OTP with 5-attempt cap + 24h single-use link token).
- Non-enumerating `resend-verification` and `forgot-password`.
- Single-use 30m `reset-password` (revokes all sessions) and authenticated `change-password` (revokes other sessions).
- Cookie-based JWT access (`pf_access_token`) + rotating SHA-256 refresh (`pf_refresh_token`) with token-family reuse detection.
- `GET /auth/csrf`, `GET /auth/me` (with `pendingInvitationCount`), `POST /logout`, `POST /logout-all`, and `PATCH /users/me`.

## R3: Multi-Tenant Workspaces, Memberships, Teams & RBAC
- Transactional workspace onboarding (`POST /workspaces`) creating Workspace, `OWNER` membership, 4 default `CustomStatus` records, default/custom `initialSpace` & `initialList`, and `hasCompletedOnboarding: true`.
- `GET /workspaces/:workspaceId/snapshot` hydrating visible spaces, folders, lists, tasks, statuses, custom fields, user notifications, docs, goals, forms, dashboards, members (with `UserSummaryDto` + derived `teamIds`), teams, and recent comments.
- Exact 5-role, 37-permission RBAC matrix (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) plus workspace-scoped **Custom Member Tags** (`member_tags`) and per-member/per-invitation **`customPermissions: { grant, deny }`** overrides enforced identically across REST APIs, `/snapshot`, `/search`, Socket.IO, and workflow guardrails.
- Protected `OWNER` invariants + atomic `POST /workspaces/:workspaceId/transfer-ownership` + cascading `DELETE /workspaces/:workspaceId`.
- Team CRUD (`GET/POST/PATCH/DELETE /teams`) enforcing active workspace membership on `leadId` and `memberIds`.

## R4: Workspace Invitations (`/api/v1/invitations`, `/api/v1/workspaces/:id/invitations`)
- Single-use SHA-256 token invitations (`ADMIN | MANAGER | MEMBER | GUEST`) with optional `customTagId` + `customPermissions: { grant, deny }`, 7-day expiry, and `409 ALREADY_MEMBER` protection.
- Branded Nodemailer HTML invitation email + `WORKSPACE_INVITE` in-app notification for existing users.
- Public `GET /invitations/preview`, authenticated `GET /invitations/pending`.
- Dual-path `POST /invitations/accept` (preserving assigned `customTagId` and `customPermissions` without allowing invitee escalation; new user account creation with `409 EMAIL_EXISTS` guard vs existing authenticated user email-match guard), `POST /invitations/decline`, `POST /:id/resend` (token rotation), and `DELETE /:id` (revoke).

## R5: Hierarchy, Tasks, Dependencies, Comments & Attachments
- **Spaces:** Public/private ACL (`isPrivate`), archive/restore, cascade delete, member add/remove (retaining >= 1 member in private spaces).
- **Folders:** Nested or workspace routes, archive/restore, delete with `?deleteLists=true|false` (cascade vs re-parent to space root).
- **Lists:** Folder-nested or space-root, archive/restore, cross-space/folder move propagating to child tasks, cascade delete.
- **Custom Statuses & Fields:** Workspace/space-scoped configuration, cached (`120s` TTL), safe status deletion reassigning tasks to fallback status.
- **Tasks:** Atomic `Workspace.taskSeq` keys (`PF-101`), filtering/sorting/pagination, `task:assign` guard, batch-hydrated Subtasks (`POST/PATCH/DELETE /tasks/:id/subtasks`), `BLOCKS` Task Dependencies with BFS cycle detection (`400 DEPENDENCY_CYCLE_DETECTED`).
- **Comments & Attachments:** `@mentions` + `MENTION`/`TASK_COMMENT` notifications, recent workspace comments feed, secure multipart upload, and ACL-gated binary download (`GET /attachments/:id/download`).

## R6: Time Tracking, Notifications, Real-Time Socket.IO, Chat & Collaboration Modules
- **Time Tracking & Team Workload:** Single active timer enforcement (DB partial unique index), assignee-gated timer starts for assigned tasks, server-computed `durationMinutes` on `stop` / manual entries, automatic `Task.loggedMinutes` recomputation, owner-only time entry edits/deletes, and read-only `GET /time-entries/workload` (`time:track`) for all members to view per-member task time spent.
- **Real-Time Socket.IO & Direct Inbox Chat (`/api/v1/workspaces/:id/chat`):** Cookie/JWT-authenticated Socket.IO server (`user:{id}`, `workspace:{id}`, `chat:{roomId}`) emitting live task, notification, timer, and 1-on-1 direct chat events (`ChatRoom` + `ChatMessage`).
- **Notifications:** Strictly recipient-scoped list, single `read`, `mark-all-read`, and instant `notification:new` socket pushes.
- **Activity Logs:** Append-only immutable audit feed with Mongoose mutation-blocking hooks.
- **Dashboards:** Shared/personal dashboards + 7 widget types + space/list cross-tenant validation + live `GET /dashboards/analytics` KPI/velocity/workload aggregation.
- **Documents, Goals & Forms:** Hierarchical Docs, OKR Goals with Key Results & linked tasks, Intake Forms with dynamic validation & atomic `FormSubmission -> Task` creation, and cross-module ACL-filtered `GET /search`.
- **Backend-Driven Workflow Automations (`src/modules/automations/`):** Centralized `DomainEventBus`, 11-operator condition evaluator, reusable task/notification/workflow action handlers, **23 code-defined rules** across task, subtask/dependency, form, workspace/project, communication, and scheduled time-based categories, MongoDB idempotency + loop-depth/visited-rule guards, exponential retry/dead-letter handling, 5-minute background `AutomationSchedulerWorker`, and read-only admin visibility (`/automations/catalog`, `/automations/executions`).

## R7: Automated Verification Suite (`backend/tests/`)
- 15 test suites (78 total tests) covering unit, integration, security, and 3 full E2E scenarios using `MongoMemoryReplSet` + Supertest.

## R8: Backend Documentation Suite (`backend/PROJECT_DOCS/`)
- Complete 19-file technical documentation suite accurately reflecting the implemented backend codebase.
