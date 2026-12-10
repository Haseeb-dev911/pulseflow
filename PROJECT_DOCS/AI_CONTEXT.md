# AI Context — PulseFlow (`pulseflow-web`)

Rapid onboarding brief for AI coding agents resuming work in any future session.

---

## 1. Project Identity & Current State
- **Product:** **PulseFlow** — ClickUp-inspired hierarchical project, task, sprint, time-tracking, and RBAC SaaS workspace.
- **Active App Path:** `e:\Arzen\Clickup\pulseflow-web\`
- **Current Milestone:** **Phase 05 Complete & Verified** (`npm run typecheck`, `npm run lint`, and `npm run build` pass).
- **Completed Scope:** Milestone 1 (Design system, 20 TS entities, RBAC, mock data, Auth + Onboarding, `AppShell`, `/home`, 11 module shells) + **Phase 05 (Workspace Hierarchy CRUD)** across Workspaces, Spaces, Folders, direct/nested Lists, Archive/Restore, Public/Private Space controls, Space members, Custom Statuses & Fields, sidebar `SpaceTree` sync, and ADR-009 navigation consolidation.
- **Exact Next Development Task:** **Phase 06 — Task Management** (Task Detail Drawer, rich descriptions, inline editing, nested subtasks, checklists, comments & activity history, attachments UI, dependencies, linked/related tasks, custom field values, bulk selection & actions, move tasks across Lists/Spaces).

## 2. Repository Layout & Boundary Rules
- **DO NOT touch** the legacy Phase 1 static HTML prototype files in `e:\Arzen\Clickup\` (`index.html`, `app.html`, `login.html`, `about.html`, `contact.html`, `404.html`, `css/`, `js/`, `images/`, `assets/`).
- All Next.js development happens strictly inside `e:\Arzen\Clickup\pulseflow-web\`.

## 3. Design System & Styling Conventions
- Tailwind CSS v4 (`@theme inline`) in `src/app/globals.css` with `oklch` CSS variables for `:root` (light) and `.dark`.
- Brand gradient classes: `.bg-brand-gradient` and `.text-gradient`.
- Typography (`src/app/layout.tsx`): `Inter` (`--font-sans`), `Plus_Jakarta_Sans` (`--font-heading`), `JetBrains_Mono` (`--font-mono`).
- Zero-flash theming via `ThemeScript` + `ThemeProvider` (`useSyncExternalStore`, `localStorage["pulseflow-theme"]`).
- Follow `frontend-design` rules: `<80ch` text measure, active-voice sentence-case copy (`"Save changes"`), avoid all-caps micro-labels, avoid AI-cliché SaaS card grids, and keep motion restrained.

## 4. Tech Stack & Package Rules
- **Installed:** `next@16.5.1`, `react@19.3.1`, `typescript@5.9.3` (`strict: true`), `tailwindcss@4.3.3`, `shadcn@4.24.1` (`radix-nova`), `radix-ui@1.8.4`, `lucide-react@1.89.0`, `zustand@5.1.0`, `react-hook-form@7.93.0`, `zod@4.6.7`, `@hookform/resolvers@7.0.13`, `sonner@2.0.8`, `cn@0.5.2`, `clsx`, `tailwind-merge`, `class-variance-authority`, `tw-animate-css`.
- **Planned (NOT installed yet):** `Recharts`, `dnd-kit`, `date-fns`, `Tiptap`. Do not import them until added in Phases 7–9.
- **Next.js 16 Config Note:** `next.config.ts` sets `cacheComponents: true`, `partialPrefetching: true`, and `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` (required on Windows/Node 24 so Turbopack `npm run build` avoids `EACCES` loopback errors). Consult `node_modules/next/dist/docs/` (`AGENTS.md`) before using legacy Next.js APIs.

## 5. Workspace Hierarchy & Domain Mental Model
Always preserve the 6-level ClickUp hierarchy:
`Workspace -> Space -> Folder (optional: Lists may live directly under Space) -> List -> Task -> Subtask / Checklist`.

## 6. RBAC & Role Matrix
- Five roles: `OWNER`, `ADMIN`, `MANAGER` (Team Lead), `MEMBER` (Developer), `GUEST`.
- Centralized in `src/features/permissions/` (`permissions.ts`, `use-permission.ts`, `permission-guard.tsx`, `index.ts`).
- Never hardcode ad-hoc role checks (`if (user.role === "ADMIN")`) inside components; always use `can()`, `usePermission()`, `usePermissionCheck()`, or `<PermissionGuard>`.

## 7. State Management & Service Abstraction
- Client stores: `useAuthStore` (`src/features/auth/store/auth-store.ts`), `useWorkspaceStore` (`src/features/workspace/store/workspace-store.ts`), and `useNavigationStore` (`src/features/navigation/hooks/use-navigation-state.ts`).
- Data access goes through `src/features/*/services/*` backed by `src/mock-data/` in Milestone 1. Never import `src/mock-data/*` directly inside UI components.

## 8. Authentication & Security Boundaries
- Milestone 1 auth uses a **dev-only `localStorage` mock session** (`pulseflow-dev-auth-session`) + `DevUserSwitcher` / `DevRoleSwitcherMenu`.
- Route gating (`src/app/page.tsx`, `(onboarding)/layout.tsx`, `(app)/layout.tsx`) checks `hasHydrated` with `useAuthStore.persist?.hasHydrated()` fallback and both `!hasCompletedOnboarding || !user.hasCompletedOnboarding`.
- Never claim mock client auth provides real security; JWT + server RBAC belong in Phase 11.

## 9. Routing & Navigation Map
- **20 Verified Routes:** `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/accept-invitation`, `/onboarding`, and 12 `(app)` routes (`/home`, `/inbox`, `/my-tasks`, `/spaces`, `/dashboards`, `/docs`, `/goals`, `/whiteboards`, `/forms`, `/time-tracking`, `/people`, `/settings`).
- Navigation source of truth is `src/config/navigation.ts` (`PRIMARY_NAV_ITEMS`, `AUTH_ROUTES`, `ROUTE_META`).

## 10. Core Data Models Overview
20 strict TypeScript entities in `src/types/` (zero `any` types):
`User`, `Workspace`, `WorkspaceMember`, `Space`, `Folder`, `List`, `Task`, `Subtask`, `Comment`, `Attachment`, `Notification`, `Dashboard`, `DashboardWidget`, `Document`, `Goal`, `Form`, `TimeEntry`, `Team`, `CustomField`, `CustomStatus`.

## 11. UI Component & Form Conventions
- Use `src/components/ui/*` (`radix-nova`), `src/components/common/*`, and `cn()` from `@/lib/utils`.
- Build forms with `react-hook-form` + `zod` + `@hookform/resolvers/zod`, surfacing feedback via `sonner` (`toast`).
- Follow `vercel-react-best-practices`: avoid client waterfalls, keep hydration guards clean, and minimize unnecessary re-renders.

## 12. Verification Commands & Definition of Done
Run inside `e:\Arzen\Clickup\pulseflow-web\`:
```bash
npm run typecheck   # tsc --noEmit (must exit 0)
npm run lint        # eslint (must exit 0)
npm run build       # next build (must pass cleanly)
```
Only mark features `IMPLEMENTED` when real feature code (beyond module shells) lands, and `TESTED` after verification passes.

## 13. Active Skills & Reference Docs
- Design skill: `e:\Arzen\Clickup\.agents\skills\frontend-design\SKILL.md`
- React/Next.js skill: `e:\Arzen\Clickup\.agents\skills\vercel-react-best-practices\SKILL.md`
- Detailed specs: `PROJECT_DOCS/{ARCHITECTURE,DATA_MODELS,FEATURES,ROUTES,DECISIONS,COMPONENTS,PROGRESS}.md` and `../PROJECT_PROPOSAL.md`.

## 14. Immediate Next Steps & Known Observations
1. **Next Task — Phase 06 (Task Management):** Build the complete Task Detail Drawer, inline editing, subtasks/checklists, dependencies, comments & activity history, attachments UI, custom field values, bulk selection/actions, and moving tasks across Lists/Spaces.
2. **Known Observations:**
   - `src/features/auth/components/verify-email-card.tsx` uses controlled `useState` validation rather than `react-hook-form` + `zod` (align if expanding form fields later).
   - Live browser interactive verification of Phase 05 dialogs/tabs is recommended alongside `npm run dev` testing.
3. Update `PROGRESS.md`, `FEATURES.md`, `ROUTES.md`, `COMPONENTS.md`, `AI_CONTEXT.md`, and `CHANGELOG.md` after each phase finishes.
