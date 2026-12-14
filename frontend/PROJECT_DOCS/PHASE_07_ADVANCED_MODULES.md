# Phase 07 — Advanced Collaboration & Workflow Modules (Docs, Goals, Forms & Whiteboards)

**Documentation Location:** `frontend/PROJECT_DOCS/PHASE_07_ADVANCED_MODULES.md` (with linked updates across `frontend/PROJECT_DOCS/` and `backend/PROJECT_DOCS/`, matching PulseFlow's multi-doc convention).

---

## A. Phase Overview

Phase 2 transforms PulseFlow from a task-and-view execution platform into a complete collaborative work operating system by shipping four deeply integrated, database-backed modules across MongoDB, Express, Next.js App Router, Socket.IO, and Cloudinary:

1. **Docs (Collaborative Rich-Text Knowledge Base):** Full Tiptap rich-text document workspace with nested page trees (`parentDocId`), slash (`/`) commands, tables, checklists, colors/highlights, authenticated Cloudinary inline image uploads, debounced autosave, separate version-history snapshots with 1-click restore, comment threads with text quotes and resolve toggles, private vs workspace visibility sharing, live task embedding (`TaskDetailDialog`), and Socket.IO multi-user presence & live editing sync.
2. **Goals & OKRs (Automated Progress & Strategy Tracking):** Workspace, Team, and Private objectives with start/due dates, owners, assigned contributors, and **five measurable target types** (`NUMBER`, `CURRENCY`, `PERCENTAGE`, `BOOLEAN`, and `TASK`). Completing or deleting linked PulseFlow `Task` records triggers real-time backend recalculation via `TaskService` -> `GoalService`, updating target counts, recording `GoalProgressHistory` audit points (plotted in an SVG timeline chart), and emitting Socket.IO updates.
3. **Forms (Dynamic Builder & Public Intake Engine):** Interactive `@dnd-kit/sortable` drag-and-drop Form Builder supporting **15 field types** (`SHORT_TEXT`, `LONG_TEXT`, `EMAIL`, `NUMBER`, `PHONE`, `URL`, `DATE`, `DROPDOWN`, `MULTI_SELECT`, `RADIO`, `CHECKBOX`, `YES_NO`, `PRIORITY`, `FILE_UPLOAD`, `SELECT`), field-level validation rules, live preview, custom accent colors & slugs, unauthenticated public intake URLs (`/f/[slug]`) with rate-limiting and zero internal metadata leakage, Cloudinary file uploads, submission search/CSV export (CSV-injection escaped), and idempotent one-click conversion of submissions into PulseFlow Tasks.
4. **Whiteboards (Collaborative Infinite Spatial Canvas):** A custom React 19 + SVG + HTML Pointer-Events infinite canvas (`PulseFlowCanvasEngine`) with grid/dot/blank modes, pan & zoom (`0.25x`–`2.5x`), minimap, fit-to-screen, sticky notes (double-click inline editing + "Convert to Task"), rectangles, circles, text blocks, lines, arrows, auto-updating object connectors, freehand pen strokes, multi-select marquee, grouping, undo/redo stacks, named restore Snapshots, spatial comments, live PulseFlow Entity Cards (Tasks, Goals, Docs, Users), and Socket.IO live collaborator cursors & delta sync.

Also fixed in `backend/.env`: removed three duplicate blank `CLOUDINARY_*=` lines that had been shadowing the configured credentials and enabled `STORAGE_PROVIDER=cloudinary`, verified with a live upload/stream/delete roundtrip via `CloudinaryStorageProvider`.

---

## B. Technology Stack & Library Decisions

### 1. Docs: **Tiptap (`@tiptap/react` + `@tiptap/starter-kit` + ProseMirror extensions)**
- **Selected:** Tiptap v3 (`3.35.2`) with `StarterKit` (with `link: false, underline: false` to avoid duplicate extensions), `Underline`, `TextStyle`, `Color`, `Highlight`, `TaskList`, `TaskItem`, `Table`/`TableRow`/`TableHeader`/`TableCell`, `Image`, `Link`, `Placeholder`, `CharacterCount`, and `immediatelyRender: false` for Next.js App Router hydration safety.
- **Alternatives Considered:** Raw `contentEditable` (brittle cursor/clipboard handling across browsers), Lexical (heavier custom plugin boilerplate for tables + checklists), Quill (legacy DOM delta model, weaker React 19/TypeScript ergonomics).
- **Why Tiptap Fits PulseFlow:** Built cleanly on ProseMirror's battle-tested schema transaction engine, provides native React 19 hooks, cleanly disables SSR double-rendering via `immediatelyRender: false`, and integrates effortlessly with our existing Cloudinary upload pipeline (`uploadDocumentImage`) and Socket.IO room sync.

### 2. Goals Visualizations: **Native React + Tailwind Progress Bars & Custom SVG Polyline Chart**
- **Selected:** Custom responsive SVG polyline chart (`GoalDetailDrawer`) and Tailwind CSS `oklch`-themed progress bars instead of installing heavy third-party chart libraries (`recharts`, `chart.js`).
- **Why:** Recharts relies on React class/ref wrappers that frequently warn under React 19 / Next.js 16 strict builds. A lightweight deterministic SVG chart powered by `GoalProgressHistory` loads instantly, adds 0 KB to the JS bundle, and honors PulseFlow's dark/light CSS variables.

### 3. Forms: **Existing `@dnd-kit/core` + `@dnd-kit/sortable` + Zod + `multer` + `CloudinaryStorageProvider`**
- **Selected:** Reused PulseFlow's already-installed `@dnd-kit` stack for drag-and-drop field reordering and existing backend Zod + `uploadSingleFile` (MIME + magic-byte + blocked-extension checks) for secure form uploads.
- **Why:** Zero extra frontend bundle dependencies, exact behavioral parity with Kanban drag-and-drop, and hardened backend validation shared across Workspace and Public submissions.

### 4. Whiteboards: **Custom `PulseFlowCanvasEngine` (React 19 + SVG Vector Layer + Pointer Events)**
- **Alternatives Considered:** `tldraw`, `@excalidraw/excalidraw`, `konva` / `react-konva`, `fabric`.
- **Why Selected:**
  - `tldraw` adds commercial license watermarks unless licensed and ships a separate React context/store outside PulseFlow.
  - `react-konva` relies on HTML5 `<canvas>` reconcilers with React version coupling and poor SSR ergonomics under Next.js 16.
  - Excalidraw bundles its own toolbar UI and makes embedding live interactive PulseFlow components (`TaskDetailDialog` Entity Cards, sticky-to-task buttons) awkward.
  - A custom **hybrid SVG + DOM positioned canvas** lets SVG handle crisp infinite freehand paths, arrows, marquee boxes, and dynamic node connectors while native React cards render sticky notes, inline text editors, and interactive PulseFlow Entity Cards directly in the same world coordinate transform (`translate(panX, panY) scale(zoom)`).

---

## C. Step-by-Step Module Workflows

### 1. Docs Collaborative & Persistent Flow
```text
User edits title or Tiptap content
  → DocRichEditor triggers onChange(html)
  → Client emits throttled Socket.IO `doc:sync` (every ~220ms) → Server checks `doc:edit` + room membership → Broadcasts `doc:synced` to other users in `doc:{docId}`
  → Debounced autosave timer fires after 900ms
  → PATCH /api/v1/workspaces/:workspaceId/documents/:docId
  → Express Router → Auth + WorkspaceContext + RBAC (`doc:edit`) + Zod
  → DocumentService.updateDocument checks private space & doc visibility ACL, updates `documents`, creates a `document_versions` snapshot (if manual or >90s elapsed), logs activity
  → Socket.IO emits `doc:updated` cleanly to `doc:{docId}` (and `workspace:{id}` only when non-private)
```

### 2. Goals Automated Progress Recalculation Flow
```text
Goal links Tasks (via Goal.linkedTaskIds or KeyResult[targetType="TASK"].linkedTaskIds)
  → Member drags Task to a DONE/CLOSED column in Kanban OR updates status in TaskDetailDialog
  → TaskService.updateTask / reorderTasks persists status change in MongoDB
  → Hooks `goalService.recalculateGoalsForTask(workspaceId, taskId, actorId)`
  → GoalService queries matching Goals + CustomStatus (`DONE`/`CLOSED`) + linked Task statuses
  → Recomputes TASK target `currentValue`/`targetValue` and overall `progressPercent`
  → Updates `goals`, inserts audit checkpoint in `goal_progress_history`, emits `goal:updated` via Socket.IO
  → Goals Dashboard KPI cards & open GoalDetailDrawer charts update immediately without refresh
```

### 3. Forms Public Submission & Task Conversion Flow
```text
Admin builds Form in FormBuilderSheet (@dnd-kit/sortable) → Enables `isPublished` & slug (e.g. `bug-intake`)
  → External anonymous visitor opens `/f/bug-intake` (renders FormRenderer outside auth layout, `credentials: "omit"`)
  → Public page calls GET /api/v1/public/forms/bug-intake (rate-limited, returns sanitized `PublicFormDto` with zero internal workspace IDs)
  → If user attaches a file in FILE_UPLOAD field → POST /api/v1/public/forms/bug-intake/uploads → Multer + magic-byte validation → CloudinaryStorageProvider.upload → `form_uploads` record created
  → Visitor submits → POST /api/v1/public/forms/bug-intake/submit (CSRF-exempt only when no auth cookie is present, protected by `publicFormRateLimiter`)
  → Backend FormService validates every field against schema → Saves `form_submissions` in MongoDB transaction
  → If `autoCreateTask: true` → Atomically increments workspace `taskSeq`, creates mapped Task in `targetListId`
  → Socket.IO notifies workspace members (`form:submission` + `task:created`)
  → If `autoCreateTask: false` → Admin later clicks "Convert to Task" → POST .../convert-task (atomic `createdTaskId: null` guard prevents duplicate Tasks)
```

### 4. Whiteboards Real-Time Canvas Flow
```text
User opens Whiteboard → Frontend joins Socket.IO `whiteboard:{boardId}` room (server checks `doc:view` + private space/board ACL)
  → Moving mouse emits throttled `whiteboard:cursor` → Server relays `whiteboard:cursor` to collaborators
  → Creating/moving/resizing/deleting shapes updates local draft optimistically + pushes undo snapshot
  → On pointer-up / commit → PUT /api/v1/workspaces/:workspaceId/whiteboards/:boardId/objects/batch
  → MongoDB transaction runs `WhiteboardObjectModel.bulkWrite` upserts/deletes + increments `Whiteboard.version`
  → Socket.IO emits `whiteboard:synced` delta to `whiteboard:{boardId}` → Collaborators merge objects without full reload
  → If socket disconnects & reconnects → Client automatically emits `whiteboard:join` and re-fetches GET /whiteboards/:boardId
```

---

## D. Technology Deep Dive

- **ProseMirror & Tiptap:** ProseMirror models rich documents as a strict structural tree (`doc -> heading | paragraph | bulletList | taskList | table -> text + marks`). `DocRichEditor` outputs sanitized HTML while tracking `isApplyingExternalRef` before calling `editor.commands.setContent(..., { emitUpdate: false })` so remote Socket.IO edits apply cleanly without causing infinite echo loops.
- **Debouncing vs. Throttling:** Live Socket.IO deltas (`doc:sync` at 220ms, `whiteboard:cursor` at 45ms) use short responsiveness throttles for real-time UX, whereas MongoDB persistence (`PATCH /documents/:docId` at 900ms) is debounced so typing 40 characters triggers one DB write instead of 40.
- **Version History Without Document Bloat:** Storing versions inside an embedded `versions[]` array on `Document` would eventually approach MongoDB's 16 MB BSON document limit and slow down routine doc reads. Moving history to `document_versions` and `whiteboard_snapshots` keeps hot `documents` / `whiteboards` reads fast and bounded.
- **World-Space vs. Screen-Space Coordinates:** In `PulseFlowCanvasEngine`, every object stores world coordinates `(x, y, width, height)`. Mouse pointer screen coordinates map via `worldX = (clientX - rect.left - pan.x) / zoom`, keeping shared positions and collaborator cursors identical regardless of each user's zoom or monitor size.
- **Cloudinary Authenticated Storage:** All uploads (`attachments`, `document_media`, `form_uploads`) pass through `getStorageProvider()` (`CloudinaryStorageProvider` when `STORAGE_PROVIDER=cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`). Assets are uploaded privately (`type: "authenticated"`) and streamed exclusively through authorized Express controllers rather than exposing raw third-party bucket URLs.

---

## E. Database Design (MongoDB Collections & Lifecycle)

```mermaid
erDiagram
    WORKSPACE ||--o{ DOCUMENT : contains
    DOCUMENT ||--o{ DOCUMENT_VERSION : snapshots
    DOCUMENT ||--o{ DOCUMENT_COMMENT : discussions
    DOCUMENT ||--o{ DOCUMENT_MEDIA : images
    DOCUMENT }o--o{ TASK : links

    WORKSPACE ||--o{ GOAL : tracks
    GOAL ||--o{ GOAL_PROGRESS_HISTORY : audits
    GOAL }o--o{ TASK : measures

    WORKSPACE ||--o{ FORM : defines
    LIST ||--o{ FORM : targetList
    FORM ||--o{ FORM_SUBMISSION : collects
    FORM ||--o{ FORM_UPLOAD : stores
    FORM_SUBMISSION |o--o| TASK : creates

    WORKSPACE ||--o{ WHITEBOARD : owns
    WHITEBOARD ||--o{ WHITEBOARD_OBJECT : contains
    WHITEBOARD ||--o{ WHITEBOARD_SNAPSHOT : restores
    WHITEBOARD ||--o{ WHITEBOARD_COMMENT : annotates
    WHITEBOARD_OBJECT }o--o| TASK : embeds
```

### Existing Schemas Extended vs. New Collections Introduced
| Collection | Status | Key Fields & Relationships | Indexes |
| :--- | :--- | :--- | :--- |
| `documents` | Extended | Added `visibility` (`WORKSPACE` \| `PRIVATE`), `isArchived`, `linkedTaskIds[]`, `lastEditedById`, `versionNumber`; bumped `content` max to `500000` | `{ workspaceId: 1, spaceId: 1, updatedAt: -1 }`, `{ workspaceId: 1, isArchived: 1, updatedAt: -1 }`, `{ workspaceId: 1, visibility: 1, authorId: 1 }` |
| `document_versions` | **New** | `workspaceId`, `docId`, `versionNumber`, `title`, `content`, `excerpt`, `editorId`, `changeSummary` | `{ workspaceId: 1, docId: 1, versionNumber: -1 }` |
| `document_comments` | **New** | `workspaceId`, `docId`, `authorId`, `body`, `quote`, `resolved`, `resolvedById`, `mentions[]` | `{ workspaceId: 1, docId: 1, createdAt: 1 }` |
| `document_media` | **New** | `workspaceId`, `docId`, `uploaderId`, `name`, `mimeType`, `sizeBytes`, `storageKey`, `storageProvider`, `url` | `{ workspaceId: 1, docId: 1, createdAt: -1 }` |
| `goals` | Extended | Added `visibility` (`WORKSPACE` \| `TEAM` \| `PRIVATE`), `memberIds[]`, `startDate`, `isArchived`; extended `keyResults[]` with `targetType` (`NUMBER` \| `CURRENCY` \| `PERCENTAGE` \| `BOOLEAN` \| `TASK`), `startValue`, `currencyCode`, `linkedTaskIds[]` | `{ workspaceId: 1, spaceId: 1, status: 1 }`, `{ workspaceId: 1, isArchived: 1, dueDate: 1 }`, `{ workspaceId: 1, linkedTaskIds: 1 }` |
| `goal_progress_history` | **New** | `workspaceId`, `goalId`, `actorId`, `progressPercent`, `status`, `note` | `{ workspaceId: 1, goalId: 1, createdAt: 1 }` |
| `forms` | Extended | Expanded `fields[].type` to 15 types + `description` + `validation`; added `publicSlug` (unique), `isPublished`, `isArchived`, `autoCreateTask`, `confirmationMessage`, `accentColor` | `{ workspaceId: 1, spaceId: 1, isActive: 1 }`, `{ publicSlug: 1 }` (unique) |
| `form_submissions` | Extended | Added `submitterName`, `submitterEmail`, `source` (`WORKSPACE` \| `PUBLIC`), `answers[]`, `createdTaskId` | `{ workspaceId: 1, formId: 1, createdAt: -1 }` |
| `form_uploads` | **New** | `workspaceId`, `formId`, `name`, `mimeType`, `sizeBytes`, `storageKey`, `storageProvider`, `url`, `uploadedById` | `{ workspaceId: 1, formId: 1, createdAt: -1 }` |
| `whiteboards` | **New** | `workspaceId`, `spaceId`, `title`, `description`, `visibility`, `background`, `authorId`, `collaboratorIds[]`, `isArchived`, `version` | `{ workspaceId: 1, spaceId: 1, isArchived: 1, updatedAt: -1 }`, `{ workspaceId: 1, visibility: 1, authorId: 1 }` |
| `whiteboard_objects` | **New** | `workspaceId`, `whiteboardId`, `clientId`, `type` (9 types), `x`, `y`, `width`, `height`, `x2`, `y2`, `fromObjectId`, `toObjectId`, `points[]`, `text`, `fillColor`, `strokeColor`, `strokeWidth`, `groupId`, `zIndex`, `entityRef` | `{ workspaceId: 1, whiteboardId: 1, clientId: 1 }` (unique), `{ workspaceId: 1, whiteboardId: 1, zIndex: 1 }` |
| `whiteboard_snapshots` | **New** | `workspaceId`, `whiteboardId`, `title`, `createdById`, `objectCount`, `objectsPayload` | `{ workspaceId: 1, whiteboardId: 1, createdAt: -1 }` |
| `whiteboard_comments` | **New** | `workspaceId`, `whiteboardId`, `objectId`, `x`, `y`, `authorId`, `body`, `resolved`, `resolvedById` | `{ workspaceId: 1, whiteboardId: 1, createdAt: 1 }` |

**Embedding vs. Referencing Rationale:**
- **Embedded (`goals.keyResults[]`, `forms.fields[]`, `form_submissions.answers[]`):** Bounded (<20–50 items), read and validated atomically with their parent document.
- **Referenced (`document_versions`, `document_comments`, `goal_progress_history`, `form_submissions`, `whiteboard_objects`, `whiteboard_snapshots`):** Unbounded growth over time or high-frequency individual mutations require independent collections so parent documents stay lightweight and concurrent writes never overwrite unrelated rows.
- **Workspace Cascade Cleanup:** `ensureModulesInitialized()` inside `backend/src/modules/index.ts` cleans up all collections atomically when a workspace is deleted.

---

## F. Backend Data Flow & API Endpoints

Every workspace route follows: `authenticate` → `workspaceContext` → `requirePermission(...)` → `validate(Zod)` → `Controller` → `Service` → `Repository` → `MongoDB`.

### 1. Docs Endpoints (`/api/v1/workspaces/:workspaceId/documents`)
| Method | Path | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `doc:view` | List accessible docs (`spaceId`, `parentDocId`, `isPinned`, `isArchived`, `sharedWithMe`, `search`) |
| `POST` | `/` | `doc:create` | Create document + initial `v1` version snapshot |
| `GET` | `/:docId` | `doc:view` | Fetch doc (enforces private doc & private space ACL) |
| `PATCH` | `/:docId` | `doc:edit` | Update doc, link tasks, pin/archive, optional manual snapshot |
| `DELETE` | `/:docId` | `doc:edit` | Transactionally delete doc + versions/comments/media & reparent children |
| `GET` | `/:docId/versions` | `doc:view` | List version history (latest 50) |
| `POST` | `/:docId/versions/:versionId/restore` | `doc:edit` | Restore doc to chosen version (appending new version checkpoint) |
| `GET`/`POST`/`PATCH`/`DELETE` | `/:docId/comments...` | `doc:view` / `comment:create` | Document discussion threads & resolve state |
| `POST` / `GET` | `/:docId/media...` | `doc:edit` / `doc:view` | Upload & stream inline raster images (`PNG`/`JPEG`/`WebP`) via Cloudinary |

### 2. Goals Endpoints (`/api/v1/workspaces/:workspaceId/goals`)
| Method | Path | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` & `/:goalId` | `goal:view` | List/get goals filtered by private/team visibility, status, space, archive |
| `POST` | `/` | `goal:manage` | Create goal with typed targets & initial progress history |
| `PATCH` | `/:goalId` | `goal:manage` | Update goal, targets, archive status, linked tasks |
| `POST` | `/:goalId/targets/:targetId/progress` | `goal:view` (+ owner/assignee/manager check) | Inline update of `NUMBER`, `CURRENCY`, `PERCENTAGE`, or `BOOLEAN` target |
| `GET` | `/:goalId/history` | `goal:view` | Progress history entries (`goal_progress_history`) |
| `DELETE` | `/:goalId` | `goal:manage` | Delete goal & its history |

### 3. Forms Endpoints
- **Workspace (`/api/v1/workspaces/:workspaceId/forms`):** `GET /`, `POST /`, `PATCH /:formId`, `DELETE /:formId`, `GET /:formId/submissions` (`search`, `hasTask`, pagination), `GET /:formId/submissions/export` (CSV), `POST /:formId/submissions/:submissionId/convert-task`, `POST /:formId/submit`, `POST /:formId/uploads`, `GET /:formId/uploads/:uploadId`.
- **Public Unauthenticated (`/api/v1/public/forms`):**
  - `GET /:slugOrId` — Returns `PublicFormDto` only when `isPublished && isActive && !isArchived`.
  - `POST /:slugOrId/uploads` — Rate-limited + magic-byte validated file upload into `form_uploads` (Cloudinary).
  - `POST /:slugOrId/submit` — Rate-limited, schema-validated intake submission (`source: "PUBLIC"`).

### 4. Whiteboards Endpoints (`/api/v1/workspaces/:workspaceId/whiteboards`)
- `GET /`, `POST /`, `GET /:boardId` (returns `{ whiteboard, objects, comments }`), `PATCH /:boardId`, `DELETE /:boardId`.
- `PUT /:boardId/objects/batch` — Transactional `bulkWrite` upsert & delete of canvas items (`STICKY`, `RECTANGLE`, `CIRCLE`, `TEXT`, `LINE`, `ARROW`, `CONNECTOR`, `FREEHAND`, `ENTITY_CARD`) + version bump.
- `GET`/`POST /:boardId/snapshots` & `POST /:boardId/snapshots/:snapshotId/restore`.
- `GET`/`POST`/`PATCH`/`DELETE /:boardId/comments...`.

---

## G. Frontend Architecture

| Module | Directory | Key Files |
| :--- | :--- | :--- |
| Docs | `frontend/src/features/docs/` | `services/doc-service.ts`, `components/docs-workspace-view.tsx`, `components/doc-rich-editor.tsx`, `components/doc-comments-panel.tsx`, `components/doc-history-sheet.tsx`, `components/doc-share-dialog.tsx`, `app/(app)/docs/page.tsx` |
| Goals | `frontend/src/features/goals/` | `services/goal-service.ts`, `components/goals-dashboard-view.tsx`, `components/goal-form-dialog.tsx`, `components/goal-detail-drawer.tsx`, `app/(app)/goals/page.tsx` |
| Forms | `frontend/src/features/forms/` | `services/form-service.ts`, `components/forms-workspace-view.tsx`, `components/form-builder-sheet.tsx`, `components/form-renderer.tsx`, `components/form-submissions-sheet.tsx`, `app/(app)/forms/page.tsx`, `app/f/[slug]/page.tsx` |
| Whiteboards | `frontend/src/features/whiteboards/` | `services/whiteboard-service.ts`, `components/pulseflow-canvas-engine.tsx`, `components/whiteboards-workspace-view.tsx`, `app/(app)/whiteboards/page.tsx` |
| Shared Sync | `frontend/src/features/workspace/` & `components/` | `store/workspace-store.ts` (`upsertDocFromSocket`, `upsertGoalFromSocket`, `upsertFormFromSocket`), `components/providers/socket-sync-provider.tsx`, `components/ui/popover.tsx`, `components/ui/textarea.tsx` |

---

## H. Real-Time Socket.IO Architecture

- **Authentication:** Reuses `initSocketServer` JWT cookie/Bearer verification on handshake (`socket.data.userId`).
- **Authorized Rooms:**
  - `workspace:{workspaceId}` — receives `goal:created`/`updated`/`deleted` (non-private), `form:created`/`updated`/`deleted`/`submission`, `doc:created`/`updated`/`deleted` (non-private).
  - `doc:{docId}` — requires `doc:view` + private-doc/space check inside `doc:join`; relays `doc:presence`, `doc:synced`, `doc:commented`.
  - `whiteboard:{boardId}` — requires `doc:view` + private-board/space check inside `whiteboard:join`; relays `whiteboard:presence`, `whiteboard:cursor`, `whiteboard:synced`, `whiteboard:restored`, `whiteboard:commented`.
  - `user:{userId}` — used exclusively to deliver updates for `PRIVATE` or private-space Docs/Goals/Whiteboards only to explicitly authorized owners & collaborators.

---

## I. Security

1. **Private Resource ACLs:** `PRIVATE` Docs, `PRIVATE`/`TEAM` Goals, and `PRIVATE` Whiteboards strictly reject non-collaborators at both REST (`403 Forbidden`) and Socket.IO room join boundaries, and exclude them from workspace list queries and broadcast channels.
2. **Public Form Hardening:** `/api/v1/public/forms/:slugOrId` uses `publicFormRateLimiter`, returns 404 for unpublished/archived/inactive forms, omits `workspaceId`/`spaceId`/`targetListId`, enforces strict CSRF exemption only when unauthenticated (`!hasAuthToken`), and blocks invalid uploaded MIME/magic-bytes (`.svg`, `.html`, `.exe`, `.js`, etc.).
3. **CSV Export Safety:** `escapeCsvCell` prepends `'` to values starting with `=`, `+`, `-`, `@` to neutralize CSV formula injection in spreadsheet tools.
4. **Cross-Tenant Validation:** Linked Tasks (`docs`, `goals`, `whiteboards`), Targets, Collaborators, Goals, and Docs are verified against the active `workspaceId` before persisting.

---

## J. Performance

- **Split Collections + Batch `bulkWrite`:** Separating `document_versions`, `goal_progress_history`, `whiteboard_objects`, and `whiteboard_snapshots` keeps active payloads lean and replaces O(N) individual REST calls with a single `PUT .../objects/batch` MongoDB `bulkWrite`.
- **Throttling & Debouncing:** Socket cursor broadcasts (`45ms`), live doc syncs (`220ms`), and DB autosaves (`900ms`) balance instant collaboration with low database write amplification.
- **Compound Indexes:** Every workspace-scoped query starts cleanly with `{ workspaceId: 1, ... }`.

---

## K. Learning Notes (Plain-English Glossary)

- **Rich-Text Schema / AST (ProseMirror/Tiptap):** Instead of letting browsers insert messy random HTML tags, Tiptap maintains a strict tree of typed blocks (Headings, TaskLists, Tables) so shortcuts, undo/redo, and formatting behave identically across browsers.
- **Debouncing:** Waiting until a user stops typing for X milliseconds (e.g., `900ms`) before saving to MongoDB, turning 50 keystrokes into 1 clean API request.
- **OKRs (Objectives & Key Results):** An *Objective* is the overarching Goal ("Launch v2"), and *Key Results* (our 5 Targets: Number, Currency, Percentage, True/False, Task-based) are the measurable numbers proving you achieved it.
- **Public Schema Stripping (`PublicFormDto`):** Returning only safe public display fields (`title`, `fields`, `accentColor`) to unauthenticated visitors while keeping internal IDs (`workspaceId`, `targetListId`) strictly inside the backend.
- **World vs. Screen Coordinates:** Storing sticky notes in fixed canvas units (`x: 340, y: 120`) and applying pan/zoom CSS/SVG transforms in the browser so every collaborator points to the exact same object regardless of zoom level.
- **CSV Formula Injection:** If an untrusted external user submits `=CMD(...)` into a public form and an admin opens the exported `.csv` in Excel, prefixing leading `= + - @` characters with `'` prevents spreadsheet software from executing it as a formula.
