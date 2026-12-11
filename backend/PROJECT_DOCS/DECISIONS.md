# Architectural Decision Records (ADRs) — PulseFlow Backend

---

## ADR-001: TypeScript Modular Monolith
- **Context:** PulseFlow needed a scalable, strictly typed backend supporting 23 interconnected domain modules and multi-document ACID transactions across boundaries (workspace onboarding, invitation acceptance, task mutations, status deletion, form submission).
- **Decision:** Build a TypeScript (`NodeNext` ESM, `strict: true`) Modular Monolith under `backend/src/modules/` with port/hook decoupling (`tenant-resolver.ts`, `workspace-hooks.port.ts`).
- **Consequences:** Zero distributed transaction overhead, single build/deploy artifact (`dist/server.js`), strict module isolation without circular imports, and clean extraction paths if any module later needs independent scaling.

---

## ADR-002: Express 5 Getter-Only `req.query` -> `req.validated*` & In-Place Sanitization
- **Context:** Express `^5.2.1` defines `req.query` as a getter-only property on `IncomingMessage`. Classic Express 4 middleware that writes `req.query = ...` (like `express-mongo-sanitize` or naive Zod wrappers) throws `TypeError: Cannot set property query of #<IncomingMessage> which has only a getter`.
- **Decision:**
  - `validate.ts` stores Zod-parsed outputs on `req.validatedBody`, `req.validatedQuery`, and `req.validatedParams` (`src/shared/types/express.d.ts`).
  - `sanitize.ts` recursively strips `$`-prefixed keys, prototype-pollution keys, and NUL bytes **in-place** inside existing objects/arrays without reassigning `req.query`.
- **Consequences:** Full Express 5 compatibility with zero runtime `TypeError`s and preserved strict TypeScript typing via `getValidatedBody<T>()`, `getValidatedQuery<T>()`, and `getValidatedParams<T>()`.

---

## ADR-003: `WorkspaceMembership`-Only RBAC (No Global User Role)
- **Context:** Users can belong to multiple workspaces simultaneously with different roles (e.g., `OWNER` of Workspace A, `GUEST` of Workspace B). Reading a role off `User` causes cross-tenant privilege escalation or stale role bugs.
- **Decision:** `User` stores no authorization role (`toUserDto` sets `role: "MEMBER"` strictly as a display fallback). Every workspace-scoped route loads `{ workspaceId, userId, inviteStatus: "ACTIVE" }` from `WorkspaceMembership` inside `workspaceContext` and checks `ROLE_PERMISSIONS` (5 roles, 37 permissions).
- **Consequences:** Complete multi-tenant role isolation and exact 1:1 parity with `frontend/src/features/permissions/permissions.ts`.

---

## ADR-004: Standalone Collections vs Bounded Embedded Arrays
- **Context:** Embedding unbounded lists of subtasks, comments, attachments, time entries, activity logs, notifications, or form submissions inside parent MongoDB documents risks hitting the 16 MB BSON limit and causes write-lock contention.
- **Decision:** Store high-cardinality entities as standalone collections (`subtasks`, `task_dependencies`, `comments`, `attachments`, `time_entries`, `activity_logs`, `notifications`, `form_submissions`) with workspace-prefixed indexes. Keep bounded configuration arrays embedded with explicit schema length validators (`<= 20..500`). Use `TaskService.hydrateTasks()` to batch-hydrate `subtasks` and `dependencyTaskIds` into the `TaskDto` API contract.
- **Consequences:** O(1) parent writes, unlimited comment/time/activity growth, and zero breaking changes to frontend `Task` TypeScript types.

---

## ADR-005: HttpOnly Cookie Auth + Rotating Refresh Families + Double-Submit CSRF
- **Context:** Storing JWTs in `localStorage` exposes credentials to XSS. Meanwhile, cross-origin SPA development (`localhost:3000 -> localhost:5000`) with `credentials: "include"` requires CSRF protection without breaking when `document.cookie` cannot read cross-origin cookies.
- **Decision:**
  - Issue `pf_access_token` (`httpOnly`, `15m`) and `pf_refresh_token` (`httpOnly`, `path: "/api/v1/auth"`, `7d`, SHA-256 hashed with `familyId` reuse detection).
  - Issue `pf_csrf_token` (`httpOnly: false`, `sameSite: "lax"`) AND return `csrfToken` in JSON `data` on `/auth/csrf`, `/auth/login`, `/auth/verify-email`, `/auth/refresh`, and unauthenticated `/invitations/accept`. Require `X-CSRF-Token` matching `pf_csrf_token` via `timingSafeCompare` on all mutating endpoints (except documented unauthenticated entrypoints).
- **Consequences:** Strong XSS & CSRF defense, instant session revocation on token reuse, and seamless cross-origin SPA integration.

---

## ADR-006: Attachment Storage Outside App Root + Pluggable Cloudinary Port
- **Context:** Storing user-uploaded files inside `backend/src/` or `frontend/public/` exposes raw files to unauthenticated static access and potential stored XSS.
- **Decision:** Abstract file persistence behind `IStorageProvider` (`upload`, `getStream`, `delete`). Default `LocalDiskStorageProvider` writes UUID-keyed files under `STORAGE_LOCAL_DIR` (never served via `express.static`). `CloudinaryStorageProvider` uses `type: "authenticated"` signed delivery. All downloads route through `/api/v1/workspaces/:workspaceId/attachments/:attachmentId/download` gated by `authenticate` + `workspaceContext` + `task:view` + private-space ACL + `nosniff` + `Content-Disposition: attachment`.
- **Consequences:** Zero unauthenticated file leaks, stored XSS mitigation (plus magic-byte & blocked-extension checks), and zero-code switching between local disk and Cloudinary.

---

## ADR-007: `MongoMemoryReplSet` for Deterministic Transaction Testing
- **Context:** Multi-document ACID transactions require a MongoDB replica set, and local development machines may not have a running `mongod` daemon.
- **Decision:** Configure `tests/setup.ts` with `mongodb-memory-server`'s `MongoMemoryReplSet` (1-node `wiredTiger` replica set) and sync all 26 Mongoose model indexes before tests run.
- **Consequences:** Real ACID transaction testing, real partial unique index (`TimeEntry`, `WorkspaceInvitation`) verification, and zero dependency on external cloud DBs during CI or offline test runs.
