# Implementation Report — Recurring Tasks Module (`M13`)

**Date:** 2026-12-16  
**Project:** PulseFlow (`pulseflow-web` + `pulseflow-backend`)  
**Scope:** End-to-end Recurring Tasks engine (Backend, Database, Scheduler Worker, Socket.IO, Calendar Preview & Drag Integration, Notifications, Activity Logs, RBAC & Private Space ACLs, Frontend UI, Unit & Integration Tests).

---

## 1. Module Architecture

PulseFlow's Recurring Tasks system extends the existing `tasks` domain rather than duplicating task storage or notification pipelines. A single canonical **`RecurringTaskSeries`** configuration drives automated generation of standard `Task` documents inside the existing `tasks` collection, while preserving full series traceability, timezone-accurate scheduling, edit-scope propagation, and existing permission boundaries.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Frontend (`pulseflow-web`)                     │
│  QuickCreateDialog  |  TaskDetailDialog + TaskRecurrencePanel          │
│  List / Kanban / Calendar (Upcoming Repeat Previews) / My Tasks       │
│  SocketSyncProvider (`recurrence:created | updated | deleted`)         │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ REST `/api/v1/workspaces/:workspaceId/recurring-tasks`
                                │      + `PATCH /tasks/:taskId` (`recurrenceEditScope`)
┌───────────────────────────────▼─────────────────────────────────────────┐
│                     Backend Domain Module (`recurring-tasks/`)          │
│  recurring-tasks.routes.ts -> controller -> recurring-tasks.service.ts  │
│  recurrence-schedule.util.ts (IANA DST date math)                       │
│  recurring-series.repository.ts <-> MongoDB `recurring_task_series`     │
│  RecurrenceSchedulerWorker (60s sweep -> `processDueSchedules`)         │
└──────────┬───────────────────────┬──────────────────────────┬───────────┘
           │ creates/syncs         │ triggers completion      │ emits ACL-scoped
           ▼                       ▼                          ▼
  `TaskRepository`         `TaskService` hooks       `NotificationModel`,
  (`tasks` + `subtasks`)   (status category=DONE,    `ActivityLogModel`,
                            scoped task edits)       Socket.IO room events
```

---

## 2. Database Design

### 2.1 New Collection: `recurring_task_series` (`RecurringTaskSeriesModel`)

- **Core Hierarchy & Ownership:** `workspaceId`, `spaceId`, `folderId?`, `listId`, `createdById`, `latestTaskId?`, `status` (`"ACTIVE" | "PAUSED" | "STOPPED" | "COMPLETED"`), `isArchived`.
- **Embedded Bounded Template (`template`):** `title`, `description`, `statusId`, `priority`, `assigneeIds`, `watcherIds`, `tags`, `estimatedMinutes?`, `storyPoints?`, `durationDays?`, `customFieldValues`, `copySubtasks`, `subtaskTemplates` (`title`, `assigneeId?`, `order`). Embedding keeps template reads/updates atomic and bounded cleanly under MongoDB's 16 MB limit.
- **Schedule Configuration (`schedule`):** `frequency` (`"DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "CUSTOM"`), `customUnit` (`"DAYS" | "WEEKS" | "MONTHS"`), `interval`, `weekdays` (`0..6`), `monthlyMode` (`"DAY_OF_MONTH" | "LAST_DAY"`), `daysOfMonth` (`1..31`), `yearlyMonth` (`1..12`), `yearlyDay` (`1..31`), `startDate`, `timezone` (validated IANA identifier), `endType` (`"NEVER" | "END_DATE" | "AFTER_OCCURRENCES"`), `endDate?`, `maxOccurrences?`.
- **Generation Strategy (`generation`):** `strategy` (`"ON_SCHEDULE" | "WHEN_COMPLETED" | "BEFORE_DUE_DATE"`), `daysBeforeDue?`.
- **Runtime Cursors & Concurrency Lease:** `generatedCount`, `nextDueDate`, `nextTriggerAt`, `lastGeneratedAt`, `upcomingNotifiedOccurrence`, `seriesVersion`, plus `select: false` lease fields `processingLockUntil` and `processingLockId`.

### 2.2 Extensions to `tasks` (`TaskModel`)

Optional fields added cleanly to existing `Task` documents (backward-compatible defaults):
- `recurrenceSeriesId?: ObjectId | null` (`ref: "RecurringTaskSeries"`)
- `recurrenceOccurrenceNumber?: number | null` (`>= 1`)
- `recurrenceScheduledFor?: Date | null`
- `isRecurrenceDetached: boolean` (default `false` — prevents series-wide edits from overwriting individually customized occurrences)

### 2.3 Indexes

- **`tasks` partial unique idempotency index:**
  `{ workspaceId: 1, recurrenceSeriesId: 1, recurrenceOccurrenceNumber: 1 }` with `{ unique: true, partialFilterExpression: { recurrenceSeriesId: { $type: "objectId" }, recurrenceOccurrenceNumber: { $type: "number" } } }` — guarantees at the storage engine level that concurrent workers or retries cannot create two tasks for the same occurrence number.
- **`recurring_task_series` compound indexes:**
  1. `{ status: 1, isArchived: 1, "generation.strategy": 1, nextTriggerAt: 1 }` (scheduler due-series sweep)
  2. `{ workspaceId: 1, isArchived: 1, status: 1, nextDueDate: 1 }` (Calendar previews & upcoming alerts)
  3. `{ workspaceId: 1, spaceId: 1, isArchived: 1, createdAt: -1 }` (Space-filtered listing)
  4. `{ workspaceId: 1, listId: 1, isArchived: 1 }` (List lookup)

---

## 3. Recurrence Lifecycle, Scheduling & Generation Strategies

### 3.1 Supported Recurrence Rules (`recurrence-schedule.util.ts`)
- **Intervals:** `DAILY`, `WEEKLY` (specific weekdays + multi-week strides), `MONTHLY` (`DAY_OF_MONTH` with short-month clamping e.g. 31st -> 28th/29th/30th, or `LAST_DAY`), `YEARLY` (leap-day clamping), and `CUSTOM` (`DAYS | WEEKS | MONTHS` with custom interval `>= 1`).
- **Timezone & DST Handling:** Uses native `Intl.DateTimeFormat` and 3-pass `zonedLocalToUtc` conversion so wall-clock hour/minute stay consistent across Daylight Saving Time transitions (e.g., `America/New_York` 09:00 EST -> 09:00 EDT).
- **End Conditions:** `NEVER`, `END_DATE`, and `AFTER_OCCURRENCES` (marking series `COMPLETED` once exhausted and emitting `TASK_RECURRING_ENDED`).

### 3.2 Generation Strategies
1. **`ON_SCHEDULE`:** Next occurrence is triggered at `nextDueDate` (and emits a single deduplicated `TASK_RECURRING_UPCOMING` notification within the 24h pre-due window).
2. **`BEFORE_DUE_DATE`:** Next occurrence is generated `daysBeforeDue` days prior to `nextDueDate` via `computeTriggerAtForOccurrence`, advancing `nextDueDate` to occurrence `N + 1`.
3. **`WHEN_COMPLETED`:** Scheduler waits (`nextTriggerAt = null`); `TaskService.updateTask` and `TaskService.reorderTasks` invoke `recurringTasksService.handleTaskCompleted` when an occurrence transitions into a `DONE` custom status, atomically generating the next occurrence from completion time.

### 3.3 Background Scheduler, Catch-Up & Concurrency Safety
- **`RecurrenceSchedulerWorker`** (`workers/recurrence-scheduler.worker.ts`) starts during server boot (`INTERVAL = 60_000ms`, timer `.unref()`ed, disabled in `NODE_ENV=test`, guarded by `isTickRunning`), invoking `processDueSchedules()`.
- **Atomic Lease & Transactions:** Each due series is claimed atomically via `claimProcessingLease` (`processingLockUntil` + `processingLockId`), processed inside `withTransaction`, and released cleanly on completion or failure.
- **Missed Schedules & Catch-Up:** On startup or delayed ticks, `processDueSchedules()` loops through elapsed trigger points (capped per sweep for safety) to generate missed occurrences in sequence without starving restarts.
- **Double-Layer Idempotency:** Atomic lease lock + `tasks` partial unique index (`E11000` graceful recovery returning the already-created occurrence).

### 3.4 Three Edit Scopes & Detachment Protection
- **`THIS_ONLY`:** Updates only the target task and marks `isRecurrenceDetached = true` so subsequent series edits preserve manual changes.
- **`THIS_AND_FUTURE`:** Updates the target task (clearing detachment), updates the series `template`, and propagates changes to all open (`!DONE`) non-detached occurrences with `recurrenceOccurrenceNumber >= targetOccurrence`.
- **`ENTIRE_SERIES`:** Updates the series `template`/`schedule`/`generation` and syncs all open non-detached occurrences across the series.

---

## 4. API Endpoints

Base path: `/api/v1/workspaces/:workspaceId/recurring-tasks` (all protected by `authenticate`, `workspaceContext`, Zod validation, CSRF on mutations, Private Space ACL filtering, and RBAC):

| Method | Path | Permission | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `task:view` | List visible recurring series (`spaceId?`, `listId?`, `status?`, `includeArchived?`) |
| `GET` | `/calendar-preview` | `task:view` | Preview virtual upcoming occurrences for Calendar date ranges (`from`, `to`) |
| `POST` | `/` | `task:create` (+ `task:assign` if assignees) | Create series from scratch or attach to `sourceTaskId` (`createInitialOccurrence` option) |
| `GET` | `/:seriesId` | `task:view` | Fetch series details, generated `Task` occurrences, and projected `upcomingDates` |
| `PATCH` | `/:seriesId` | `task:update` + creator/owner | Update schedule/generation/template with `editScope` (`THIS_ONLY`, `THIS_AND_FUTURE`, `ENTIRE_SERIES`) |
| `POST` | `/:seriesId/pause` | `task:update` + creator/owner | Pause active generation (`PAUSED`) |
| `POST` | `/:seriesId/resume` | `task:update` + creator/owner | Resume paused series (`ACTIVE`) |
| `POST` | `/:seriesId/stop` | `task:update` + creator/owner | Permanently end series (`STOPPED`) |
| `POST` | `/:seriesId/generate-now` | `task:create` + creator/owner | Force-generate the next occurrence immediately |
| `DELETE` | `/:seriesId` | `task:delete` + creator/owner | Delete series (`deleteOccurrences=true\|false` to purge or unlink tasks) |

Also extended: `PATCH /api/v1/workspaces/:workspaceId/tasks/:taskId` accepts optional `recurrenceEditScope` (`"THIS_ONLY" | "THIS_AND_FUTURE" | "ENTIRE_SERIES"`).

---

## 5. Notifications, Activity Logs, Real-Time & Permissions

- **Notifications (`NotificationType`):** `TASK_RECURRING_GENERATED`, `TASK_RECURRING_UPCOMING`, `TASK_RECURRING_ENDED`, `TASK_RECURRING_UPDATED` persisted via `NotificationModel` and emitted live over Socket.IO.
- **Activity Logs (`ActivityEntityType`):** `"RECURRING_TASK"` entries recorded for create, update, pause, resume, stop, generate-now, occurrence generation, and delete.
- **Socket.IO Isolation:** `recurrence:created`, `recurrence:updated`, and `recurrence:deleted` respect Private Space membership (emitted to authorized space members only via `getAuthorizedSocketUserIds` / existing workspace broadcast helpers).
- **RBAC & Tenant Isolation:** Every service method validates `workspaceId` ownership of `spaceId`, `listId`, `statusId`, `assigneeIds`, `watcherIds`, and `customFields`. Series mutations require effective `task:update`/`task:delete`/`task:create` plus series creator or workspace `OWNER` ownership, preventing privilege escalation or cross-workspace leakage.

---

## 6. Files Created & Modified

### Backend Created
- `backend/src/modules/recurring-tasks/recurrence-schedule.util.ts`
- `backend/src/modules/recurring-tasks/recurring-series.model.ts`
- `backend/src/modules/recurring-tasks/recurring-series.validation.ts`
- `backend/src/modules/recurring-tasks/recurring-series.repository.ts`
- `backend/src/modules/recurring-tasks/recurring-tasks.service.ts`
- `backend/src/modules/recurring-tasks/recurring-tasks.controller.ts`
- `backend/src/modules/recurring-tasks/recurring-tasks.routes.ts`
- `backend/src/modules/recurring-tasks/workers/recurrence-scheduler.worker.ts`
- `backend/tests/unit/recurrence-schedule.test.ts`
- `backend/tests/integration/recurring-tasks.test.ts`

### Backend Modified
- `backend/src/modules/workspaces/workspace-hooks.port.ts`
- `backend/src/modules/notifications/notification.model.ts`
- `backend/src/modules/activity-logs/activity-log.model.ts`
- `backend/src/modules/tasks/task.model.ts`
- `backend/src/modules/tasks/task.repository.ts`
- `backend/src/modules/tasks/task.validation.ts`
- `backend/src/modules/tasks/task.service.ts`
- `backend/src/modules/index.ts`
- `backend/src/server.ts`

### Frontend Created
- `frontend/src/features/recurring-tasks/services/recurring-tasks-service.ts`
- `frontend/src/features/recurring-tasks/utils/recurrence-format.ts`
- `frontend/src/features/recurring-tasks/components/recurrence-config-form.tsx`
- `frontend/src/features/recurring-tasks/components/recurrence-edit-scope-dialog.tsx`
- `frontend/src/features/recurring-tasks/components/task-recurrence-panel.tsx`

### Frontend Modified
- `frontend/src/types/engagement.ts`, `frontend/src/types/task.ts`, `frontend/src/types/index.ts`
- `frontend/src/features/workspace/types/index.ts`
- `frontend/src/features/workspace/services/workspace-service.ts`
- `frontend/src/features/workspace/store/workspace-store.ts`
- `frontend/src/components/providers/socket-sync-provider.tsx`
- `frontend/src/components/layout/quick-create-dialog.tsx`
- `frontend/src/features/tasks/components/task-detail-dialog.tsx`
- `frontend/src/features/tasks/components/task-views-workspace.tsx`
- `frontend/src/features/tasks/components/kanban-board-view.tsx`
- `frontend/src/features/tasks/components/calendar-task-view.tsx`
- `frontend/src/features/spaces/components/hierarchy-workspace.tsx`
- `frontend/src/app/(app)/my-tasks/page.tsx`

### Documentation Created & Updated
- `backend/PROJECT_DOCS/RECURRING_TASKS_IMPLEMENTATION_REPORT.md` & `frontend/PROJECT_DOCS/RECURRING_TASKS_IMPLEMENTATION_REPORT.md`
- `backend/PROJECT_DOCS/DATABASE_DESIGN.md`
- `backend/PROJECT_DOCS/API_REFERENCE.md`
- `backend/PROJECT_DOCS/PROGRESS.md`, `backend/PROJECT_DOCS/CHANGELOG.md`
- `frontend/PROJECT_DOCS/PROGRESS.md`, `frontend/PROJECT_DOCS/CHANGELOG.md`

---

## 7. Verification Results (Latest Post-Implementation Runs)

| Target | Command | Result |
| :--- | :--- | :--- |
| Backend Typecheck, Lint & Build | `npm run typecheck; npm run lint; npm run build` | Passed (`exit 0`, zero TS/ESLint issues) |
| Unit Tests (Schedule & DST) | `npx vitest run tests/unit/recurrence-schedule.test.ts` | Passed (`1/1` file, `5/5` tests) |
| Integration Tests (Recurring Tasks) | `npx vitest run tests/integration/recurring-tasks.test.ts` | Passed (`1/1` file, `4/4` tests) |
| Integration Tests (Tasks & Dependencies) | `npx vitest run tests/integration/tasks-dependencies.test.ts` | Passed (`1/1` file, `7/7` tests) |
| Integration Tests (Notifications & Engagement) | `npx vitest run tests/integration/engagement-modules.test.ts` | Passed (`1/1` file, `5/5` tests) |
| Integration Tests (Search & ACL) | `npx vitest run tests/integration/search.test.ts` | Passed (`1/1` file, `5/5` tests) |
| Security Controls Suite | `npx vitest run tests/security/security.test.ts` | Passed (`1/1` file, `10/10` tests) |
| Frontend Typecheck & Lint | `npm run typecheck; npm run lint` | Passed (`exit 0`) |
| Frontend Production Build | `npm run build` (`BypassSandbox: true` for Google Fonts) | Passed (`exit 0`, `28/28` routes built) |

*(Note: All 6 targeted Vitest suites above — 36/36 tests total — were executed sequentially in small batches to avoid a Windows/Node 24 multi-worker teardown quirk with `MongoMemoryReplSet`. The entire pre-existing unrelated backend suite files were not re-run in bulk in this final verification pass.)*

---

## 8. Known Limitations & Remaining Work

- **Monthly Ordinal Weekdays (e.g., "First Monday of Month"):** Currently `MONTHLY` supports `DAY_OF_MONTH` (days `1..31` with short-month clamping) and `LAST_DAY`; relative weekday ordinals (e.g. `2nd Tuesday`) can be added inside `recurrence-schedule.util.ts` in a future iteration.
- **Single-Process Interval Scheduler:** `RecurrenceSchedulerWorker` runs as an in-process 60s `setInterval` sweep with atomic MongoDB lease locking so horizontal replicas remain safe from duplicate generation, though high-scale deployments with tens of thousands of series would benefit from batch partitioning or a dedicated queue worker.
- **Calendar Drag on Virtual Previews:** Real persisted `Task` occurrences in Calendar support drag-and-drop rescheduling (sending `recurrenceEditScope: "THIS_ONLY"`), whereas dashed virtual future preview chips open the owning series configuration / latest occurrence on click rather than being draggable prior to materialization.
