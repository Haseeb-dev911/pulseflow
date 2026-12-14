# Phase 06 — Multi-View Task Engines (Kanban, Calendar & Timeline)

**Documentation Location:** `frontend/PROJECT_DOCS/PHASE_06_MULTI_VIEW_TASK_ENGINES.md` (covering both frontend view engines and backend/Socket.IO integration, matching PulseFlow's existing `frontend/PROJECT_DOCS/` + `backend/PROJECT_DOCS/` convention).

---

## A. Phase Overview

PulseFlow previously rendered tasks in a list layout inside `/spaces` and `/my-tasks`, while already storing rich scheduling (`startDate`, `dueDate`), workflow (`statusId`, `order`), and graph (`TaskDependency`) fields on every task in MongoDB. **Phase 1 (Multi-View Task Engines)** unlocks three interactive project visualization and execution modes powered by the **exact same underlying `Task` state and REST/Socket.IO APIs**:

1. **Kanban Board View (`BOARD`):** Organizes tasks into dynamic columns driven by workspace/space `CustomStatus` records (or Priority groups), supporting cross-column workflow movement, intra-column persistent ordering, rich task cards (assignees, priority, due date, tags, subtask counters, comments, estimated time, custom fields, and blocking dependency indicators), inline task creation per column, and real-time multi-user board updates.
2. **Calendar View (`CALENDAR`):** Visualizes scheduled tasks across **Month**, **Week**, and **Day** granularities anchored to `dueDate` (and `startDate`), supporting drag-and-drop rescheduling across calendar dates, direct date-cell task creation, "+N more" day overflow inspection, and a draggable **Unscheduled** backlog drawer.
3. **Timeline / Gantt View (`TIMELINE`):** Plots tasks along a scrollable horizontal time axis at **Day**, **Week**, and **Month** zoom levels using `startDate` and `dueDate`, supporting horizontal bar dragging (preserving task duration), left/right edge resizing, an SVG dependency connector overlay (`BLOCKS` arrows + visual schedule conflict detection), and quick scheduling for unscheduled tasks.

Switching between **List**, **Kanban**, **Calendar**, and **Timeline** shares one synchronized `useWorkspaceStore.tasks` store, shared search/filter/sort controls, one `TaskDetailDialog`, and one `QuickCreateDialog`—zero duplicated task collections or state stores.

---

## B. Technology Stack & Library Decisions

### 1. Kanban Drag-and-Drop: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Selected:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` alongside React `19.3.1`.
- **Why Selected:** Unlike legacy libraries (`react-beautiful-dnd` / unmaintained wrappers with React 19 strict-mode ref caveats) or raw HTML5 Drag-and-Drop (poor touch/keyboard accessibility and awkward multi-column previews), `@dnd-kit` is modular, headless, accessible (`KeyboardSensor` + `PointerSensor` with `activationConstraint: { distance: 6 }` so clicking a card still opens `TaskDetailDialog`), and provides crisp `<DragOverlay>` previews and `closestCorners` collision detection.
- **Integration:** `KanbanBoardView` renders `DndContext`, column droppables (`column:<statusId>`), and `SortableContext` lists wired to `useWorkspaceStore.reorderTasks`.

### 2. Calendar Engine & Date Math: `date-fns` + `@dnd-kit/core` + PulseFlow Tailwind/shadcn UI
- **Evaluated Alternatives:** `react-big-calendar`, `@fullcalendar/react`.
- **Why Selected:**
  - `react-big-calendar` relies on legacy CSS/SASS themes and older React lifecycle conventions that clash visually with PulseFlow's Tailwind CSS 4 `oklch` dark/light design tokens.
  - `@fullcalendar/react` uses an imperative third-party widget lifecycle and gates Timeline/Resource views behind commercial Premium licenses.
  - Building a dedicated React Calendar (`CalendarTaskView`) with **`date-fns`** (`startOfMonth`, `eachDayOfInterval`, `addMonths`/`addWeeks`/`addDays`, `differenceInCalendarDays`) + **`@dnd-kit/core`** gives 100% design consistency, native dark/light theme parity, clean React 19 compatibility, and drag-to-reschedule directly onto `cal-date:YYYY-MM-DD` droppables.

### 3. Timeline / Gantt Engine: Custom React + SVG + Pointer Events (`date-fns`)
- **Evaluated Alternatives:** `frappe-gantt`, `SVAR React Gantt`.
- **Why Selected:** `frappe-gantt` mutates SVG nodes imperatively outside React's reconciler and lacks native TypeScript/React 19 integration; heavy commercial Gantt suites introduce licensing and duplicate state layers. A custom React + Pointer-Capture + SVG engine (`TimelineGanttView`) maps directly onto PulseFlow's `Task.startDate`, `Task.dueDate`, `Task.dependencyTaskIds`, `CustomStatus.color`, and ownership rules (`canUserEditTaskFields`), while drawing crisp SVG Bezier arrows between blocking tasks.

---

## C. Feature Workflows

### 1. Kanban View Workflow (Cross-Column Status Move & Ordering)
```text
User drags Kanban card → PointerSensor activates after 6px → Closest column/card target resolved
→ Optimistic Zustand update moves card & updates sibling `order` values immediately
→ PATCH /api/v1/workspaces/:workspaceId/tasks/reorder
→ Express Auth + WorkspaceContext + requirePermission("task:update") + Zod .strict()
→ TaskService.reorderTasks() checks Space ACL + Assignee/Creator status rule
→ MongoDB Transaction (`withTransaction`): bulkWrite `order` + `statusId`, creates Notification & ActivityLog
→ Cache invalidated → Socket.IO emits `task:reordered` (workspace-scoped or private-space user-scoped)
→ Connected browsers run `applyReorderedTasksFromSocket()`
→ On API error (e.g. 403 non-assignee), Zustand rolls back optimistic state & shows toast error.
```

### 2. Calendar View Workflow (Drag-to-Reschedule)
```text
User drags scheduled or unscheduled task card → Drops on `cal-date:YYYY-MM-DD`
→ CalendarTaskView checks `canUserEditTaskFields` (creator or owner)
→ Computes shifted `startDate` (preserving original multi-day duration) & new `dueDate`
→ Optimistic date preview applied in Calendar state
→ `useWorkspaceStore.updateTask(taskId, { startDate, dueDate })` → PATCH /tasks/:taskId
→ TaskService updates Task inside transaction + emits `task:updated` via Socket.IO
→ All views (List, Kanban, Calendar, Timeline) update automatically from shared store; error triggers rollback toast.
```

### 3. Timeline / Gantt View Workflow (Bar Drag, Edge Resize & Dependencies)
```text
User drags Gantt bar body (move) or left/right edge (resize) along Day/Week/Month axis
→ Window `pointermove` snaps delta to whole `deltaDays` (`dx / dayWidthPx`) live
→ On `pointerup`, commits `{ startDate, dueDate }` via PATCH /tasks/:taskId
→ Evaluates `getDependencyScheduleConflicts(task, taskMap)`:
   - If blocking task ends after dependent task starts (`blockerEnd > targetStart`), warns user and highlights arrow/ring in amber
   - SVG dependency connector arrows automatically redraw from updated coordinates
→ Socket.IO `task:updated` synchronizes bar positions and dependency links in real time.
```

---

## D. Database Design

### Reused Schemas (Zero Duplicate Collections)
- **`Task` (`tasks` collection, `backend/src/modules/tasks/task.model.ts`):**
  - Already stores: `statusId` (`ObjectId -> CustomStatus`), `order` (`number`), `startDate` (`Date | null`), `dueDate` (`Date | null`), `priority`, `assigneeIds`, `reporterId`, `tags`, `estimatedMinutes`, `loggedMinutes`, `customFieldValues`, `listId`, `folderId`, `spaceId`, `workspaceId`.
  - Batch-hydrated on read (`TaskService.hydrateTasks`) with `subtasks[]` and `dependencyTaskIds[]`.
- **`CustomStatus` (`custom_statuses` collection):** Provides ordered workflow columns (`name`, `color`, `category`, `order`, `spaceId`).
- **`TaskDependency` (`task_dependencies` collection):** Standalone edge collection (`{ workspaceId, taskId, dependsOnTaskId, type: "BLOCKS" }`) with BFS cycle detection (`wouldCreateDependencyCycle`). Standalone collection keeps `Task` documents small (`ADR-004`) while enabling full workspace dependency graphs.

### Newly Introduced Database Index (Only What Is Justified)
Added in `backend/src/modules/tasks/task.model.ts`:
```ts
taskSchema.index({ workspaceId: 1, isArchived: 1, dueDate: 1, startDate: 1 });
```
- **Why:** Accelerates Calendar and Timeline date-range window queries (`dueDateFrom..dueDateTo`, `startDateFrom..startDateTo`, and `unscheduled=true` filters) within a tenant `workspaceId`.
- Existing Kanban index `{ workspaceId: 1, listId: 1, isArchived: 1, statusId: 1, order: 1 }` is reused directly for column ordering.

---

## E. API Documentation

### 1. Reused Existing Endpoints (`/api/v1/workspaces/:workspaceId/...`)
- **`GET /tasks`** — `task:view`. Extended with optional query params:
  - `dueDateFrom?: ISO Date`, `dueDateTo?: ISO Date`
  - `startDateFrom?: ISO Date`, `startDateTo?: ISO Date`
  - `unscheduled?: "true" | "false"`
  - `sort`: added `"statusOrder"`, `"startDate"`, `"-startDate"` alongside `"order"`, `"priority"`, `"dueDate"`, `"createdAt"`.
- **`PATCH /tasks/:taskId`** — `task:update`. Used for editing dates (`startDate`, `dueDate`), priority, title, description, estimates, and status changes.
- **`POST /tasks`** — `task:create`. Used for direct column/calendar/timeline creation with `statusId`, `priority`, `startDate`, `dueDate`.
- **`POST /tasks/:taskId/dependencies`** (`{ dependsOnTaskId }`) & **`DELETE /tasks/:taskId/dependencies/:dependsOnTaskId`** — `task:update`. Reused in `TaskDetailDialog` with BFS cycle detection (`400 DEPENDENCY_CYCLE_DETECTED`) and real-time `task:updated` socket emission.

### 2. New Endpoint for Atomic Kanban Reordering
- **`PATCH /api/v1/workspaces/:workspaceId/tasks/reorder`**
  - **Middleware & Auth:** `authenticate` → `workspaceContext` → `requirePermission("task:update")` → CSRF protection → `validate({ body: reorderTasksSchema })`.
  - **Registered Before `/:taskId`:** Ensures Express routes `/reorder` accurately instead of matching `:taskId`.
  - **Request Body (`.strict()`):**
    ```json
    {
      "taskId": "67...",
      "targetStatusId": "67...",
      "targetListId": "67...",
      "orderedTaskIds": ["67...", "67...", "67..."]
    }
    ```
  - **Authorization Rules in `TaskService.reorderTasks()`:**
    - Caller must have access to the task/space (`assertSpaceAccess`).
    - If `targetStatusId` changes: enforces existing rule—assigned tasks can only have status moved by an assignee; unassigned tasks require creator or owner (`403` otherwise).
    - If `targetListId` changes: requires creator or workspace owner (`403` otherwise) and validates target list space access.
    - All `orderedTaskIds` are validated to belong to `workspaceId` inside a MongoDB transaction before executing `TaskModel.bulkWrite`.
  - **Response (`200 OK`):** `{ success: true, message: "Tasks reordered successfully.", data: { task, orderedTaskIds } }`.

---

## F. Frontend Architecture

| File | Role |
| :--- | :--- |
| `frontend/src/features/tasks/utils/task-view-utils.ts` | Shared filter (`search`, `assigneeId`, `priority`, `statusId`, `dueFilter`), sort (`order`, `priority`, `dueDate`, `startDate`, `title`, `createdAt`), RBAC capability helpers (`canUserChangeTaskStatus`, `canUserEditTaskFields`), custom-field formatter, and dependency schedule conflict calculator. |
| `frontend/src/features/tasks/components/task-view-toolbar.tsx` | Unified `List / Kanban / Calendar / Timeline` tab switcher, search input, filter dropdowns, sort selector, and Kanban group-by (`Status` vs `Priority`) selector. |
| `frontend/src/features/tasks/components/kanban-board-view.tsx` | `@dnd-kit/core` + `@dnd-kit/sortable` board with dynamic `CustomStatus` / `Priority` columns, draggable cards, `<DragOverlay>`, and per-column `+ Add task`. |
| `frontend/src/features/tasks/components/calendar-task-view.tsx` | `Month` / `Week` / `Day` interactive calendar with `date-fns`, `@dnd-kit` droppable date cells, multi-task `+N more` modal, and draggable `Unscheduled` tasks drawer. |
| `frontend/src/features/tasks/components/timeline-gantt-view.tsx` | Horizontal Gantt timeline with `Day` / `Week` / `Month` zoom, pointer-drag & edge-resize duration bars, SVG dependency arrows (`BLOCKS`), conflict warnings, Today line, and unscheduled quick-schedule list. |
| `frontend/src/features/tasks/components/task-views-workspace.tsx` | Shared orchestrator mounted in `/spaces` (`HierarchyWorkspace`) and `/my-tasks` (`Assigned to Me` & `Created by Me`), synchronizing ONE filter state, `TaskDetailDialog`, and `QuickCreateDialog`. |
| `frontend/src/features/tasks/components/task-detail-dialog.tsx` | Extended with `startDate` input and interactive **Blocked by** (`TaskDependency`) link/unlink UI. |
| `frontend/src/components/layout/quick-create-dialog.tsx` | Extended with `startDate` input and contextual defaults (`defaultStatusId`, `defaultPriority`, `defaultStartDate`, `defaultDueDate`). |

---

## G. Real-Time Architecture (`Socket.IO`)

- **New Event (`task:reordered`):** Emitted by `TaskService.reorderTasks()` with `{ workspaceId, task, orderedTaskIds }`. `SocketSyncProvider` (`frontend/src/components/providers/socket-sync-provider.tsx`) calls `useWorkspaceStore.applyReorderedTasksFromSocket()`, atomically updating both the moved task and sibling `order` values without duplicate keys.
- **Dependency Updates:** `addDependency()` and `removeDependency()` now emit `task:updated` so dependency arrows on Timeline and `Blocked by` badges stay live across connected clients.
- **Private Space Isolation (`TaskService.emitTaskRealtime()`):**
  - Public spaces emit to room `workspace:{workspaceId}`.
  - Private spaces (`space.isPrivate === true`) resolve authorized recipients strictly (`space.memberIds`, workspace `OWNER`/`ADMIN` members, task `reporterId`, and task `assigneeIds`) and emit to `user:{userId}` rooms only—preventing unauthorized members or guests from receiving private task updates over WebSockets.

---

## H. Security & Performance

- **RBAC & Multi-Tenancy:** `workspaceContext` verifies active membership; `reorder` validates every ID in `orderedTaskIds` against `workspaceId` inside a MongoDB transaction (`CROSS_TENANT_REFERENCE` on mismatch); status movement & field editing respect strict creator/assignee/owner guards.
- **Optimistic Concurrency & Rollback:** Board reorders and date updates apply optimistic UI immediately for zero-lag drag feel, while preserving the previous snapshot in `useWorkspaceStore` / local state to roll back cleanly on `403`/`400`/network failures.
- **Database Performance:** Compound indexes on `{ workspaceId, listId, isArchived, statusId, order }` and `{ workspaceId, isArchived, dueDate, startDate }`, plus batch `bulkWrite` in transactions and `$in` subtask/dependency hydration prevent N+1 queries and per-card write storms.

---

## I. Complete Data Flow Diagrams

### Multi-View Task State Synchronization
```mermaid
flowchart LR
    U[User Action: Drag Kanban / Drop Calendar / Resize Timeline] --> V[Shared TaskViewsWorkspace]
    V --> S[Zustand useWorkspaceStore - Optimistic Update]
    S --> API[Express /api/v1/workspaces/:id/tasks or /tasks/reorder]
    API --> SVC[TaskService - RBAC + Space ACL + Cycle Check]
    SVC --> DB[(MongoDB Transaction + Indexes)]
    SVC --> IO[Socket.IO emitTaskRealtime - Public Room or Private Users]
    IO --> CLI[Other Authorized Clients - SocketSyncProvider]
    CLI --> S
    API -->|Error 4xx/5xx| RB[Rollback Optimistic State + Error Toast]
```

### Kanban Atomic Reorder Sequence
```mermaid
sequenceDiagram
    participant U as User Browser
    participant Z as Zustand Store
    participant B as Backend TaskService
    participant M as MongoDB Session
    participant S as Socket.IO

    U->>Z: Drop task card into target column/index
    Z-->>U: Instant optimistic UI move & order update
    Z->>B: PATCH /tasks/reorder { taskId, targetStatusId, orderedTaskIds }
    B->>M: withTransaction -> verify IDs + bulkWrite orders + status + notification
    M-->>B: Committed
    B->>S: emit task:reordered (authorized recipients)
    B-->>Z: 200 OK { task, orderedTaskIds }
    S-->>Z: Reconcile ordered column state
```

---

## J. Learning Notes (Key Concepts with PulseFlow Examples)

1. **Multi-View Shared State (Single Source of Truth):** Instead of creating separate "Kanban items" or "Calendar events" in MongoDB, one `Task` array drives List, Kanban, Calendar, and Timeline. When you rename a task or change its date in Timeline, Kanban and Calendar show the change immediately because they read the same Zustand store slice.
2. **Optimistic Updates & Rollback:** Drag-and-drop feels sluggish if the card waits 150ms for the network before moving. Optimistic UI updates Zustand immediately, sends `PATCH /tasks/reorder`, and restores `previousTasks` if the server returns `403 Forbidden` (e.g., an unassigned user dragging a task across statuses).
3. **Atomic `bulkWrite` Reordering Inside Transactions:** Moving 1 card in a 20-card Kanban column changes the `order` index of multiple siblings. Instead of 20 separate HTTP `PATCH` calls that could race between two users, `PATCH /tasks/reorder` applies all `order` updates in one MongoDB transaction.
4. **Partial & Compound Indexes:** MongoDB reads `{ workspaceId, isArchived, dueDate, startDate }` efficiently in sorted order so date-bounded Calendar/Timeline queries don't scan archived or other-tenant tasks.
5. **BFS Cycle Detection (`TaskDependency`):** Before saving "Task C is blocked by Task A", the backend walks existing `BLOCKS` edges breadth-first (`wouldCreateDependencyCycle`) to prevent circular deadlocks (`A -> B -> C -> A`), while the frontend Timeline visually highlights schedule overlaps (`blockerEnd > targetStart`) using SVG Bezier connectors.
6. **Private-Space Socket Fan-Out:** Even though every active workspace member joins `workspace:{id}`, emitting private-space task updates to `workspace:{id}` would leak sensitive task titles over WebSockets. Checking `space.isPrivate` and fanning out only to authorized `user:{id}` rooms closes that leak completely.
