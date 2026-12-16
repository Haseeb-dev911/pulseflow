# PulseFlow — Global Search & Command Center: Codebase Audit

> **Audit Scope & Status:** Read-only architectural, security, database, API, frontend, and QA audit conducted on **2026-12-16**.  
> **Code Freeze Notice:** Zero application source files (`.ts` / `.tsx`) were modified during this audit. All paths, schemas, middleware, RBAC checks, routes, and gaps reported below were verified directly against the current repository.

---

## Executive Summary

PulseFlow already has a partial backend search endpoint (`GET /api/v1/workspaces/:workspaceId/search`) and a client-side `Ctrl+K` / `Cmd+K` dialog (`GlobalSearchDialog`), **but they are currently disconnected and incomplete** compared to a production ClickUp-grade Global Search & Command Center:

- **Frontend `GlobalSearchDialog`** filters only the in-memory Zustand snapshot (`tasks`, `spaces`, `folders`, `lists`, `docs`, `members`) and **never calls** `/api/v1/workspaces/:workspaceId/search`. It has **no Command Center actions**, no `cmdk` / `Command` primitive, no debounced server fetching, no recent searches, no recent item persistence across sessions beyond 5 route visits, and no deep-link support for Goals, Forms, Whiteboards, Dashboards, or Members.
- **Backend `SearchService`** searches only 6 collections (`tasks`, `spaces`, `folders`, `lists`, `docs`, `members`) with unanchored `RegExp` queries, missing `goals`, `forms`, `whiteboards`, `dashboards`, `comments`, and `teams`, **and contains 3 high-priority visibility/correctness bugs**:
  1. **Private Document Leakage:** `DocumentModel.find(...)` checks `spaceId` and `doc:view`, but **does not enforce `visibility: "PRIVATE"` (`authorId` / `collaboratorIds` / `workspace:manage`)**, nor does it filter `isArchived: false`.
  2. **Private-Space Task Visibility Divergence:** `TaskModel.find(...)` filters strictly by `spaceId: { $in: visibleSpaceIds }`, omitting tasks inside private spaces where the user is `assigneeIds` or `reporterId` (unlike `TaskRepository.listPaginated` and `/snapshot`), and omitting `isArchived: false`.
  3. **Archived Folder/List Leakage & Unbounded Member Loading:** `FolderModel` and `ListModel` queries omit `isArchived: false`, and `searchMembers()` loads all workspace memberships and users into Node memory before filtering.

---

## 1. Existing Architecture Findings

### 1.1 Backend Architecture (Verified)
- **Architectural Pattern:** Strict TypeScript ESM (`NodeNext`) Modular Monolith under `backend/src/modules/` with Express 5, Mongoose 9, and MongoDB Replica Set (`withTransaction`).
- **Standard Request Pipeline (`app.ts` + module routers):**
  1. Global middleware (`app.ts`): `requestIdMiddleware` -> `createHttpLogger()` -> `helmet` -> `cors` -> `cookieParser` -> `express.json("2mb")` -> `sanitizeRequest` (strips `$` keys, prototype pollution keys, and NUL bytes in-place) -> `globalRateLimiter` (`300 / 15m` default) -> `csrfProtection`.
  2. Route middleware: `authenticate` (HttpOnly `pf_access_token` cookie; Bearer allowed in `NODE_ENV=test`) -> `workspaceContext` (validates 24-hex `:workspaceId`, loads active non-archived `Workspace` + `ACTIVE` `WorkspaceMembership` including `role`, `customTagId`, `customPermissions`) -> `requirePermission(...)` (`authorize.ts` evaluating `resolveEffectivePermissions(req.membership)`) -> `validate({ params, query, body })` (Zod `.strict()` storing results on `req.validated*` for Express 5 compatibility).
- **Existing Search Module (`backend/src/modules/search/`):** **Partially Implemented**
  - `search.routes.ts` exposes `GET /api/v1/workspaces/:workspaceId/search` gated by `authenticate`, `workspaceContext`, `requirePermission("workspace:view")`, and `validate`.
  - `search.validation.ts` allows only `{ q: string (max 200, default ""), limit: number (1..50, default 10) }`.
  - `search.controller.ts` passes `req.membership!` (`RbacSubject` with effective permission overrides) to `searchService.searchWorkspace(...)`.
  - `search.service.ts` executes parallel queries across `Space`, `Task` (hydrated via `taskService.hydrateTasks`), `Folder`, `List`, `Document`, and `WorkspaceMembership` + `User` + `Team`.
  - **Missing in Search Module:** dedicated `search.repository.ts`, recent-search / recent-item storage, pagination (`page`/`cursor`), entity-type filtering (`types`), relevance ranking/normalization, text-index queries, and coverage of `Goal`, `Form`, `Whiteboard`, `Dashboard`, `Comment`, `Team`, and `ChatRoom`.

### 1.2 Frontend Architecture (Verified)
- **Routing & App Shell:** Next.js `16.5.1` App Router (`src/app/(app)/layout.tsx` -> `AppShell` -> `AppShellInner` in `src/components/layout/app-shell.tsx`).
- **Existing Shortcut & Triggers:**
  - `AppShellInner` binds `Ctrl+K` / `Cmd+K` (`window.addEventListener("keydown", ...)`) to toggle `searchOpen` and mounts `<GlobalSearchDialog>` alongside `<QuickCreateDialog>` and `<SocketSyncProvider>`.
  - `TopHeader` (`src/components/layout/top-header.tsx`) renders a `Search` trigger button displaying the `Ctrl K` keycap badge, `+` Quick Create trigger, live active timer pill, `NotificationsPopover`, `ThemeToggle`, and `UserProfileMenu`.
- **Installed UI Primitives (`src/components/ui/`):** 16 components exist (`avatar`, `badge`, `button`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `input`, `label`, `popover`, `select`, `separator`, `sheet`, `skeleton`, `sonner`, `tabs`, `textarea`, `tooltip`).
  - **Important Missing Primitive:** `cmdk` is **not** installed in `frontend/package.json` and `src/components/ui/command.tsx` does **not** exist.
- **State & API Client (`src/features/workspace/`, `src/lib/api-client.ts`):**
  - `apiClient` handles `credentials: "include"`, `X-CSRF-Token`, single-flight 401 token refresh, `AbortSignal`, DevTools/terminal error logging, and friendly error sanitization.
  - `workspace-service.ts` currently **has no `searchWorkspace()` method**; `GlobalSearchDialog` is **client-only** (`useWorkspaceStore` arrays), causing discrepancies whenever data exceeds snapshot scope or sits in archived/private filters.
- **Navigation & Recents (`src/config/navigation.ts`, `src/features/navigation/hooks/use-navigation-state.ts`):**
  - `PRIMARY_NAV_ITEMS` defines all 12 protected routes (`/home`, `/inbox`, `/my-tasks`, `/spaces`, `/dashboards`, `/docs`, `/goals`, `/whiteboards`, `/forms`, `/time-tracking`, `/people`, `/settings`) with `requiredPermission`.
  - `useNavigationStore` (`localStorage["pulseflow-nav-state"]`) persists `favorites` (max 8) and `recentVisits` (max 5 route-level visits updated by `AppShellInner`), not workspace-scoped recent searches or recently opened entities (tasks, docs, goals, boards, etc.).

---

## 2. Relevant File Paths & Implementation Status Matrix

### 2.1 Backend Files & Models
| Area | Exact File / Model | Current Status | Notes for Global Search & Command Center |
| :--- | :--- | :--- | :--- |
| **Search API** | `backend/src/modules/search/search.{routes,validation,controller,service}.ts` | `PARTIAL` | Exists at `/api/v1/workspaces/:workspaceId/search`; needs repository layer, ACL fixes, new entity types, ranking, & pagination |
| **Tasks** | `backend/src/modules/tasks/task.model.ts` (`TaskModel`, `tasks`), `task.service.ts` | `IMPLEMENTED` | Has text index `{ workspaceId: 1, title: "text", key: "text", tags: "text" }`; ACL = space access OR `assigneeIds` OR `reporterId` |
| **Comments** | `backend/src/modules/comments/comment.model.ts` (`CommentModel`, `comments`) | `IMPLEMENTED (Not Searchable Yet)` | Holds `body`, `taskId`, `authorId`; inherits visibility from parent `Task` |
| **Spaces / Folders / Lists** | `space.model.ts` (`spaces`), `folder.model.ts` (`folders`), `list.model.ts` (`lists`) | `IMPLEMENTED (Partial in Search)` | Spaces/Folders/Lists lack `isArchived: false` filter in `search.service.ts`; lack text/search-optimized indexes |
| **Docs** | `backend/src/modules/documents/document.model.ts` (`DocumentModel`, `documents`), `document.repository.ts` | `IMPLEMENTED (Bug in Search)` | Has `visibility: "WORKSPACE" \| "PRIVATE"`, `authorId`, `collaboratorIds`, and text index `{ workspaceId: 1, title: "text", excerpt: "text", tags: "text" }` |
| **Goals** | `backend/src/modules/goals/goal.model.ts` (`GoalModel`, `goals`), `goal.repository.ts` | `IMPLEMENTED (Not in Search)` | Has `visibility: "WORKSPACE" \| "TEAM" \| "PRIVATE"`, `ownerId`, `memberIds`, `teamId`, `spaceId`, `keyResults[].title` |
| **Forms** | `backend/src/modules/forms/form.model.ts` (`FormModel`, `forms`) | `IMPLEMENTED (Not in Search)` | Workspace/space-scoped (`spaceId`, `isArchived`, `isPublished`, `publicSlug`) |
| **Whiteboards** | `backend/src/modules/whiteboards/whiteboard.model.ts` (`WhiteboardModel`, `whiteboards`) | `IMPLEMENTED (Not in Search)` | Mirrors Docs ACL (`visibility: "WORKSPACE" \| "PRIVATE"`, `authorId`, `collaboratorIds`, `spaceId`) |
| **Dashboards** | `backend/src/modules/dashboards/dashboard.model.ts` (`DashboardModel`, `dashboards`) | `IMPLEMENTED (Not in Search)` | Scoped by `isShared: true` OR `createdById === userId` |
| **Members, Tags & Teams** | `membership.model.ts`, `user.model.ts`, `member-tag.model.ts`, `team.model.ts` | `IMPLEMENTED (Partial in Search)` | Members searched in-memory without `customTag`; `teams` not searched |
| **Chat** | `chat-room.model.ts` (`chat_rooms`), `chat-message.model.ts` (`chat_messages`) | `IMPLEMENTED (Not in Search)` | Strictly scoped to `participantIds: userId` |
| **RBAC & Middleware** | `backend/src/shared/constants/rbac.ts`, `middleware/authorize.ts`, `middleware/workspace-context.ts` | `IMPLEMENTED` | Evaluates 5 roles, 37 permissions + `customPermissions: { grant, deny }` |

### 2.2 Frontend Files
| File | Current Status | Notes |
| :--- | :--- | :--- |
| `frontend/src/components/layout/app-shell.tsx` | `IMPLEMENTED` | Global `Ctrl+K` / `Cmd+K` listener, `GlobalSearchDialog`, `QuickCreateDialog` orchestration |
| `frontend/src/components/layout/top-header.tsx` | `IMPLEMENTED` | Search button (`onOpenSearch`), Quick Create button, Timer stop pill, `ThemeToggle` |
| `frontend/src/components/layout/global-search-dialog.tsx` | `PARTIAL (Client-Only)` | Filters Zustand state locally; ignores API endpoint, omits modules & command actions |
| `frontend/src/components/layout/quick-create-dialog.tsx` | `IMPLEMENTED` | Reusable creation dialog for `task`, `space`, `folder`, `list` supporting `defaultTab` |
| `frontend/src/components/layout/workspace-switcher.tsx` | `IMPLEMENTED` | Calls `switchWorkspace` & `createWorkspace` |
| `frontend/src/components/providers/theme-provider.tsx` | `IMPLEMENTED` | `useTheme()` exposes `theme`, `resolvedTheme`, `setTheme`, `toggleTheme` |
| `frontend/src/config/navigation.ts` | `IMPLEMENTED` | Canonical `PRIMARY_NAV_ITEMS` with RBAC `requiredPermission` |
| `frontend/src/features/permissions/{permissions,use-permission,permission-guard}.ts` | `IMPLEMENTED` | Effective permission helpers (`usePermissionCheck`, `can`) mirroring backend |
| `frontend/src/features/workspace/services/workspace-service.ts` | `MISSING searchWorkspace` | Needs typed `searchWorkspace()` service function |
| `frontend/src/features/workspace/store/workspace-store.ts` | `IMPLEMENTED` | Holds active workspace data & action methods reusable by Command Center |
| `frontend/src/components/ui/command.tsx` | `MISSING` | `cmdk` / shadcn `Command` primitive not yet installed |

---

## 3. Existing APIs Reusable by Global Search & Command Center

The Command Center requires **zero duplicated business-logic endpoints** for mutations—every action maps directly to an existing validated backend endpoint and permission:

| Command Category | Command Action | Reusable Backend Endpoint | Required Permission | Reusable Frontend Handler / UI |
| :--- | :--- | :--- | :--- | :--- |
| **Search** | Query workspace resources | `GET /workspaces/:workspaceId/search` *(after upgrade)* | `workspace:view` | New `workspaceService.searchWorkspace()` |
| **Create Task** | Quick create task | `POST /workspaces/:workspaceId/tasks` | `task:create` (+ `task:assign` if assignees) | `openQuickCreate("task")` / `useWorkspaceStore.createTask` |
| **Create Hierarchy** | Create Space / Folder / List | `POST .../spaces`, `.../folders`, `.../lists` | `space:create`, `folder:create`, `list:create` | `openQuickCreate("space" \| "folder" \| "list")` |
| **Create Doc** | New Document | `POST /workspaces/:workspaceId/documents` | `doc:create` | `docService.createDocument` -> `router.push("/docs?docId=...")` |
| **Create Goal** | New Goal / OKR | `POST /workspaces/:workspaceId/goals` | `goal:manage` | Open `GoalFormDialog` or navigate `/goals?create=1` |
| **Create Form** | New Intake Form | `POST /workspaces/:workspaceId/forms` | `form:manage` | Navigate `/forms?create=1` or open `FormBuilderSheet` |
| **Create Whiteboard** | New Whiteboard | `POST /workspaces/:workspaceId/whiteboards` | `doc:create` | `whiteboardService.createWhiteboard` -> `/whiteboards?boardId=...` |
| **Create Dashboard** | New Dashboard | `POST /workspaces/:workspaceId/dashboards` | `dashboard:create` | `useWorkspaceStore.createDashboard` -> `/dashboards?dashboardId=...` |
| **Create Team** | New Team | `POST /workspaces/:workspaceId/teams` | `team:manage` | Navigate `/people?action=new-team` |
| **Invite Member** | Send Workspace Invite | `POST /workspaces/:workspaceId/invitations` | `member:invite` | Open `InviteMemberDialog` globally or navigate `/people?action=invite` |
| **Workspace** | Switch Active Workspace | `GET /workspaces`, `GET /workspaces/:workspaceId/snapshot` | `workspace:view` | `useWorkspaceStore.switchWorkspace(id)` |
| **Navigation** | Go to Module / Settings | Client Next.js `router.push(...)` | Module's `requiredPermission` | `PRIMARY_NAV_ITEMS` (`src/config/navigation.ts`) |
| **Appearance** | Switch Light / Dark / System | Client-side `ThemeProvider` | Authenticated user | `useTheme().setTheme(...)` / `toggleTheme()` |
| **Utilities** | Mark notifications read / Stop timer | `POST .../notifications/mark-all-read`, `POST .../time-entries/:id/stop` | `workspace:view`, `time:track` | `useWorkspaceStore.markAllNotificationsRead`, `stopTimer` |

---

## 4. Missing Functionality Breakdown

### 4.1 Missing Backend Components
1. **`search.repository.ts`:** `search` currently violates the repository pattern (`routes -> controller -> service -> repository -> model`) by querying Mongoose models directly inside `search.service.ts`.
2. **ACL Parity & Bug Fixes in `SearchService`:**
   - Enforce `Document.visibility: "PRIVATE"` (`authorId` / `collaboratorIds` / `workspace:manage`) and `isArchived: { $ne: true }`.
   - Enforce `Task` private-space exception (`assigneeIds: userId` OR `reporterId: userId`) and `isArchived: { $ne: true }`, even when `visibleSpaceIds` is empty.
   - Enforce `isArchived: { $ne: true }` on `Space`, `Folder`, `List`.
3. **Additional Searchable Entities:** Add ACL-safe queries for `Goal`, `Form`, `Whiteboard`, `Dashboard`, `Comment` (task-ACL inherited), and `Team`, plus searching members by `MemberTag.name`.
4. **Pagination, Type Filtering & Relevance Ranking:** Current endpoint returns unpaginated per-bucket slices without `types`, `page`, `total` counts, or normalized scoring/snippets.
5. **Recent Searches / Recent Items Endpoint (Optional Backend Sync vs Local):** Currently no backend schema exists for user/workspace search history or recently viewed entities (`user_recent_items` / `search_history`), if cross-device persistence is desired alongside instant `localStorage` recents.

### 4.2 Missing Frontend Components
1. **`cmdk` / `Command` UI Primitive (`src/components/ui/command.tsx`):** Not installed; `GlobalSearchDialog` relies on manual flat-array `selectedIndex` state.
2. **Server-Backed Search Service & Debounced Hook (`useGlobalSearch`):** No `workspaceService.searchWorkspace()`, no `300ms` debounce, no `AbortController` race cancellation, and no loading/error states inside the dialog.
3. **Unified Command Center Registry (`src/features/search/command-registry.ts`):** Needs RBAC-gated command definitions (`Navigation`, `Create`, `Workspace Switch`, `Theme`, `Quick Utilities`) and optional `>` / `/` mode prefix support (similar to ClickUp / VS Code).
4. **Workspace-Scoped Recent Searches & Recent Entities Store:** Needs per-workspace `localStorage` (or API-synced) history of recent queries and recently opened items (Task, Doc, Goal, Form, Whiteboard, Space, List).
5. **Deep-Link Query Parameter Handling in Destination Pages:**
   - Currently supported: `/spaces?spaceId=&listId=&taskId=` and `/docs?docId=`.
   - **Missing deep-link selection** in destination pages for: `/goals?goalId=`, `/forms?formId=`, `/whiteboards?boardId=`, `/dashboards?dashboardId=`, `/people?memberId=&teamId=`, `/inbox?roomId=`.

---

## 5. Permission, Privacy & Security Audit

Every single item returned by Global Search **and** every Command Center action must obey PulseFlow's workspace-scoped RBAC + Resource ACL invariants:

| Resource | RBAC Gate (`hasPermission(subject, ...)`) | Resource / Private ACL Condition (unless noted) | Security Gaps in Current Search |
| :--- | :--- | :--- | :--- |
| **Workspace Switch** | Active membership (`findActiveByUser`) | Must only list non-archived workspaces where `membership.inviteStatus === "ACTIVE"` | Safe (handled by `/workspaces`) |
| **Spaces** | `space:view` | `!space.isPrivate` OR `canManageWorkspace` OR `space.memberIds` includes `userId`; `!isArchived` | `search.service.ts` ignores `isArchived` |
| **Folders & Lists** | `space:view` | `spaceId` must be in `visibleSpaceIds`; `!isArchived` | `search.service.ts` ignores `isArchived` |
| **Tasks** | `task:view` | `isArchived !== true` AND (`spaceId` in `visibleSpaceIds` OR `assigneeIds` includes `userId` OR `reporterId === userId`) | **Bug:** drops assigned/created tasks in private spaces & leaks archived tasks |
| **Comments** | `task:view` | Parent `Task` must pass Task ACL above | Not searchable yet |
| **Docs** | `doc:view` | `isArchived !== true` AND (`spaceId === null` OR `spaceId` in `visibleSpaceIds`) AND (`visibility !== "PRIVATE"` OR `authorId === userId` OR `collaboratorIds` includes `userId` OR `canManageWorkspace`) | **CRITICAL LEAK:** `search.service.ts` leaks all `PRIVATE` docs to any user with `doc:view`! |
| **Whiteboards** | Backend: `doc:view` *(Frontend nav bug noted below)* | `isArchived !== true` AND (`spaceId === null` OR `spaceId` in `visibleSpaceIds`) AND (`visibility !== "PRIVATE"` OR `authorId === userId` OR `collaboratorIds` includes `userId` OR `canManageWorkspace`) | Not searchable yet. **Note:** `navigation.ts:111` gates `/whiteboards` on `workspace:view`, whereas `whiteboard.routes.ts:41` enforces `doc:view` — Command Center should require `doc:view` to match backend! |
| **Goals** | `goal:view` | `isArchived !== true` AND (`spaceId === null` OR `spaceId` in `visibleSpaceIds`) AND (`canManageWorkspace` OR `visibility === "WORKSPACE"` OR `ownerId === userId` OR `memberIds` includes `userId` OR (`visibility === "TEAM"` AND `teamId` in `userTeamIds`)) | Not searchable yet |
| **Forms** | `form:view` | `isArchived !== true` AND `spaceId` in `visibleSpaceIds` (note: do NOT expose `FormSubmission` answers to users lacking `form:view`, and never leak form `publicSlug`/answers across tenants) | Not searchable yet |
| **Dashboards** | `dashboard:view` | `isShared === true` OR `createdById === userId` (even `canManageWorkspace` should respect personal unshared dashboards if matching `dashboardRepository.findVisibleForUser`) | Not searchable yet |
| **Members & Teams** | `member:view` | `inviteStatus === "ACTIVE"` inside `workspaceId` | `GUEST` correctly blocked (`member:view` is false), **unless** overridden via `customPermissions.grant` (handled if `hasPermission(subject, ...)` is used) |
| **Chat Rooms / Messages** | `workspace:view` | Strictly `participantIds` includes `userId` (no `workspace:manage` override for private DMs!) | Not searchable yet |

### Query & Input Security Controls
- **NoSQL Injection & ReDoS Protection:** Express 5 `sanitizeRequest` strips `$`-keys; `escapeRegex()` already escapes metacharacters, **but** long `200`-char regexes on `Content`/`Body` strings can still degrade event-loop performance—prefer `$text` search (with safe tokenization) or bounded anchored regexes on short indexed fields (`title`, `name`, `key`, `tags`).
- **Workspace Isolation:** Every MongoDB query **must** retain leading `workspaceId` equality; never query `User` globally (restrict to `userIds` of `ACTIVE` workspace memberships).
- **Rate Limiting:** Reuse `globalRateLimiter` or apply a dedicated read limiter (`e.g. 120 req / 1m`) if rapid typing hits `/search` without frontend debouncing.

---

## 6. Search Architecture Proposal (MongoDB / Mongoose)

PulseFlow does **not** need Elasticsearch or an external search cluster at current workspace scale (MongoDB Atlas / `MongoMemoryReplSet` is sufficient and keeps tenant isolation + transactional consistency single-hop).

### 6.1 Searchable Collections & Target Fields
| Collection | Searchable Fields | Result Link Target |
| :--- | :--- | :--- |
| `tasks` | `key` (exact/prefix boost), `title`, `tags` | `/spaces?spaceId=...&listId=...&taskId=...` |
| `spaces` | `name`, `description` | `/spaces?spaceId=...` |
| `folders` | `name`, `description` | `/spaces?spaceId=...` *(or `&folderId=`)* |
| `lists` | `name`, `description` | `/spaces?spaceId=...&listId=...` |
| `documents` | `title`, `excerpt`, `tags` *(avoid full `500KB` `content` regex scans)* | `/docs?docId=...` |
| `goals` | `title`, `description`, `keyResults.title` | `/goals?goalId=...` |
| `forms` | `title`, `description`, `publicSlug` | `/forms?formId=...` |
| `whiteboards` | `title`, `description` | `/whiteboards?boardId=...` |
| `dashboards` | `name`, `description` | `/dashboards?dashboardId=...` |
| `comments` | `body` | `/spaces?spaceId=...&listId=...&taskId=...` |
| `teams` | `name`, `description` | `/people?teamId=...` |
| `memberships` + `users` + `member_tags` | `user.name`, `user.email`, `user.title`, `customTag.name` | `/people?memberId=...` |

### 6.2 Search Normalization, Scoring & Pagination
- **Two Retrieval Modes in `SearchRepository`:**
  1. **Unified Ranked Feed (`types` omitted or comma-separated):** Query permitted collections in parallel (`limit` per bucket bounded), normalize into a unified `SearchHitDto[]` with a lightweight relevance score (`exact key/title match: 100`, `prefix match: 80`, `substring/text-score match: 40..60`, plus recency tie-breaker), sort descending, slice `(page - 1) * limit .. page * limit`, and return per-type `counts` alongside `PaginationMeta`.
  2. **Typed Tab / Drill-Down (`types=TASK` / `DOC` / etc.):** Query only the requested collection with exact MongoDB `skip`/`limit`/`countDocuments` for true deep pagination.
- **Query Execution Strategy (MongoDB Text vs Prefix/Substring):**
  - Use **$text search (`$meta: "textScore"`)** on `tasks` and `documents` when `term.length >= 3` and doesn't look like a task-key fragment (`PF-` / partial words), combined with an indexed prefix/equality fallback on `Task.key` (`^TERM`, using `{ workspaceId: 1, key: 1 }`) so `PF-101` or `101` matches instantaneously.
  - Because MongoDB Atlas Search (`$search`) runs exclusively on Atlas M10+/Shared clusters and **is not supported by `MongoMemoryReplSet`** in Vitest tests, encapsulate query building inside `SearchRepository` behind an internal query helper so future `$search` adoption can swap in behind a feature flag (`SEARCH_ENGINE=mongodb|atlas`) without altering controllers, services, DTOs, or test contracts.

### 6.3 Recent Searches & Recent Items Architecture
- **Phase A (Zero New Collections — Recommended First):**
  - Persist `recentSearches` (up to `8` per `{ userId, workspaceId }`) and `recentItems` (up to `10` recently opened entities with `{ id, type, title, subtitle, href, openedAt }`) in a workspace-scoped Zustand/localStorage store (`pulseflow-command-center:${userId}:${workspaceId}`).
  - **Security Rule:** When rendering `recentItems`, cross-check against `useWorkspaceStore` / permission hooks (`can(...)`) or filter archived/removed entities so revoked access hides stale recent items from suggestions; clicking an item always triggers server authorization on navigation.
- **Phase B (Optional Cross-Device Sync Later):** Add lightweight `user_workspace_history` collection (`{ workspaceId, userId, kind: "SEARCH" | "ITEM", entityType?, entityId?, query?, updatedAt }` with `{ workspaceId: 1, userId: 1, kind: 1, updatedAt: -1 }` and bounded cap of 20 docs pruned on write) if multi-device sync is needed.

---

## 7. Proposed API Contracts

### 7.1 `GET /api/v1/workspaces/:workspaceId/search` (Enhanced — Backward Compatible Option)
- **Auth & Middleware:** `authenticate` -> `workspaceContext` -> `requirePermission("workspace:view")` -> `validate`.
- **Query Params (`searchQuerySchema`):**
  - `q`: `string` (`trim`, `max(200)`, optional `default("")`)
  - `types`: optional comma-separated subset of `TASK,SPACE,FOLDER,LIST,DOC,GOAL,FORM,WHITEBOARD,DASHBOARD,COMMENT,TEAM,MEMBER`
  - `limit`: integer `1..50` (default `10` per group / `20` unified)
  - `page`: integer `>= 1` (default `1`)
  - `includeArchived`: boolean `"true" | "false"` (default `"false"`; only honored for `workspace:manage` or creator-owned queries if exposed)
- **Response (`200 OK`, preserving `ApiSuccessEnvelope`):**
  - **Recommended Normalized Unified + Categorized Shape:**
```json
{
  "success": true,
  "message": "Search completed successfully.",
  "data": {
    "query": "roadmap",
    "items": [
      {
        "id": "67...",
        "type": "TASK",
        "title": "Q4 Roadmap Alignment",
        "subtitle": "Product Space · Sprint 12",
        "snippet": "Align Q4 roadmap milestones...",
        "badge": "In Progress",
        "color": "#6366F1",
        "href": "/spaces?spaceId=...&listId=...&taskId=...",
        "score": 92,
        "updatedAt": "2026-12-16T10:00:00.000Z"
      }
    ],
    "counts": {
      "TASK": 4,
      "DOC": 2,
      "GOAL": 1,
      "MEMBER": 1
    },
    "groups": {
      "tasks": [],
      "spaces": [],
      "folders": [],
      "lists": [],
      "docs": [],
      "goals": [],
      "forms": [],
      "whiteboards": [],
      "dashboards": [],
      "comments": [],
      "teams": [],
      "members": []
    }
  },
  "meta": { "page": 1, "limit": 20, "total": 8, "totalPages": 1 }
}
```
> **Compatibility Note:** Keeping `groups` (or top-level legacy keys until frontend migrates, or updating `tests/integration/engagement-modules.test.ts` cleanly if breaking out of legacy flat keys) ensures zero regressions during rollout.

---

## 8. Proposed Command Center & Frontend Architecture

```text
frontend/src/
├── components/ui/command.tsx                  # shadcn Command primitive backed by `cmdk`
├── features/search/
│   ├── types/index.ts                         # SearchHitType, SearchHit, SearchResponse, CommandAction
│   ├── services/search-service.ts             # Calls GET /workspaces/:id/search with AbortSignal
│   ├── hooks/
│   │   ├── use-debounced-search.ts            # 250–300ms debounce, AbortController, request race protection
│   │   └── use-command-history.ts             # Workspace-scoped recentSearches + recentItems
│   ├── commands/
│   │   └── command-registry.ts                # RBAC-aware Navigation, Create, Switch Workspace, Theme, Utility commands
│   └── components/
│       └── command-center-dialog.tsx          # Replaces / wraps GlobalSearchDialog (Search + `>` Command mode + Type filters)
```

### UX & Interaction Flow
1. **Trigger & Shortcuts:**
   - `Ctrl+K` / `Cmd+K` toggles the Command Center from anywhere in `AppShell` (avoid firing when typing inside editable inputs/Tiptap only if shortcut conflicts—currently `Cmd/Ctrl+K` opens Tiptap link dialog only inside editor if `preventDefault` isn't stopped; verify Tiptap bubble interaction or keep `Cmd+K` global as today).
   - Optional `>` prefix switches strictly to Commands mode (matching ClickUp / Raycast); clicking filter pills (`All`, `Tasks`, `Docs`, `Goals`, `People`, `Commands`) passes `types` to `/search`.
2. **Empty Query State:** Shows **Recent Items** (workspace-scoped), **Recent Searches** (clickable chips), **Quick Commands** (Create Task, Create Doc, Invite Member, Toggle Dark/Light Theme, Go to My Tasks / Spaces / Settings), and **Switch Workspace** actions.
3. **Typing State (`q.length >= 1`):**
   - Instantly filters client **Commands** synchronously (0ms) so navigation/theme/create commands feel instantaneous.
   - Simultaneously debounces (`250ms`) `GET /api/v1/workspaces/:workspaceId/search?q=...` with `AbortController` to fetch authoritative ACL-filtered server results with skeleton loading state and friendly error fallback.
4. **Action Execution Without Duplication:**
   - Navigating to a `TASK` opens `/spaces?spaceId=...&listId=...&taskId=...` (or can open `TaskDetailDialog` directly in-place in future enhancement).
   - Destination pages (`/goals`, `/forms`, `/whiteboards`, `/dashboards`, `/people`) should read optional `?goalId=`, `?formId=`, `?boardId=`, `?action=` query params so Command Center deep-links land directly on the selected entity or modal.

---

## 9. Database Index Recommendations

Existing useful indexes already in place:
- `tasks`: `{ workspaceId: 1, key: 1 }` (unique), `{ workspaceId: 1, title: "text", key: "text", tags: "text" }`
- `documents`: `{ workspaceId: 1, title: "text", excerpt: "text", tags: "text" }`, `{ workspaceId: 1, visibility: 1, authorId: 1 }`
- `whiteboards`: `{ workspaceId: 1, spaceId: 1, isArchived: 1, updatedAt: -1 }`, `{ workspaceId: 1, visibility: 1, authorId: 1 }`
- `dashboards`: `{ workspaceId: 1, createdById: 1, isShared: 1 }`
- `teams`: `{ workspaceId: 1, name: 1 }` (unique)

**Recommended New Indexes (Verify Write Overhead Before Adding):**
1. **`goals`:** Add text index `{ workspaceId: 1, title: "text", description: "text", "keyResults.title": "text" }` + compound `{ workspaceId: 1, isArchived: 1, updatedAt: -1 }`.
2. **`forms`:** Add text index `{ workspaceId: 1, title: "text", description: "text", publicSlug: "text" }`.
3. **`whiteboards`:** Add text index `{ workspaceId: 1, title: "text", description: "text" }`.
4. **`comments`:** Add text index `{ workspaceId: 1, body: "text" }` (supports searching comment bodies without full collection scans).
5. **`spaces`, `folders`, `lists`:** Add compound `{ workspaceId: 1, isArchived: 1, name: 1 }` (or small workspace-level text index on `name`/`description` for large orgs).
6. **Note on MongoDB Text Index Constraint:** Each collection allows **at most 1 text index**—already satisfied cleanly on `tasks` and `documents`; never attempt to create a second text index on those collections.

---

## 10. Milestone-Wise Implementation Plan

| Milestone | Scope | Key Deliverables |
| :--- | :--- | :--- |
| **M1: Backend Search Hardening & Security Fixes** | Extract `search.repository.ts`, fix Private Doc leak, fix Private-Space assigned/reporter Task omission, add `isArchived: false` filters, enforce unit/integration security tests | Zero private data leaks; backward-compatible response |
| **M2: Multi-Entity Search, Indexes & Pagination** | Add `Goal`, `Form`, `Whiteboard`, `Dashboard`, `Comment`, `Team`, and `MemberTag` matching; add missing text/compound indexes; normalize `items` + `counts` + `page`/`limit` | `GET /search` supports all 12 entity types, type filters, & pagination |
| **M3: Frontend `Command` UI & Search Integration** | Install `cmdk` (`src/components/ui/command.tsx`), add `searchService` + debounced `AbortController` hook, build `CommandCenterDialog` replacing client-only filter, add recent searches & recent items | Server-backed `Ctrl+K` Command Center with zero mock data |
| **M4: Command Actions & Deep-Link Polish** | Wire Create actions (`QuickCreateDialog`, Doc, Whiteboard, Invite), Theme/Workspace switching, RBAC-aligned `/whiteboards` permission (`doc:view`), & `?goalId=`/`?formId=`/`?boardId=`/`?dashboardId=` deep-links | ClickUp-grade workflow execution from keyboard |
| **M5: Full QA, Security Regression & Docs** | Add unit/integration/security/frontend tests + run `typecheck`, `lint`, `build`, `vitest`, and update `API_REFERENCE.md` / `DATABASE_DESIGN.md` | Full test & build verification |

---

## 11. Testing Strategy

Follow existing Vitest + `MongoMemoryReplSet` (`backend/tests/setup.ts`) and `TestAgent` (`tests/helpers/test-client.ts`) conventions:
1. **Security & Isolation Tests (`tests/security/` & `tests/integration/search.test.ts`):**
   - Cross-workspace IDOR: User in Workspace A searches term matching Workspace B entities -> `0` cross-tenant results and `403` when querying Workspace B `:workspaceId`.
   - **Private Doc ACL:** User with `doc:view` searches for title of another user's `visibility: "PRIVATE"` doc -> excluded; doc author, explicit `collaboratorIds`, and `workspace:manage` users see it.
   - **Private Space + Assigned/Reporter Task ACL:** User not in private space sees public items + **only** private-space tasks where they are in `assigneeIds` or `reporterId` (and comments on those tasks only); other private-space tasks/folders/lists/forms/goals/whiteboards remain hidden.
   - **Archived Exclusion:** Archived tasks, docs, spaces, folders, lists, goals, forms, and whiteboards never appear by default.
   - **Custom Permission Overrides:** `GUEST` with `customPermissions.grant: ["member:view"]` sees matching members; `MEMBER` with `customPermissions.deny: ["doc:view"]` receives `docs: []` and `whiteboards: []`.
2. **Functional, Pagination & Edge-Case Tests:**
   - Regex metacharacter safety (`q=C++ (prod) [URGENT] $ne`), empty/whitespace `q=""`, `types=TASK,DOC` filtering, `page=2&limit=5` bounds, `limit > 50` or `limit < 1` `400 VALIDATION_ERROR`, and `201`-length `q` `400 VALIDATION_ERROR`.
3. **Command Authorization & Frontend Verification:**
   - Verify frontend Command Center hides `Create Task`/`Invite Member`/`Settings` when user lacks `task:create`/`member:invite`/`settings:view`, respects `usePermissionCheck()` overrides, and cancels stale requests via `AbortController` during rapid typing.

---

## 12. Potential Risks & Dependencies

1. **Permission Mismatch on `/whiteboards`:** `frontend/src/config/navigation.ts:111` requires `workspace:view`, whereas `backend/src/modules/whiteboards/whiteboard.routes.ts:41` requires `doc:view`. If a `GUEST` has `doc:view` denied via custom override, `/whiteboards` API returns `403` while the nav item still appears. Recommend aligning `navigation.ts` to `doc:view` in M4.
2. **MongoDB `$text` Index Limitations:** `$text` only supports whole-word stemming and does **not** match arbitrary middle substrings (`"auth"` won't match `"authentication"` under `$text` alone), and each collection supports at most 1 text index. Combining indexed `Task.key` prefix checks with `$text` OR bounded regex on pre-filtered `{ workspaceId, isArchived: false }` small/medium sets balances substring UX with safety.
3. **16 MB & Large-Workspace Fan-Out:** Running 12 parallel collection queries per keystroke could stress MongoDB under high concurrency if un-debounced. Mitigate with mandatory `250–300ms` frontend debounce, `AbortSignal`, single-collection execution when `types` filter is selected, and route-level rate limiting.
4. **Live Browser Command Shortcut Conflicts:** Ensure `Cmd/Ctrl+K` doesn't collide with Tiptap rich-text link shortcuts when editing a Doc unless intended, and confirm Next.js `cacheComponents` / static prerendering compatibility when adding query-param deep links inside `"use client"` views.

---

## Phase 01 Implementation Update — Security & Search Backend Foundation (`2026-12-16`)

> **Phase 01 Status:** Completed (`backend/src/modules/search/` + `frontend/src/config/navigation.ts` permission alignment; frontend Command Center UI remains reserved for Phase 02+).

### 1. Security & Visibility Bugs Fixed

1. **Private Document Visibility (`Document.visibility`):**
   - `SearchRepository.searchDocuments()` now enforces workspace-scoped space visibility (`spaceId: { $in: [...visibleSpaceIds, null] }`), excludes archived docs (`isArchived: { $ne: true }`), and restricts `visibility: "PRIVATE"` documents to `authorId === userId`, explicit `collaboratorIds` membership, or users holding `workspace:manage`.
2. **Private-Space Task Visibility Parity:**
   - `SearchRepository.searchTasks()` now mirrors `TaskRepository.listPaginated` and `/snapshot` rules: `{ $or: [{ spaceId: { $in: visibleSpaceIds } }, { assigneeIds: userId }, { reporterId: userId }] }` across `visibleSpaceIds` returned by `getVisibleSpaceIds(..., { isArchived: false })`.
   - Assignees and reporters retain search access to their assigned/reported tasks inside private spaces without exposing any other tasks, spaces, or lists inside that private space.
3. **Archived Resource Exclusion:**
   - All 6 searchable domain models (`TaskModel`, `SpaceModel`, `FolderModel`, `ListModel`, `DocumentModel`, `WhiteboardModel`) now filter `isArchived: { $ne: true }` consistently across repository queries and space visibility lookup.
4. **Whiteboard Permission Consistency (`doc:view`):**
   - Resolved the mismatch where backend `whiteboard.routes.ts` + `socket.server.ts` enforced `doc:view` while `frontend/src/config/navigation.ts` checked `workspace:view`.
   - Aligned `frontend/src/config/navigation.ts` (`/whiteboards`) to `requiredPermission: "doc:view"`, and gated `SearchRepository.searchWhiteboards()` behind `hasPermission(subject, "doc:view")`, `visibleSpaceIds`, `isArchived: { $ne: true }`, and private `authorId` / `collaboratorIds` / `workspace:manage` checks.

### 2. Authorization Rules Enforced in Global Search

| Resource / Action | Required Effective Permission | Additional Tenant & Visibility Scope |
| :--- | :--- | :--- |
| **Endpoint Access** | `workspace:view` | Active non-archived `Workspace` + `ACTIVE` `WorkspaceMembership` |
| **Tasks (`TASK`)** | `task:view` | `isArchived !== true` AND (`spaceId in visibleSpaceIds` OR `assigneeIds` includes user OR `reporterId === user`) |
| **Spaces (`SPACE`)** | `space:view` | `isArchived !== true` AND (public OR user in `memberIds` OR `workspace:manage`) |
| **Folders / Lists (`FOLDER`, `LIST`)** | `space:view` | `isArchived !== true` AND `spaceId in visibleSpaceIds` |
| **Docs (`DOC`)** | `doc:view` | `isArchived !== true` AND `spaceId in [...visibleSpaceIds, null]` AND (`visibility !== "PRIVATE"` OR `authorId === user` OR user in `collaboratorIds` OR `workspace:manage`) |
| **Whiteboards (`WHITEBOARD`)** | `doc:view` | Mirrors Docs ACL (`isArchived !== true`, visible/null space, and private author/collaborator/`workspace:manage` guard) |
| **Members (`MEMBER`)** | `member:view` | `inviteStatus === "ACTIVE"` scoped strictly to `workspaceId`; matches user name, email, job title, and workspace `member_tags.name` (tags grant zero permissions) |

### 3. `SearchRepository` Responsibilities (`backend/src/modules/search/repositories/search.repository.ts`)

- Extracted all direct Mongoose model access out of `SearchService` into `SearchRepository`:
  - `searchTasks`, `searchSpaces`, `searchFolders`, `searchLists`, `searchDocuments`, `searchWhiteboards`, and `searchMembers`.
- Each method accepts explicit ACL/tenant inputs (`workspaceId`, `userId`, `visibleSpaceIds`, `canManageWorkspace`), escaped `RegExp`, `skip`, and `limit`, returning `{ items, total }` with exact `countDocuments()` totals.
- Replaced unbounded in-memory membership loading with a MongoDB aggregation pipeline (`$match` `workspace_memberships` -> `$lookup users` -> optional `$lookup member_tags` -> `$match` name/email/title/tag -> `$facet` sorted `items` + `total` count) followed by targeted `TeamModel.find(...)` hydration strictly for the matched page's user IDs.

### 4. API Contract Changes (`GET /api/v1/workspaces/:workspaceId/search`)

- **Query Parameters (`searchQuerySchema`):**
  - `q`: trimmed search string (max `200`, default `""`).
  - `types`: optional comma-separated or repeated array of `TASK | SPACE | FOLDER | LIST | DOC | WHITEBOARD | MEMBER` (invalid values return `400 VALIDATION_ERROR`).
  - `page`: integer `1..100` (default `1`).
  - `limit`: integer `1..50` (default `10`).
- **Response Payload (`WorkspaceSearchResult` + `PaginationMeta`):**
  - Preserves legacy top-level keys (`query`, `tasks`, `spaces`, `folders`, `lists`, `docs`, `members`) while adding `whiteboards`, unified ranked `items: SearchHitDto[]` (`id`, `type`, `title`, `subtitle`, `badge?`, `color?`, `href`, `score`, `updatedAt?`), per-type `counts: Record<SearchEntityType, number>`, `total`, and top-level `meta: { page, limit, total, totalPages }`.
  - `SearchService` scores candidates deterministically (exact key/title -> prefix -> substring -> secondary tag/description/excerpt/email/customTag match + exponential recency tie-breaker) inside a bounded top-200 window (`MAX_MULTI_BUCKET_WINDOW = 200`) and hydrates only the final selected `Task` slice via `taskService.hydrateTasks()`.

### 5. Automated Tests Added (`backend/tests/integration/search.test.ts`)

Added 5 end-to-end integration & security suites covering 11+ scenarios:
1. **Private Document & Collaborator ACL:** Verifies `PRIVATE` doc exclusion for non-collaborators, author visibility, `workspace:manage` owner visibility, and live unlock once added to `collaboratorIds`.
2. **Private-Space Task Visibility:** Verifies assignees and removed-from-space reporters find their assigned/reported tasks inside a private space while unauthorized members and other private-space tasks/spaces/lists remain hidden (`0` leaks).
3. **Archived Resource Exclusion:** Verifies archived spaces, folders, lists, tasks, documents, and whiteboards never appear while active counterparts remain searchable.
4. **Whiteboard Permission Consistency (`doc:view`):** Verifies `customPermissions.deny: ["doc:view"]` returns `403` on `/whiteboards` and removes both `docs` and `whiteboards` from search while preserving shared & collaborator-only private whiteboards for authorized users.
5. **Cross-Workspace Isolation, CustomTag Search, Pagination, Ranking & Validation:** Verifies `403` cross-workspace access and `0` foreign keyword hits, searching members by assigned `MemberTag.name`, exact title match ranking `#1` on page 1 across paginated single-type (`types=TASK&page=1&limit=2` / `page=2`), `400` errors on out-of-range limits/invalid `types`, and safe escaping of regex metacharacters.

- **Verified Checks (Post-Final Edit):**
  - Backend: `npm run typecheck` (`0`), `npm run lint` (`0`), `npm run build` (`0`).
  - Targeted Vitest (`--maxWorkers=1`): `5/5` files passed, `28/28` tests passed (`search.test.ts` `5/5`, `security.test.ts` `10/10`, `advanced-modules.test.ts` `4/4`, `engagement-modules.test.ts` `5/5`, `member-tags-permissions.test.ts` `4/4`).
  - Frontend: `npm run typecheck` (`0`), `npm run lint` (`0`).

### 6. Remaining Limitations (Deferred to Phase 02+)

- `Goal`, `Form`, `Dashboard`, `Comment`, `Team`, and `ChatRoom` entities are not yet included in `SearchRepository` (scheduled for Phase 02 multi-entity expansion).
- Multi-type merged ranking and single-type relevance windowing operate within a bounded top-200 candidate cap per bucket (`MAX_MULTI_BUCKET_WINDOW = 200`); deep single-type pagination past item `200` falls back to MongoDB `{ updatedAt: -1, _id: -1 }` order.
- Substring matching uses escaped case-insensitive `RegExp` on tenant/visibility-filtered collections rather than Atlas Search (`$search`) until hosted Atlas Search indexes are provisioned.
- Frontend `GlobalSearchDialog` and `cmdk` Command Center integration have not yet been implemented (explicitly excluded from Phase 01 backend scope).
