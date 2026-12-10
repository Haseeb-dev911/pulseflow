# Routes — PulseFlow (`pulseflow-web`)

> **Status Legend:** `IMPLEMENTED` (complete Milestone 1 route & behavior verified in `npm run build`) · `IMPLEMENTED (Module Shell)` (route renders guarded inside `AppShell` with `PageHeader`, mock summary/preview, and clean placeholder awaiting full feature CRUD) · `PLANNED` (future phase route)

All **20 application routes** below were verified and prerendered (`23/23` static pages including `/_not-found`) by `npm run build` (`next build`, Turbopack, exit code `0`).

---

## 1. Root & Onboarding Routes (2 Verified Routes)

| Route | File | Auth / Guard Behavior | Status |
| :--- | :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Hydration-aware router (`useAuthStore`): renders `ShellLoadingSkeleton` while hydrating; redirects `!isAuthenticated` -> `/login`, `!hasCompletedOnboarding || !user.hasCompletedOnboarding` -> `/onboarding`, else -> `/home` | `IMPLEMENTED` |
| `/onboarding` | `src/app/(onboarding)/onboarding/page.tsx` (`src/app/(onboarding)/layout.tsx`) | Requires authenticated session; renders 4-step `OnboardingWizard` (Workspace, Invite Members, First Space, Summary) -> routes to `/home` | `IMPLEMENTED` |

---

## 2. Public / Authentication Routes (6 Verified Routes)

All nested under `src/app/(auth)/layout.tsx`:

| Route | File | Purpose | Status |
| :--- | :--- | :--- | :--- |
| `/login` | `src/app/(auth)/login/page.tsx` | Email/password sign-in (`react-hook-form` + `zod`), mock Google sign-in feedback, and `DevUserSwitcher` (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) | `IMPLEMENTED` |
| `/signup` | `src/app/(auth)/signup/page.tsx` | Account registration (`react-hook-form` + `zod`) routing into email verification / onboarding | `IMPLEMENTED` |
| `/forgot-password` | `src/app/(auth)/forgot-password/page.tsx` | Password reset request flow (mocked + Sonner toast) | `IMPLEMENTED` |
| `/reset-password` | `src/app/(auth)/reset-password/page.tsx` | New password submission (`react-hook-form` + `zod`) | `IMPLEMENTED` |
| `/verify-email` | `src/app/(auth)/verify-email/page.tsx` | Email verification confirmation + resend action (`VerifyEmailCard`) | `IMPLEMENTED` |
| `/accept-invitation` | `src/app/(auth)/accept-invitation/page.tsx` | Workspace invitation preview & accept/join flow (`AcceptInvitationCard`) | `IMPLEMENTED` |

---

## 3. Protected App Shell Routes (12 Verified Routes)

All nested under `src/app/(app)/layout.tsx` (`ProtectedAppLayout`: checks `hasHydrated` with `useAuthStore.persist?.hasHydrated()` fallback, redirects unauthenticated -> `/login`, un-onboarded -> `/onboarding`, and renders `AppShell`):

| Route | File | Required Permission (`src/config/navigation.ts`) | Purpose & Current State | Status |
| :--- | :--- | :--- | :--- | :--- |
| `/home` | `src/app/(app)/home/page.tsx` | `workspace:view` | Personalized Home: greeting + date, Today/Overdue/Upcoming interactive task tabs, RBAC quick actions, notifications/assigned comments preview, Favorites, Workspace pulse, Recent activity | `IMPLEMENTED` |
| `/spaces` | `src/app/(app)/spaces/page.tsx` | `space:view` | Full Phase 05 Workspace Hierarchy workspace: Workspaces, Spaces, Folders, direct/nested Lists CRUD, archive/restore, privacy & members, custom statuses & fields | `IMPLEMENTED` |
| `/my-tasks` | `src/app/(app)/my-tasks/page.tsx` | `task:view` | Personal task queue shell | `IMPLEMENTED (Module Shell)` |
| `/inbox` | `src/app/(app)/inbox/page.tsx` | `workspace:view` | Notifications & mentions inbox shell (top-header `NotificationsPopover` is interactive now) | `IMPLEMENTED (Module Shell)` |
| `/dashboards` | `src/app/(app)/dashboards/page.tsx` | `dashboard:view` | Analytics dashboards shell (`Recharts` widgets planned Phase 7) | `IMPLEMENTED (Module Shell)` |
| `/docs` | `src/app/(app)/docs/page.tsx` | `doc:view` | Workspace wiki/docs shell (`Tiptap` planned Phase 8) | `IMPLEMENTED (Module Shell)` |
| `/goals` | `src/app/(app)/goals/page.tsx` | `goal:view` | OKRs & Key Results shell | `IMPLEMENTED (Module Shell)` |
| `/whiteboards` | `src/app/(app)/whiteboards/page.tsx` | `workspace:view` | Spatial whiteboards shell | `IMPLEMENTED (Module Shell)` |
| `/forms` | `src/app/(app)/forms/page.tsx` | `form:view` | Intake forms shell | `IMPLEMENTED (Module Shell)` |
| `/time-tracking` | `src/app/(app)/time-tracking/page.tsx` | `time:track` | Timesheets & live timer shell | `IMPLEMENTED (Module Shell)` |
| `/people` | `src/app/(app)/people/page.tsx` | `member:view` | Members, roles & teams shell | `IMPLEMENTED (Module Shell)` |
| `/settings` | `src/app/(app)/settings/page.tsx` | `settings:view` | Workspace settings, custom statuses/fields & RBAC matrix shell | `IMPLEMENTED (Module Shell)` |

---

## 4. Planned Deep Links & Future API Routes

- **Deep-link views (Phases 2–7):** `/spaces/[spaceId]`, `/lists/[listId]`, `/tasks/[taskId]` (`PLANNED`) — currently deep links in sidebar `SpaceTree` and `DEFAULT_FAVORITES` use query params on `/spaces?spaceId=...&listId=...`.
- **Backend REST API (Phase 11):** `/api/auth/*`, `/api/workspaces/*`, `/api/spaces/*`, `/api/lists/*`, `/api/tasks/*`, `/api/time-entries/*`, `/api/notifications/*` (`PLANNED`).
