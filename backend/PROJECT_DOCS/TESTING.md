# Testing Guide — PulseFlow Backend

## 1. Test Stack & Lifecycle (`vitest.config.ts`, `tests/setup.ts`)

- **Runner:** Vitest (`^5.1.2`) in `node` environment (`pool: "forks"`, `testTimeout: 30000`, `hookTimeout: 60000`).
- **HTTP Assertions:** Supertest (`^7.3.2`) against `createApp()` (no live port binding needed).
- **Database:** `mongodb-memory-server` (`MongoMemoryReplSet` with 1-node `wiredTiger` replica set) so Mongoose multi-document ACID transactions and partial/unique/text indexes execute identically to MongoDB Atlas—completely offline and deterministic.
- **Lifecycle (`tests/setup.ts`):**
  - Forces `NODE_ENV = "test"` and assigns a per-process temp `STORAGE_LOCAL_DIR` in `os.tmpdir()`.
  - `beforeAll`: initializes `createApp()`, starts `MongoMemoryReplSet`, connects Mongoose, and runs `model.createIndexes()` across all 26 models.
  - `beforeEach`: clears `testEmailOutbox`, resets the cache provider, and empties all MongoDB collections.
  - `afterAll`: disconnects Mongoose, stops `MongoMemoryReplSet`, and removes the temp upload directory.

---

## 2. Test Helpers & Factories (`tests/helpers/`)

- **`TestAgent` (`tests/helpers/test-client.ts`):**
  - Wraps `request.agent(app)` with cookie persistence.
  - Automatically extracts `pf_csrf_token` from `Set-Cookie` headers and attaches `X-CSRF-Token` on mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`).
  - Supports `setAutoAttachCsrf(false)` and `setCsrfToken(...)` for negative CSRF tests, and `bypassRateLimit: false` for rate-limiter tests.
- **Factories (`tests/helpers/factories.ts`):**
  - `createVerifiedUser()` — signs up, extracts 6-digit OTP from `testEmailOutbox`, verifies email, returns authenticated `TestAgent` + `user`.
  - `createWorkspaceWithOwner()` — creates verified owner + workspace + fetches 4 default statuses.
  - `inviteAndAcceptNewMember()` — invites email at specified role, extracts link token from email outbox, accepts as new user.
  - `createTaskViaApi()` — creates a task in a target list.

---

## 3. Test Suites Inventory (15 Files, 78 Tests)

### 3.1 Unit Tests (`tests/unit/` — 26 tests)
- `rbac.test.ts` (9 tests): verifies all 5 roles, exact 37-permission matrix, `hasPermission`, `hasAnyPermission`, `hasAllPermissions`, and `INVITABLE_ROLES` excluding `OWNER`.
- `cycle-detection.test.ts` (5 tests): verifies self-cycles, 2-node/3-node cycles, DAG paths, and diamond graphs in `wouldCreateDependencyCycle()`.
- `duration.test.ts` (3 tests): verifies `calculateDurationMinutes()` rounding and 1-minute minimum clamp.
- `crypto.test.ts` (5 tests): verifies `sha256`, `generateRandomToken`, `generateNumericOtp`, `timingSafeCompare`, and `maskEmail`.
- `cache.test.ts` (4 tests): verifies `MemoryCacheProvider` get/set/del, TTL expiry, prefix invalidation, and `userWorkspaceCacheKey` ACL isolation.

### 3.2 Integration Tests (`tests/integration/` — 39 tests)
- `auth.test.ts` (5 tests): signup/OTP/link verification, login unverified block (`403 EMAIL_NOT_VERIFIED`), refresh rotation, forgot/reset password revoking sessions, change password.
- `workspaces-onboarding.test.ts` (5 tests): onboarding creation (`initialSpace`/`initialList`), `GET /workspaces`, `GET /snapshot` privacy & notification scoping, workspace update, `OWNER` transfer & delete.
- `invitations.test.ts` (6 tests): invite creation + `409 ALREADY_MEMBER`, public preview masking, new-user accept + `409 EMAIL_EXISTS` conflict guard, existing-user email-mismatch `403`, decline, resend rotation & revoke.
- `teams-rbac.test.ts` (4 tests): team member active-membership validation, `MEMBER` RBAC rejection, `OWNER` protection (`PATCH`/`DELETE` member), member removal cleanup from teams/spaces.
- `hierarchy.test.ts` (5 tests): public/private space ACL, folder delete (`deleteLists: false` vs `true`), list move updating task `spaceId`/`folderId`, status deletion reassigning tasks & guarding last status, custom fields CRUD.
- `tasks-dependencies.test.ts` (6 tests): sequential keys (`PF-101`), filter/pagination/batch hydration, `task:assign` check, dependency cycle rejection (`400 DEPENDENCY_CYCLE_DETECTED`), subtask & `@mention` notification creation, attachment magic-byte upload & authorized download.
- `time-tracking.test.ts` (3 tests): single active timer enforcement (`409 ACTIVE_TIMER_EXISTS`), stop timer recomputing `Task.loggedMinutes`, `MANAGER` team-scoped time entry filtering.
- `engagement-modules.test.ts` (5 tests): dashboards + widget ACL, documents CRUD & space ACL, goals & key results, form submission creating mapped tasks, cross-module search + immutable `ActivityLog` enforcement.

### 3.3 Security Tests (`tests/security/security.test.ts` — 10 tests)
1. Cross-workspace IDOR isolation (`403`).
2. Private-space bypass attempts across Space, Task, Comment, Search (`403`).
3. NoSQL injection payloads (`$ne`, `$gt`) stripped in-place on `body` and `query`.
4. Mass-assignment rejection (`.strict()` rejects `role: "OWNER"`, `emailVerified: true`).
5. Privilege escalation (`MEMBER`/`ADMIN` blocked from `OWNER`-only endpoints and `OWNER` assignment).
6. Cross-tenant ObjectId injection (`400 CROSS_TENANT_REFERENCE`).
7. Invalid ObjectId handling (`400`, never `500`).
8. Refresh token reuse detection revoking entire `familyId` (`401 TOKEN_REUSE_DETECTED`).
9. Rate limiting enforcement (`429 RATE_LIMIT_EXCEEDED`).
10. Unauthorized attachment download & blocked dangerous extensions (`.svg`, `.html`).

### 3.4 End-to-End Tests (`tests/e2e/scenarios.test.ts` — 3 tests)
1. **Scenario 1:** Signup -> email OTP verification -> onboarding workspace creation (`OWNER`) -> verify MongoDB docs (`User`, `Workspace`, `WorkspaceMembership`, 4 `CustomStatus`, `Space`, `List`) & `GET /snapshot`.
2. **Scenario 2:** `OWNER` invites new email (`MEMBER`) -> invitation email captured -> recipient previews & accepts -> account created -> active `MEMBER` accesses snapshot.
3. **Scenario 3:** Existing verified user receives invitations -> logs in -> sees `pendingInvitationCount` on `/auth/me`, `/invitations/pending`, and `WORKSPACE_INVITE` notification -> accepts 1st (existing account preserved) and declines 2nd (no membership created).

---

## 4. Canonical Verification Commands

Run from `backend/`:

```bash
npm run typecheck      # tsc --noEmit
npm run lint           # eslint --no-error-on-unmatched-pattern src tests scripts
npm test               # vitest run
npm run test:coverage  # vitest run --coverage
npm run build          # tsc -p tsconfig.build.json
```
