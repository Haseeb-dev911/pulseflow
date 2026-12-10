# Changelog — PulseFlow (`pulseflow-web`)

All notable verified changes to `pulseflow-web` are recorded here.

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
