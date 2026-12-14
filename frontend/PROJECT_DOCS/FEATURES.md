# Features Inventory — PulseFlow (`pulseflow-web`)

## Status Definitions

- `NOT_STARTED`: No UI or feature flow written beyond baseline types/mock data.
- `IN_PROGRESS`: Foundation data/types or a Milestone 1 module shell exists, while full module CRUD/views are still unbuilt.
- `IMPLEMENTED`: Complete feature scope for the current milestone is built in `src/`.
- `TESTED`: Verified via `npm run typecheck`, `npm run lint`, and `npm run build` (plus interactive/route inspection).
- `BLOCKED`: Waiting on an external dependency or unresolved decision.

---

## Complete 20-Module Feature Matrix

| # | Module | Scope & Key Capabilities | Milestone / Phase | Status | Verified Reality / Notes |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Auth** | Login, Signup, Forgot/Reset Password, Verify Email, Invite Acceptance, dev-only `localStorage` mock session & `DevUserSwitcher` | Milestone 1 (Phase 02) | `TESTED` | All 6 `(auth)` routes + `useAuthStore` + `auth-service.ts` built and passing `typecheck`/`lint`/`build`. Note: `verify-email-card.tsx` uses controlled `useState` rather than `react-hook-form` + `zod`. |
| 2 | **Auth Redirect & Onboarding** | Hydration-aware route gating across `/`, `(onboarding)`, and `(app)` (`login -> onboarding -> home`) | Milestone 1 (Phase 02) | `TESTED` | Implemented in `src/app/page.tsx`, `src/app/(onboarding)/layout.tsx`, and `src/app/(app)/layout.tsx` with `useAuthStore.persist?.hasHydrated()` fallback. |
| 3 | **Workspace Onboarding** | 4-step wizard (Create Workspace, Invite Members, Create First Space, Setup Summary) | Milestone 1 (Phase 03) | `TESTED` | Implemented in `src/features/auth/components/onboarding-wizard.tsx` + `/onboarding`, wired to `useWorkspaceStore` & `completeOnboarding()`. |
| 4 | **App Shell & Navigation** | Collapsible Sidebar, Space/Folder/List tree, Mobile Sheet, Workspace Switcher, Top Header, Breadcrumbs, Theme Toggle, Profile + Dev Role Switcher | Milestone 1 (Phase 04) | `TESTED` | Implemented across `src/components/layout/`, `src/components/common/`, `src/features/navigation/`, and `src/config/navigation.ts`. |
| 5 | **Home** | Personalized Home: greeting/date, Today/Overdue/Upcoming interactive task tabs, Favorites, Notifications preview, Recent activity, RBAC quick actions | Milestone 1 (Phase 05) | `TESTED` | Implemented in `src/app/(app)/home/page.tsx` wired to `useAuthStore`, `useWorkspaceStore`, and `can()`. |
| 6 | **Workspace Hierarchy** | Full CRUD, archive/restore, & management pages for `Workspace -> Space -> Folder -> List` (including direct Space-level Lists, Public/Private controls, Space members, Custom Statuses & Fields) | Phase 05 | `TESTED` | Implemented in `src/features/spaces/` + `/spaces`, `workspace-service.ts`, `useWorkspaceStore`, and synced `SpaceTree` sidebar (`ADR-009` nav consolidation also completed). |
| 7 | **Task Management** | `TaskDetailDialog` modal (Status, Priority, Title/Description, Estimates, Assignees, Subtasks, Comments, Assignee-only Timer, Delete) + `QuickCreateDialog` | Phase 03–06 | `TESTED` | Implemented in `src/features/tasks/components/task-detail-dialog.tsx`, wired into `/my-tasks` and `/spaces`. |
| 8 | **Task Views** | Shared List View, Kanban Board (`@dnd-kit`), Calendar View (`date-fns` + `@dnd-kit`), and Gantt Timeline View (`SVG` dependency arrows + drag/resize) | Phase 06–07 | `TESTED` | Implemented across `src/features/tasks/` (`TaskViewsWorkspace`, `KanbanBoardView`, `CalendarTaskView`, `TimelineGanttView`), wired into `/spaces` and `/my-tasks`, backed by `PATCH /tasks/reorder` and `task:reordered` Socket.IO sync. See `PHASE_06_MULTI_VIEW_TASK_ENGINES.md`. |
| 9 | **My Tasks** | Personal `Assigned to Me` and `Created by Me` queues with live Socket.IO updates, inline status selector, estimate/logged badges, Task Detail modal, and assignee timer | Phase 04–06 | `TESTED` | Implemented in `src/app/(app)/my-tasks/page.tsx` backed by `fetchAssignedTasks`, `fetchReportedTasks`, and `TaskDetailDialog`. |
| 10 | **Inbox & Direct Chat** | Full `/inbox` page with real-time 1-on-1 workspace member chat (`+` member picker + Socket.IO rooms/typing), Unread/All notifications, and workspace invitations | Phase 05.5 | `TESTED` | Implemented in `src/app/(app)/inbox/page.tsx` + `chat-service.ts` + `SocketSyncProvider`. |
| 11 | **Dashboards & Analytics** | Live KPI cards, Status/Priority/Space breakdowns, 7-day velocity, Team Workload, Recent Activity, and Custom Dashboard/Widget builder | Phase 06 | `TESTED` | Implemented in `src/app/(app)/dashboards/page.tsx` + `dashboard-service.ts` backed by `GET /dashboards/analytics` and dashboard/widget CRUD. |
| 12 | **Team & Member Management** | Full `/people` directory, role assignment UI, team CRUD, pending invite management | Phase 05–06 | `IN_PROGRESS` | `WorkspaceMember`/`Team` types, service methods (`inviteWorkspaceMember`, `updateMemberRole`), and `/people` module shell exist; full management UI not built yet. |
| 13 | **RBAC** | 5-role model (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`), `can()`, `canAny()`, `canAll()`, `usePermission`, `PermissionGuard` | Milestone 1 (Phase 01–04) | `TESTED` | Implemented in `src/features/permissions/` and enforced across navigation, `Home`, `AppShell`, `QuickCreateDialog`, and `DevRoleSwitcherMenu`. |
| 14 | **Docs** | Rich text Wiki/SOP editor (`Tiptap`), nested docs tree, Space/Task linking | Phase 08 | `IN_PROGRESS` | `Document` type + mock data + `/docs` module shell exist; `Tiptap` editor & CRUD not built yet. |
| 15 | **Goals** | OKR & Key Result progress tracking linked to Lists/Tasks | Phase 09 | `IN_PROGRESS` | `Goal` type + mock data + `/goals` module shell exist; full Goals CRUD UI not built yet. |
| 16 | **Forms** | Form builder + public/internal intake submissions mapped to List tasks | Phase 09 | `IN_PROGRESS` | `Form` type + mock data + `/forms` module shell exist; Form builder & submission runner not built yet. |
| 17 | **Whiteboards** | Collaborative spatial canvas | Phase 10 | `IN_PROGRESS` | `/whiteboards` module shell route exists; canvas editor not started. |
| 18 | **Time Tracking & Team Workload** | Assignee-only live Play/Pause task timers, manual time logs, billable flags, timesheets, and Team Workload capacity breakdown (`time:view_all`) | Phase 05.5–08 | `TESTED` | Implemented in `src/app/(app)/time-tracking/page.tsx`, `time-tracking-service.ts`, and `useWorkspaceStore`. |
| 19 | **Global Search & Quick Create** | `Ctrl+K` / `Cmd+K` Command Palette searching tasks/spaces/folders/lists/docs/members + Quick Create modal | Milestone 1 (Phase 04) | `TESTED` | Implemented in `src/components/layout/global-search-dialog.tsx` and `src/components/layout/quick-create-dialog.tsx` (`task`, `space`, `folder`, `list` tabs wired to `useWorkspaceStore`). |
| 20 | **Settings** | Workspace general settings, Custom Statuses, Custom Fields, Profile & Appearance | Phase 05–10 | `IN_PROGRESS` | `ThemeProvider`/`ThemeToggle` implemented and `/settings` module shell exists; workspace/status/field configuration forms not built yet. |
