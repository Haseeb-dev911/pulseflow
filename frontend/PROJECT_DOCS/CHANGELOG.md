# Changelog — PulseFlow (`pulseflow-web`)

All notable verified changes to `pulseflow-web` are recorded here.

---

## [0.9.0] — Task & Project Templates Module (`2026-12-16`)

### Added
- **Templates Center (`/templates`, `src/features/templates/`):**
  - Added `template-service.ts`, `<TemplatesHub />`, `<TaskTemplateDialog />`, `<ProjectTemplateDialog />`, `<TemplatePreviewDialog />`, `<SaveTaskTemplateDialog />`, `<ApplyTaskTemplateDialog />`, `<SaveSpaceTemplateDialog />`, and `<ApplyProjectTemplateDialog />`, plus `/templates` route in `navigation.ts` and `AppSidebar`.
  - Supported search, category & visibility (`Workspace shared` / `Private`) filtering, active/archived view, sorting, grid/list layout switch, duplicate, archive/restore, and delete respecting PulseFlow RBAC.
- **Task Details, Quick Create & Spaces Integration (`task-detail-dialog.tsx`, `quick-create-dialog.tsx`, `hierarchy-workspace.tsx`, `workspace-store.ts`):**
  - Upgraded `TaskDetailDialog` with nested Subtasks (`parentSubtaskId` indentation & child creation), Checklists (`task.checklists`), Attachments upload/download/delete UI, and `"Save template"` trigger.
  - Added optional `"Start from template"` selector + property toggles inside `QuickCreateDialog`, and `"Save as template"` + `"From template"` inside `HierarchyWorkspace` (`/spaces`).

### Documentation
- Added `PROJECT_DOCS/TEMPLATES_IMPLEMENTATION_REPORT.md` (mirrored in `backend/PROJECT_DOCS/`) and updated `PROGRESS.md` & `CHANGELOG.md`.

---

## [0.8.0] — Recurring Tasks Module (`2026-12-16`)

### Added
- **Recurring Tasks Service, Store & Real-Time Sync (`src/features/recurring-tasks/`, `src/features/workspace/`, `src/components/providers/socket-sync-provider.tsx`):**
  - Added typed REST client (`recurring-tasks-service.ts`), formatting/timezone helpers (`recurrence-format.ts`), Zustand `recurringSeries` state + actions, and Socket.IO listeners (`recurrence:created`, `recurrence:updated`, `recurrence:deleted`).
- **Recurrence Configuration & Management UI (`src/features/recurring-tasks/components/`, `src/components/layout/quick-create-dialog.tsx`, `src/features/tasks/components/task-detail-dialog.tsx`):**
  - Built `RecurrenceConfigForm` supporting `DAILY`, `WEEKLY`, `MONTHLY` (`DAY_OF_MONTH` / `LAST_DAY`), `YEARLY`, `CUSTOM`, IANA timezones, end conditions (`NEVER`, `END_DATE`, `AFTER_OCCURRENCES`), generation strategies (`ON_SCHEDULE`, `WHEN_COMPLETED`, `BEFORE_DUE_DATE`), and subtask template cloning.
  - Integrated optional `"Make this a recurring task"` setup in `QuickCreateDialog` and full `<TaskRecurrencePanel />` + `Recurring #N` / `Customized` header badges + 3-option `RecurrenceEditScopeDialog` (`THIS_ONLY`, `THIS_AND_FUTURE`, `ENTIRE_SERIES`) inside `TaskDetailDialog`.
- **Views & Calendar Repeat Previews (`src/features/tasks/components/`, `src/app/(app)/my-tasks/page.tsx`, `src/features/spaces/components/hierarchy-workspace.tsx`):**
  - Added repeat badges across List, Kanban Board, Calendar, and My Tasks views, plus Calendar upcoming virtual repeat previews (`/recurring-tasks/calendar-preview`) and single-occurrence drag rescheduling (`recurrenceEditScope: "THIS_ONLY"`).

### Documentation
- Added `PROJECT_DOCS/RECURRING_TASKS_IMPLEMENTATION_REPORT.md` (mirrored in `backend/PROJECT_DOCS/`) and updated `PROGRESS.md` & `CHANGELOG.md`.

---

## [Global Search Phase 01] — Permission Alignment & Backend Audit Update (`2026-12-16`)

### Fixed
- **Whiteboard Navigation RBAC Consistency (`src/config/navigation.ts`):**
  - Updated `/whiteboards` in `PRIMARY_NAV_ITEMS` from `requiredPermission: "workspace:view"` to `requiredPermission: "doc:view"` so sidebar visibility matches `backend/src/modules/whiteboards/whiteboard.routes.ts`, Socket.IO whiteboard rooms, and Phase 01 Global Search ACLs under one consistent rule without weakening backend authorization.

### Documentation
- Updated `PROJECT_DOCS/GLOBAL_SEARCH_COMMAND_CENTER_AUDIT.md` (mirrored in `backend/PROJECT_DOCS/`) with Phase 01 backend security fixes, `SearchRepository` extraction, unified ranked/paginated `/search` contract, test results (`28/28` targeted Vitest tests + `frontend` `typecheck`/`lint` `0`), and Phase 02+ roadmap.

---

## [Audit] — Global Search & Command Center Codebase Audit (`2026-12-16`)
- Added read-only full-stack audit report (`frontend/PROJECT_DOCS/GLOBAL_SEARCH_COMMAND_CENTER_AUDIT.md`, mirrored in `backend/PROJECT_DOCS/`) covering existing shell/shortcut wiring, missing `cmdk`/`searchWorkspace()`/deep-link pieces, backend ACL gaps, proposed REST contracts, MongoDB indexes, testing plan, and 5-milestone rollout. Zero code files modified.

---

## [0.7.0] — Custom Member Tags, Granular Permissions & Backend Automations (`2026-12-16`)

### Added
- **People, Custom Tags & Granular Access (`src/app/(app)/people/page.tsx`, `src/features/people/components/`):**
  - Added `MemberTagsSection` for workspace-scoped tag CRUD (plus presets for Developer, Designer, QA Engineer, Project Lead, Finance, Marketing), tag filtering, and separate Role vs Tag badges.
  - Added `InviteMemberDialog`, `MemberAccessDialog`, and `PermissionMatrixEditor` allowing Admins/Owners to assign Role + optional Custom Tag + granular `grant`/`deny` overrides with live effective-permission computation and locked guardrails.
- **Effective Permission Resolution (`src/features/permissions/`, `src/features/workspace/`):**
  - Mirrored `resolveEffectivePermissions()` and permission policy invariants across `permissions.ts`, `use-permission.ts`, `useWorkspaceStore`, `member-tag-service.ts`, and `AcceptInvitationCard`.
- **Read-Only Backend Automation Activity Monitor (`src/features/settings/components/automation-activity-panel.tsx`, `src/app/(app)/settings/page.tsx`):**
  - Added `workspace:manage`-gated read-only monitor showing active backend rule counts and recent execution/retry/dead-letter outcomes with zero rule-builder UI.
- **Documentation (`frontend/PROJECT_DOCS/phases/PHASE_CUSTOM_TAGS_AND_AUTOMATIONS.md`):**
  - Added plain-English "Tech Talk" guide covering tags vs RBAC precedence, invitation integrity, schemas/indexes, the 23 backend automation rules, loop/idempotency/retry guarantees, and verification results.

### Fixed
- **Sidebar Effective Permissions & Invitation Override Preview (`2026-12-16`):**
  - Updated `useNavigationState()` (`src/features/navigation/hooks/use-navigation-state.ts`) to use `usePermissionCheck()` instead of `can(role, ...)` so sidebar navigation items reflect `customPermissions` (`grant` / `deny`) overrides accurately.
  - Updated `InvitationPreview`, `AcceptInvitationCard`, and `TimeEntry.endedAt?: string | null` to display granted/restricted permissions prior to invite acceptance and handle explicit `null` active-timer end dates cleanly.

---

## [0.6.0] — Advanced Modules: Docs, Goals, Forms & Whiteboards (`2026-12-14`)

### Added
- **Docs (`src/features/docs/`, `src/app/(app)/docs/page.tsx`):**
  - Built full Tiptap rich-text editor (`DocRichEditor`) with H1–H3, lists, checklists, tables, colors/highlights, links, dividers, slash (`/`) commands, debounced autosave, Cloudinary inline image uploads, nested doc tree, comments panel, version history drawer with restore, private/workspace share modal, embedded PulseFlow task links, and live Socket.IO collaboration (`doc:join`/`doc:sync`/`doc:presence`).
- **Goals (`src/features/goals/`, `src/app/(app)/goals/page.tsx`):**
  - Built `GoalsDashboardView`, `GoalFormDialog`, and `GoalDetailDrawer` supporting workspace/team/private visibility, all 5 target types (`NUMBER`, `CURRENCY`, `PERCENTAGE`, `BOOLEAN`, `TASK`), real-time progress recalculation from linked Tasks, and SVG progress-over-time history chart.
- **Forms (`src/features/forms/`, `src/app/(app)/forms/page.tsx`, `src/app/f/[slug]/page.tsx`):**
  - Built `@dnd-kit/sortable` Form Builder supporting 15 field types, live preview, custom accent colors/slugs, public unauthenticated intake route (`/f/[slug]`), Cloudinary file uploads, submissions review/CSV export, and idempotent convert-to-task workflow.
- **Whiteboards (`src/features/whiteboards/`, `src/app/(app)/whiteboards/page.tsx`):**
  - Built interactive infinite spatial canvas (`PulseFlowCanvasEngine`) with sticky notes, shapes, connectors, freehand drawing, multi-select marquee, resize, duplicate, group/ungroup, undo/redo, minimap, named snapshots & restore, spatial comments, live Entity Cards (Tasks, Goals, Docs, Users), and Socket.IO collaborator cursors & delta sync.
- **Documentation (`frontend/PROJECT_DOCS/PHASE_07_ADVANCED_MODULES.md`):**
  - Added full architecture, DB schema, REST/Socket API, security, performance, Mermaid diagrams, and learning glossary documentation.

---

## [0.5.0] — Multi-View Task Engines: Kanban, Calendar & Timeline (`2026-12-14`)

### Added
- **Shared Task View Engine (`src/features/tasks/`):**
  - Built `TaskViewsWorkspace`, `TaskViewToolbar`, and `task-view-utils.ts` providing shared `List`, `Kanban`, `Calendar`, and `Timeline` switching, search, assignee/priority/status/due filters, sorting, and RBAC permission helpers across `/spaces` and `/my-tasks`.
- **Kanban Board (`src/features/tasks/components/kanban-board-view.tsx`):**
  - Implemented `@dnd-kit/core` + `@dnd-kit/sortable` drag-and-drop columns generated from `CustomStatus` records (with Priority grouping toggle), intra-column persistent ordering, cross-column status movement with optimistic rollback (`reorderTasks`), and column `+ Add task`.
- **Calendar View (`src/features/tasks/components/calendar-task-view.tsx`):**
  - Implemented Month, Week, and Day calendar layouts using `date-fns` and `@dnd-kit/core`, drag-to-reschedule across date cells, overflow day modal, direct date task creation, and draggable `Unscheduled` tasks drawer.
- **Timeline / Gantt View (`src/features/tasks/components/timeline-gantt-view.tsx`):**
  - Implemented horizontal Gantt timeline with Day/Week/Month zoom, pointer drag-to-move and edge resize (`startDate`/`dueDate`), SVG dependency connector arrows (`BLOCKS`) with conflict detection, Today marker, and quick scheduling for unscheduled tasks.
- **Start Date, Dependencies & Real-Time Sync (`task-detail-dialog.tsx`, `quick-create-dialog.tsx`, `socket-sync-provider.tsx`):**
  - Added `startDate` editing and interactive `Blocked by` (`TaskDependency`) linking/unlinking in `TaskDetailDialog`, contextual defaults in `QuickCreateDialog`, and `task:reordered` real-time Socket.IO reconciliation.
- **Documentation (`frontend/PROJECT_DOCS/PHASE_06_MULTI_VIEW_TASK_ENGINES.md`):**
  - Authored complete architecture, schema, API, Socket.IO, Mermaid data-flow, and learning documentation for the multi-view task engine.

---

## [0.4.0] — Task Detail Modal, Dashboards Analytics, Persistent Timer & Account Profile (`2026-12-11`)

### Added
- **Task Detail Window & Created Tasks View (`src/features/tasks/components/task-detail-dialog.tsx`, `src/app/(app)/my-tasks/page.tsx`, `src/features/spaces/components/hierarchy-workspace.tsx`):**
  - Built `TaskDetailDialog` opening on task click in `/my-tasks` and `/spaces` with live Status/Priority selectors, Title/Description/Due Date/Estimate editing, Assignee toggles, Subtasks checklist, Comments thread, Delete action, and Assignee-only Timer controls.
  - Added **Assigned to Me** and **Created by Me** tabs to `/my-tasks` backed by `fetchAssignedTasks` and `fetchReportedTasks`.
- **Interactive Dashboards (`src/app/(app)/dashboards/page.tsx`, `src/features/workspace/services/dashboard-service.ts`):**
  - Built **Workspace Overview** (KPI cards, Tasks by Status stacked bar, Priority Distribution, Space completion bars, 7-Day Task Velocity, Team Workload, and Recent Activity) and **Custom Boards** (create/delete dashboards, add/remove live widgets).
- **Persistent Timer & Tab-Close Save (`src/components/providers/socket-sync-provider.tsx`, `src/components/layout/top-header.tsx`):**
  - Hydrates running DB timer globally on workspace load, renders a live running-timer pill + Stop control in `TopHeader`, and stops/saves the active timer to MongoDB via `keepalive` fetch on browser tab close (`pagehide`).
- **Top-Right Profile & Password Editor (`src/components/layout/user-profile-menu.tsx`):**
  - Added **Edit profile** and **Change password** modal directly in `UserProfileMenu` wired to `updateProfile` (`PATCH /users/me`) and `changePassword` (`POST /auth/change-password`).
- **Styled Browser Console Request & Error Logging (`src/lib/api-client.ts`):**
  - Logs every API call with color-coded status badge, method, full URL, duration (`ms`), and raw `debugError` text in DevTools while preserving friendly UI error messages.

### Fixed
- **Duplicate Keys, Loading Boundary, Comments & Strict UI Rules (`2026-12-11`):**
  - Deduplicated `tasks` and `timeEntries` in `workspace-store.ts` (`createTask`, `startTimer`, `createManualTimeEntry`) to prevent duplicate React keys when Socket.IO events race with REST responses.
  - Added `src/app/(app)/loading.tsx` and stabilized `TaskDetailDialog` comment fetching (`activeTaskId` dependency + live `task:comment` socket updates).
  - Removed internal task key codes (`task.key` / `AP-101`) across UI views and displayed assignee avatars/names in task rows.
  - Restricted `UserProfileMenu` profile editing strictly to display name and password (removing job title, department, and timezone fields).
  - Enforced strict ownership UI gating: creator/owner-only task edits & deletion, owner-only assignee changes and time entry deletes, assignee-only status updates, and shared read-only Team Workload visibility.
  - Switched `PermissionGuard` usages across `home`, `my-tasks`, `settings`, `top-header`, and `app-sidebar` from `mode="disable"` to `mode="hide"` so unauthorized controls are hidden instead of disabled.
  - Removed `"Live Socket"` and `"Phase X"` development labels from `inbox`, `dashboards`, `docs`, `forms`, `goals`, `whiteboards`, and `hierarchy-workspace`.

---

## [0.3.0] — Real-Time Socket.IO, Inbox Direct Chat, Assignee Timers & Team Workload (`2026-12-11`)

### Added
- **Real-Time Socket.IO Client (`src/lib/socket-client.ts`, `src/components/providers/socket-sync-provider.tsx`):**
  - Connected `socket.io-client` inside `AppShell` to automatically sync `task:created`, `task:updated`, `task:assigned`, `task:deleted`, `notification:new`, `timer:started`, `timer:stopped`, `time_entry:created`, `time_entry:deleted`, `chat:room`, and `chat:message` events in real time.
- **Inbox Direct Chat (`src/app/(app)/inbox/page.tsx`, `src/features/workspace/services/chat-service.ts`):**
  - Added `Messages` tab with `+` ("New message") workspace member picker dialog, inline workspace members list, 1-on-1 direct room creation (`openDirectChatRoom`), live typing indicator (`chat:typing`), and real-time Socket.IO messaging alongside `Unread` / `All` notifications and pending invitations.
- **Task Estimates, My Tasks & Assignee-Only Timers (`quick-create-dialog.tsx`, `my-tasks/page.tsx`, `hierarchy-workspace.tsx`, `time-tracking/page.tsx`):**
  - Added optional **Estimated time** (`hrs`/`mins` + quick presets `30m`, `1h`, `2h`, `4h`) when creating tasks in `QuickCreateDialog`.
  - Updated `/my-tasks` to fetch fresh assigned tasks via `fetchAssignedTasks`, display estimate/logged badges, and allow assignees to start/stop live task timers inline.
  - Restricted **Start timer** across `/time-tracking` and `/spaces` strictly to tasks assigned to the active user (`task.assigneeIds.includes(user.id)`).
- **Team Workload View (`src/app/(app)/time-tracking/page.tsx`, `src/features/workspace/services/time-tracking-service.ts`):**
  - Added `Team Workload` tab (visible to `OWNER`, `ADMIN`, `MANAGER` via `time:view_all`) displaying per-member open/completed task counts, estimated vs logged hours, progress bars, and live running timers.

### Fixed
- **API Client Error Sanitization (`src/lib/api-client.ts`):**
  - Logged raw network/API errors to `console.error` while showing friendly, user-safe messages (`"Oops, sorry! Something went wrong on our end..."`) for `5xx`, network, and technical errors across all API calls.

---

## [0.2.0] — Phase 05: Workspace Hierarchy (`2026-12-10`)

### Added
- **Hierarchy CRUD & Services (`src/types/workspace.ts`, `src/features/workspace/`):**
  - Added `isArchived` / `archivedAt` metadata across `Workspace`, `Space`, `Folder`, and `List`.
  - Implemented `updateWorkspace`, `deleteWorkspace`, `updateSpace`, `archiveSpace`, `restoreSpace`, `deleteSpace`, `addSpaceMember`, `removeSpaceMember`, `updateFolder`, `archiveFolder`, `restoreFolder`, `deleteFolder`, `updateList`, `archiveList`, `restoreList`, `deleteList`, `createCustomStatus`, `updateCustomStatus`, `deleteCustomStatus`, `createCustomField`, `updateCustomField`, and `deleteCustomField` in `workspace-service.ts` and `useWorkspaceStore`.
- **Spaces & Hierarchy UI (`src/features/spaces/components/`, `src/app/(app)/spaces/page.tsx`):**
  - Built `HierarchyWorkspace` with live search, `Structure & lists`, `Members & privacy`, `Statuses & fields`, and `Archive` tabs.
  - Added `HierarchyDialogs` (`WorkspaceFormDialog`, `SpaceFormDialog`, `FolderFormDialog`, `ListFormDialog`, `DeleteHierarchyDialog`) using `react-hook-form` + `zod`.
  - Added `SpaceMembersPanel` (Public/Private Space toggle + Space member add/remove) and `SpaceCustomizationPanel` (Custom Statuses & Custom Fields CRUD).
  - Enabled moving Lists between Folders and Space root (`folderId: null`), and safely restoring or deleting archived items.
- **Sidebar & Navigation Sync (`src/features/navigation/`, `src/components/layout/`):**
  - Consolidated `use-navigation-state.ts` onto `PRIMARY_NAV_ITEMS` from `src/config/navigation.ts` (ADR-009).
  - Updated `SpaceTree`, `QuickCreateDialog`, and `GlobalSearchDialog` to hide archived items, enforce private-space visibility, and provide inline sidebar hierarchy context menus.

---

## [0.1.0] — Milestone 1 Complete (`2026-12-10`)

### Added
- **Project Scaffold & Design System (`scaffold`):**
  - Initialized Next.js `16.5.1` App Router project in `pulseflow-web/` with React `19.3.1`, TypeScript `5.9.3`, Tailwind CSS `4.3.3`, ESLint `10.16.0`.
  - Installed Milestone 1 packages (`zustand`, `zod`, `react-hook-form`, `@hookform/resolvers`, `sonner`, `lucide-react`, `radix-ui`, `shadcn`, `clsx`, `tailwind-merge`, `class-variance-authority`, `cn`, `tw-animate-css`).
  - Configured `src/app/globals.css` (`oklch` light/dark tokens, `.bg-brand-gradient`, `.text-gradient`, reduced-motion rules) and `src/app/layout.tsx` (`Inter`, `Plus_Jakarta_Sans`, `JetBrains_Mono`).
  - Implemented zero-flash `ThemeProvider` + `ThemeScript` and `AppProviders`, plus 16 `shadcn/ui` primitives under `src/components/ui/`.
  - Installed `frontend-design` and `vercel-react-best-practices` skills under `e:\Arzen\Clickup\.agents\skills\`.
- **Core Data, RBAC & Stores (`core-data`):**
  - Added all 20 strict TypeScript domain entities across `src/types/{auth,workspace,task,engagement,index}.ts` (zero `any` types).
  - Implemented centralized 5-role RBAC (`src/features/permissions/{permissions.ts,use-permission.ts,permission-guard.tsx,index.ts}`).
  - Created connected seed dataset in `src/mock-data/{users,workspaces,hierarchy,tasks,engagement,index}.ts`.
  - Implemented mock dev-session `useAuthStore` + `auth-service.ts`, `useWorkspaceStore` + `workspace-service.ts`, and `src/config/navigation.ts`.
- **Authentication, Onboarding & Root Redirect (`auth-ui`):**
  - Implemented hydration-aware root `/` redirector (`src/app/page.tsx`).
  - Implemented `(auth)` layout and routes (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/accept-invitation`) plus `DevUserSwitcher`.
  - Implemented `(onboarding)` layout and 4-step `OnboardingWizard` (`/onboarding`).
- **Application Shell, Navigation & Home (`shell-ui`):**
  - Implemented common components (`BrandLogo`, `EmptyState`, `ErrorState`, `PageHeader`, `ThemeToggle`, loading skeletons).
  - Implemented `AppShell`, collapsible `AppSidebar`, `SpaceTree`, `WorkspaceSwitcher`, `TopHeader`, `GlobalSearchDialog` (`Ctrl+K`), `QuickCreateDialog`, `NotificationsPopover`, `UserProfileMenu`, and `DevRoleSwitcherMenu`.
  - Implemented `(app)/layout.tsx` route guard, personalized `/home` page, and 11 `(app)` module shells (`/inbox`, `/my-tasks`, `/spaces`, `/dashboards`, `/docs`, `/goals`, `/whiteboards`, `/forms`, `/time-tracking`, `/people`, `/settings`).
- **Documentation System (`docs`):**
  - Created and synced `README.md` and 11 `PROJECT_DOCS/*.md` documents with verified Milestone 1 state.

### Fixed & Verified
- Updated `next.config.ts` with `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` so `npm run build` succeeds on Node.js 24 without Turbopack loopback `EACCES`.
- Aligned `src/config/navigation.ts` (`PRIMARY_NAV_ITEMS`, `AUTH_ROUTES`, `ROUTE_META`) to all 12 `(app)` routes and `/accept-invitation`.
- Added `useAuthStore.persist?.hasHydrated()` fallback and `!user.hasCompletedOnboarding` check to `src/app/(app)/layout.tsx`.
- Verified `npm run typecheck`, `npm run lint`, and `npm run build` (`23/23` static pages generated) all exit with code `0`.
