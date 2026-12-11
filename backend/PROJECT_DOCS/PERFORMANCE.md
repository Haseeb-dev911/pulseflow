# Performance & Scalability — PulseFlow Backend

## 1. Tenant-Aware Caching (`src/infrastructure/cache/`)

PulseFlow abstracts caching behind `ICacheProvider` (`get`, `set`, `del`, `delByPrefix`, `ping`, `disconnect`):

- **`RedisCacheProvider` (`ioredis`):** Selected at startup (`initCache()`) when `REDIS_URL` is non-empty and `connect()` succeeds. Configured with `lazyConnect: true`, `maxRetriesPerRequest: 2`, `enableReadyCheck: true`, and bounded retry backoff (`<= 1000ms`, max 3 retries). If Redis fails or disconnects, reads/writes degrade safely to no-ops (`isAvailable = false`) without crashing API requests. Prefix invalidation uses non-blocking `SCAN` (`COUNT 100`) instead of `KEYS`.
- **`MemoryCacheProvider`:** Default provider when `REDIS_URL` is blank (or Redis connection fails at startup), storing JSON-serialized entries with lazy TTL eviction.

### Key Isolation & Invalidation
- **Key Helpers (`infrastructure/cache/index.ts`):**
  - `workspaceCacheKey(workspaceId, resource)` -> `pf:ws:${workspaceId}:${resource}`
  - `userWorkspaceCacheKey(workspaceId, userId, resource)` -> `pf:ws:${workspaceId}:u:${userId}:${resource}`
- **Cached Resources:**
  - `CustomStatusService.listStatuses`: caches workspace statuses under `pf:ws:${workspaceId}:statuses` (`120s` TTL) and filters by `spaceId` in-memory.
  - `CustomFieldService.listCustomFields`: caches workspace fields under `pf:ws:${workspaceId}:custom-fields` (`120s` TTL) and filters by `spaceId` in-memory.
- **ACL-Filtered Endpoints Bypass Shared Workspace Keys:** User-scoped and private-space-filtered endpoints (`GET /snapshot`, `GET /notifications`, `GET /time-entries`, `GET /search`) compute results directly from tenant/user-scoped indexed queries so private spaces or another user's notifications can never leak across tenants or users.
- **Prefix Invalidation:** `invalidateWorkspaceCache(workspaceId)` calls `delByPrefix("pf:ws:${workspaceId}:")` on mutations across workspaces, memberships, invitations, teams, spaces, folders, lists, statuses, custom fields, tasks, subtasks, comments, attachments, time entries, dashboards, documents, goals, and forms.

---

## 2. Database Indexing & Query Optimization

- **Compound Tenant Indexes:** Every workspace-owned collection leads compound indexes with `workspaceId: 1` (e.g., Tasks `{ workspaceId: 1, listId: 1, isArchived: 1, statusId: 1, order: 1 }`, Memberships `{ workspaceId: 1, userId: 1 }`, Notifications `{ recipientId: 1, workspaceId: 1, isArchived: 1, isRead: 1, createdAt: -1 }`).
- **Full-Text Indexes:** `Task` (`title`, `key`, `tags`) and `Document` (`title`, `excerpt`, `tags`) maintain workspace-prefixed text indexes.
- **Partial Unique Indexes:**
  - `TimeEntry`: `{ workspaceId: 1, userId: 1 }` with `{ endedAt: null }` gives `O(1)` enforcement of single-active-timer without scanning historical entries.
  - `WorkspaceInvitation`: `{ workspaceId: 1, email: 1 }` with `{ status: "PENDING" }` prevents duplicate pending invites while allowing historical records.
- **TTL Background Cleanup:** `RefreshToken` (`+30d`), `EmailVerificationToken` (`+24h`), and `PasswordResetToken` (`+24h`) auto-prune expired records via MongoDB TTL indexes.

---

## 3. N+1 Prevention & Batch Hydration

1. **Task Batch Hydration (`TaskService.hydrateTasks`):**
   - Instead of querying subtasks and dependencies per task, `hydrateTasks(workspaceId, tasks)` executes 2 parallel `$in` queries (`SubtaskModel.find({ workspaceId, taskId: { $in: taskIds } })` and `taskRepository.findDependenciesByTaskIds(workspaceId, taskIds)` with `.lean()`) and groups results in `Map`s in memory.
2. **Snapshot Parallelization (`modules/index.ts` & `workspace.service.ts`):**
   - `GET /workspaces/:workspaceId/snapshot` loads memberships, teams, users, visible spaces, folders, lists, tasks, statuses, custom fields, notifications, docs, goals, forms, dashboards, and recent comments concurrently via `Promise.all(...)`, then derives `teamIds` and `UserSummaryDto` in memory maps.
3. **Lean Projections for Internal Joins & Cascades:**
   - `CommentService.listRecentWorkspaceComments` fetches `{ _id: 1, key: 1, title: 1 }` via `.lean()`.
   - `TimeEntryService.getLedTeamUserIds` fetches `{ leadId: 1, memberIds: 1 }` via `.lean()`.
   - Cascade deletes in `SpaceService`, `FolderService`, `ListService`, and `TaskService` select only `{ _id: 1 }` or `{ storageKey: 1 }` via `.lean()`.
4. **Denormalized Counters:** `Workspace.memberCount`, `Workspace.taskSeq`, `List.taskCount`, `Task.commentCount`, `Task.attachmentCount`, `Task.loggedMinutes`, and `Form.submissionCount` avoid expensive `countDocuments()`/`$sum` scans on list views while remaining transactionally consistent on writes.

---

## 4. Connection Pooling & Pagination Bounds

- **MongoDB Pool (`src/config/db.ts`):** `maxPoolSize: 20`, `serverSelectionTimeoutMS: 10000`.
- **Pagination Guardrails (`src/shared/utils/pagination.ts`):** All list endpoints clamp `limit` to `1..100` (default `20`); search clamps `limit` to `1..50` (default `10`).
