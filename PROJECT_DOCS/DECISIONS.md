# Architecture Decision Records (ADRs) — PulseFlow

---

## ADR-001: Separate `pulseflow-web/` App from Root Static Prototype
- **Status:** Accepted (2026-12-10)
- **Context:** The repository root (`e:\Arzen\Clickup\`) contains Phase 1 static HTML/CSS/JS prototype screens (`index.html`, `app.html`, `login.html`, etc.) and `PROJECT_PROPOSAL.md`.
- **Decision:** Initialize the production Next.js App Router codebase inside `e:\Arzen\Clickup\pulseflow-web\` without modifying or deleting the root static files.
- **Consequences:** Preserves the static prototype as an intact visual/UX baseline while allowing clean Next.js/TypeScript tooling, builds, and dependency management inside `pulseflow-web/`.

---

## ADR-002: Next.js 16 App Router with Strict TypeScript & Cache Components
- **Status:** Accepted (2026-12-10)
- **Context:** The target platform requires nested workspace layouts, fast client navigation, and strict compile-time safety across 20 domain entities.
- **Decision:** Use Next.js `16.5.1` App Router, React `19.3.1`, TypeScript `strict: true`, `@/* -> ./src/*` path aliases, and `cacheComponents: true` / `partialPrefetching: true` in `next.config.ts`.
- **Consequences:** Future pages must follow Next.js 16 conventions (checking `node_modules/next/dist/docs/` as noted in `AGENTS.md`) and avoid unstructured `any` types.

---

## ADR-003: Tailwind CSS v4 `oklch` Tokens + `shadcn/ui` (`radix-nova`) + Zero-Flash ThemeProvider
- **Status:** Accepted (2026-12-10)
- **Context:** PulseFlow needs crisp light/dark/system SaaS theming without hydration mismatch or flash of unstyled/wrong theme on reload.
- **Decision:** Configure Tailwind v4 `@theme inline` tokens in `src/app/globals.css`, install `shadcn/ui` (`radix-nova` style, Lucide icons), and build `ThemeProvider` using `React.useSyncExternalStore` paired with an inline pre-hydration `ThemeScript` in `src/app/layout.tsx`.
- **Consequences:** Theme changes sync across tabs via `storage` events and respect OS `prefers-color-scheme` and `prefers-reduced-motion` without hydration warnings.

---

## ADR-004: Feature-Sliced Architecture & Service Abstraction Layer
- **Status:** Accepted (2026-12-10)
- **Context:** Milestone 1 uses connected mock data, whereas Phase 11 will integrate a Node.js REST API + MongoDB backend.
- **Decision:** Organize domain code under `src/features/<domain>/` (`types`, `services`, `store`, `components`) and require all UI/store data access to pass through async service functions rather than importing mock JSON directly into components.
- **Consequences:** Swapping mock data for live API endpoints later happens inside `src/features/*/services/*` with minimal UI churn.

---

## ADR-005: Zustand + React Hook Form + Zod for Client State & Validation
- **Status:** Accepted (2026-12-10)
- **Context:** Workspace navigation, active timers, auth dev sessions, and complex multi-field forms need predictable, low-boilerplate state and runtime validation.
- **Decision:** Standardize on Zustand `5.1.0` for global client stores and React Hook Form `7.93.0` + Zod `4.6.7` (`@hookform/resolvers`) for form state and validation.
- **Consequences:** Consistent validation error UX and TypeScript inference across auth, onboarding, task, and settings forms.

---

## ADR-006: Dev-Only `localStorage` Mock Session for Milestone 1
- **Status:** Accepted (2026-12-10)
- **Context:** Milestone 1 requires testing login, onboarding redirects, and all RBAC roles before a backend server exists.
- **Decision:** Persist the active mock session in `localStorage` (`pulseflow-dev-auth-session`) inside `auth-store.ts` / `auth-service.ts`, paired with a dev-only role/user switcher, and explicitly document it as non-production mock state.
- **Consequences:** Enables immediate full-flow UI verification while keeping a clear boundary for Phase 11 JWT/HTTP-only cookie replacement.

---

## ADR-007: Unified 5-Role RBAC Model (`OWNER | ADMIN | MANAGER | MEMBER | GUEST`)
- **Status:** Accepted (2026-12-10)
- **Context:** `PROJECT_PROPOSAL.md` defines 4 core operational tiers (`Owner`, `Admin`, `Team Lead`, `Developer`), and external client/stakeholder collaboration requires read-limited access.
- **Decision:** Define `Role = "OWNER" | "ADMIN" | "MANAGER" | "MEMBER" | "GUEST"` (`MANAGER` represents Team Lead; `MEMBER` represents Developer/Employee) and centralize all capability checks in `src/features/permissions/permissions.ts` via `can(subject, permission)`.
- **Consequences:** Navigation items, route guards, and action buttons stay consistent from a single source of truth.

---

## ADR-008: Turbopack `forceWorkerThreads` Strategy for Node.js 24 Build Reliability
- **Status:** Accepted (2026-12-10)
- **Context:** During Milestone 1 build verification on Node.js `24.15.0` (Windows), `npm run build` failed with `connect EACCES 127.0.0.1` when `@tailwindcss/turbopack` spawned child-process plugin workers (and standard `"workerThreads"` fell back to `"childProcesses"`).
- **Decision:** Set `experimental: { turbopackPluginRuntimeStrategy: "forceWorkerThreads" }` in `pulseflow-web/next.config.ts`.
- **Consequences:** Enables `npm run build` (Turbopack) to compile and prerender all 23 static routes reliably on Windows/Node 24 without loopback socket `EACCES` errors.

---

## ADR-009: Navigation Metadata Consolidation Completed in Phase 05
- **Status:** Accepted & Implemented (2026-12-10)
- **Context:** `src/config/navigation.ts` defines `PRIMARY_NAV_ITEMS`, `AUTH_ROUTES`, and `ROUTE_META`, while `src/features/navigation/hooks/use-navigation-state.ts` previously maintained a parallel `APP_NAV_ITEMS` array.
- **Decision:** Consolidated `use-navigation-state.ts` to re-export `PRIMARY_NAV_ITEMS` from `src/config/navigation.ts` as `APP_NAV_ITEMS`, eliminating duplicate nav arrays while keeping existing hook exports intact.
- **Consequences:** Single source of truth for navigation items, icons, descriptions, and RBAC permissions across sidebar, header breadcrumbs, and route metadata.

---

## ADR-010: Safe Folder Deletion & Private Space Visibility Rules
- **Status:** Accepted (2026-12-10)
- **Context:** Deleting a Folder could unintentionally wipe active Lists and Tasks if cascaded unconditionally, and Private Spaces need consistent visibility rules across the sidebar and `/spaces`.
- **Decision:** Default `deleteFolder()` to move child Lists (and their Tasks' `folderId`) to the parent Space root (`folderId: undefined`), while allowing optional `deleteLists: true` via confirmation checkbox. Private Spaces (`isPrivate: true`) remain visible to explicit `space.memberIds` and roles holding `workspace:manage` (`OWNER` / `ADMIN`).
- **Consequences:** Prevents accidental data loss during hierarchy reorganization and enforces private Space boundaries consistently in `SpaceTree` and `HierarchyWorkspace`.
