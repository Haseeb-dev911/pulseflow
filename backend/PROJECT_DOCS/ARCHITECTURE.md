# Architecture — PulseFlow Backend

## 1. Architectural Style: Modular Monolith

PulseFlow backend is structured as a **TypeScript Modular Monolith** under `backend/src/`. Domain capabilities are isolated into **23 cohesive feature modules** under `src/modules/`, supported by thin cross-cutting layers (`config/`, `middleware/`, `shared/`, `infrastructure/`).

### Why Modular Monolith
- Single deployable Express 5 process with zero distributed network hops.
- Shared MongoDB Replica Set connection enables **ACID multi-document transactions** across domain boundaries (e.g., workspace creation, invitation acceptance, task creation/deletion, form submission).
- Strict module boundaries prevent cyclic imports while preserving clean separation of concerns.

---

## 2. Layered Request Flow

```text
HTTP Request
   │
   ▼
[Global Express Middleware in src/app.ts]
   1. requestIdMiddleware      (validates/assigns X-Request-Id)
   2. createHttpLogger()       (pino-http with redacted headers/secrets)
   3. helmet()                 (security headers, CORP: cross-origin)
   4. cors(corsOptions)        (strict CLIENT_URL / ALLOWED_ORIGINS allowlist, credentials: true)
   5. cookieParser()           (parses unsigned pf_access_token, pf_refresh_token, pf_csrf_token)
   6. express.json/urlencoded  (2mb payload limit)
   7. sanitizeRequest          (in-place recursive $-key, prototype-key, & null-byte removal)
   8. globalRateLimiter        (300 req / 15m default)
   9. csrfProtection           (double-submit cookie check on /api/v1 mutating routes)
   │
   ▼
[Module Router in src/modules/<module>/*.routes.ts]
   1. Route-specific rate limiter (authRateLimiter, passwordResetRateLimiter, inviteRateLimiter, uploadRateLimiter)
   2. authenticate / optionalAuthenticate / requireVerifiedEmail
   3. workspaceContext         (validates :workspaceId, loads active Workspace & ACTIVE Membership)
   4. requirePermission / requireAnyPermission / requireWorkspaceOwner
   5. validate({ params, query, body })  (Zod .strict() -> req.validated*)
   6. uploadSingleFile         (Multer memoryStorage + MIME/ext + magic-byte check)
   │
   ▼
[Controller] -> [Service] -> [Repository] -> [Mongoose Model] -> [MongoDB]
   │
   ▼
[notFoundHandler] -> [errorHandler] -> Standardized JSON Error Response
```

---

## 3. Module Boundaries & Port/Hook Decoupling

To keep `middleware/` and core `workspaces/`/`memberships/`/`invitations/` independent of downstream domain modules and avoid circular dependencies, PulseFlow uses two explicit registration ports wired once at startup by `ensureModulesInitialized()` in `src/modules/index.ts`:

### 3.1 `src/shared/context/tenant-resolver.ts`
- **Problem:** `authenticate.ts` and `workspace-context.ts` live in `src/middleware/` and must resolve `User`, `Workspace`, and `WorkspaceMembership` without importing M2 Mongoose models directly.
- **Solution:** Middleware calls `getTenantResolvers()` (`findUserById`, `findWorkspaceById`, `findActiveMembership`). `modules/index.ts` calls `registerTenantResolvers(...)` backed by `userRepository`, `workspaceRepository`, and `membershipRepository`.

### 3.2 `src/modules/workspaces/workspace-hooks.port.ts`
- **Problem:** `workspace.service.ts`, `membership.service.ts`, `invitation.service.ts`, and `team.service.ts` need to bootstrap default statuses/spaces/lists, assemble `/snapshot`, record `ActivityLog` entries, create/mark `Notification` records, remove members from private `Space.memberIds`, and cascade-clean workspace resources on workspace deletion—without tightly coupling to all M3 modules.
- **Solution:** `WorkspaceHooks` interface provides default no-op fallbacks and is populated via `registerWorkspaceHooks(...)` inside `ensureModulesInitialized()` in `src/modules/index.ts`:
  - `bootstrapWorkspaceDefaults` -> creates 4 default `CustomStatus` docs + initial `Space` + initial `List`.
  - `getWorkspaceSnapshotData` -> aggregates visible spaces, folders, lists, batch-hydrated tasks, statuses, custom fields, user notifications, docs, goals, forms, dashboards, and recent comments.
  - `recordActivity` -> delegates to `activity-logs`.
  - `createNotification` & `markInvitationNotificationsRead` -> delegates to `notifications`.
  - `cleanupMemberFromSpaces` -> removes deactivated/removed member from `Space.memberIds`.
  - `cleanupWorkspaceResources` -> atomically deletes all workspace child collections when an `OWNER` deletes a workspace.

---

## 4. Domain Modules Inventory (27 Modules)

| Group | Modules (`src/modules/*`) |
| :--- | :--- |
| **Identity & Auth** | `auth`, `users` |
| **Tenancy & People** | `workspaces`, `memberships`, `invitations`, `member-tags`, `teams`, `chat` |
| **Hierarchy & Config** | `spaces`, `folders`, `lists`, `custom-statuses`, `custom-fields` |
| **Task Execution** | `tasks` (`Task` + `TaskDependency`), `subtasks`, `comments`, `attachments` |
| **Time & Insights** | `time-tracking`, `notifications`, `activity-logs`, `dashboards`, `search`, `automations` |
| **Collaboration** | `documents`, `goals`, `forms` (`Form` + `FormSubmission`), `whiteboards` |

---

## 5. Transaction Boundaries (`src/shared/utils/transaction.ts`)

Multi-document atomic mutations execute inside `withTransaction(async (session) => { ... })`, which starts a Mongoose `ClientSession` and executes `session.withTransaction(...)`:
1. **Workspace Onboarding (`POST /workspaces`):** `Workspace` + `OWNER` `WorkspaceMembership` + 4 `CustomStatus` + `Space` + `List` + `User.hasCompletedOnboarding` + `ActivityLog`.
2. **Ownership Transfer (`POST /workspaces/:id/transfer-ownership`):** Demote current `OWNER` -> `ADMIN`, promote target `ACTIVE` member -> `OWNER`, update `Workspace.ownerId`, write `ActivityLog`.
3. **Workspace Deletion (`DELETE /workspaces/:id`):** Archive `Workspace`, revoke pending invitations, delete all workspace child documents, write `ActivityLog`.
4. **Invitation Acceptance (`POST /invitations/accept`):** Atomically transition `PENDING -> ACCEPTED`, create user (if new) or mark onboarding complete, upsert `ACTIVE` membership, `$inc Workspace.memberCount`, add to `Team`s, mark `WORKSPACE_INVITE` notifications read, write `ActivityLog`.
5. **Member Deactivation / Removal:** Update/delete membership, `$inc Workspace.memberCount` (-1), remove from `Team`s (reassigned lead fallback if needed), pull from `Space.memberIds`, write `ActivityLog`.
6. **Email Verification & Password Reset / Change:** Atomically consume single-use token, update user `emailVerified` or `passwordHash`, and revoke refresh tokens.
7. **Hierarchy Cascades:** `deleteSpace`, `deleteFolder`, `deleteList`, `updateList` (propagating `spaceId`/`folderId` to tasks), and `deleteStatus` (reassigning tasks to fallback status and pulling status IDs from Workspace/Space/List).
8. **Tasks, Comments, Attachments, Time Entries, Forms:** Atomic `Workspace.taskSeq` `$inc`, `List.taskCount` `$inc`, `Task.commentCount` / `Task.attachmentCount` `$inc`, `Task.loggedMinutes` aggregation recomputation, and `FormSubmission` + mapped `Task` + `Form.submissionCount` `$inc`.

*(Note: `withTransaction` includes a non-production/non-test fallback ONLY if a standalone local `mongod` returns error code 20; in test and production, real replica-set transactions are strictly required.)*

---

## 6. Infrastructure Adapters (`src/infrastructure/`)

- **Cache (`infrastructure/cache/`):** `ICacheProvider` backed by `RedisCacheProvider` (`ioredis` when `REDIS_URL` is configured, degrading safely if Redis drops) or `MemoryCacheProvider` (default). Uses `pf:ws:<workspaceId>:*` prefixes for tenant-safe invalidation.
- **Storage (`infrastructure/storage/`):** `IStorageProvider` backed by `LocalDiskStorageProvider` (stores under `STORAGE_LOCAL_DIR`, outside `src/` and never served via `express.static`) or `CloudinaryStorageProvider` (`type: "authenticated"` signed delivery when `STORAGE_PROVIDER=cloudinary` and `CLOUDINARY_*` vars are set).
- **Email (`infrastructure/email/`):** `EmailService` resolves SMTP transport (`SMTP_HOST/USER/PASS`), falls back to Gmail (`USEREMAIL/EMAILPASSWORD`), and captures emails in an in-memory outbox in `NODE_ENV=test` or when credentials are unset.
- **Logging (`infrastructure/logging/`):** Pino logger + `pino-http` censoring tokens, cookies, passwords, and OTPs.
