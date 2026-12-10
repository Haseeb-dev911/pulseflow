# Architecture — PulseFlow (`pulseflow-web`)

## 1. Architectural Pattern

PulseFlow uses a **feature-sliced Next.js App Router architecture** designed to separate routing, reusable UI primitives, domain logic, state management, and data services:

```text
src/
├── app/                     # Next.js App Router routes, layouts, global styles
├── components/
│   ├── providers/           # Root client providers (ThemeProvider, AppProviders)
│   └── ui/                  # Stateless shadcn/ui + Radix primitives
├── config/                  # Typed navigation & route metadata (with RBAC gates)
├── features/                # Domain-sliced modules (auth, workspace, permissions, etc.)
│   └── <feature>/
│       ├── components/      # Feature-specific UI components
│       ├── services/        # Async data-access layer (mock now, REST API later)
│       ├── store/           # Zustand state stores
│       └── types/           # Feature-scoped types & Zod schemas
├── lib/                     # Pure shared helpers (cn, formatting)
├── mock-data/               # Connected seed data for Milestone 1 UI development
└── types/                   # Canonical domain entity interfaces (20 entities)
```

---

## 2. Next.js & Compiler Configuration

Verified configuration in `pulseflow-web/`:

- **Next.js (`next.config.ts`):**
  - `cacheComponents: true`
  - `partialPrefetching: true`
  - `turbopack.rules` configured with `@tailwindcss/turbopack` for `*.css`.
- **TypeScript (`tsconfig.json`):**
  - `strict: true`, `noEmit: true`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`.
  - Path alias `@/*` mapped to `./src/*`.
- **Next.js 16 Notice (`AGENTS.md`):**
  - Next.js 16.5.1 includes API/convention changes compared to older Next.js versions; consult `node_modules/next/dist/docs/` before relying on deprecated Next.js APIs.

---

## 3. Styling, Fonts & Theme Architecture

- **Tailwind CSS v4 (`src/app/globals.css`):**
  - Uses `@import "tailwindcss"`, `@import "tw-animate-css"`, and `@import "shadcn/tailwind.css"`.
  - Defines `@theme inline` tokens mapping semantic variables (`--background`, `--foreground`, `--card`, `--primary`, `--sidebar`, `--chart-1..5`, etc.) using `oklch` color space for both `:root` (light) and `.dark` modes.
  - Brand gradient utilities `.bg-brand-gradient` and `.text-gradient`, plus `@media (prefers-reduced-motion: reduce)` safeguard.
- **Typography (`src/app/layout.tsx`):**
  - `Inter` (`--font-inter`) for body UI.
  - `Plus_Jakarta_Sans` (`--font-plus-jakarta`) for headings (`h1`–`h4`).
  - `JetBrains_Mono` (`--font-jetbrains-mono`) for code/metadata/timers.
- **Zero-Flash Theme Switching (`src/components/providers/theme-provider.tsx`):**
  - `ThemeScript` injects an inline `<script>` in `<head>` before hydration to read `localStorage["pulseflow-theme"]` (or system `prefers-color-scheme`) and set `.light` / `.dark` + `colorScheme` on `<html>`.
  - `ThemeProvider` uses `React.useSyncExternalStore` (avoiding hydration mismatches and unnecessary state effects) and exposes `useTheme()` (`theme`, `resolvedTheme`, `setTheme`, `toggleTheme`).
- **Root Providers (`src/components/providers/app-providers.tsx`):**
  - Wraps application children with `ThemeProvider` -> `TooltipProvider` (`delayDuration={200}`) -> `Toaster` (`sonner`, `position="bottom-right"`, `richColors`, `closeButton`).

---

## 4. State Management & Data Service Boundary

PulseFlow isolates UI components from storage/API mechanics through a three-layer client data pipeline:

1. **Types (`src/types/`):** Strict TypeScript interfaces for all 20 domain entities (no unstructured `any`).
2. **Service Layer (`src/features/*/services/`):** Async functions (e.g., `auth-service.ts`, `workspace-service.ts`) that return typed domain objects. In Milestone 1, these read/mutate in-memory or `localStorage`-backed mock collections; in Phase 11, they will call `/api/*` or the external Node.js REST API.
3. **Zustand Stores (`src/features/*/store/`):** Manage reactive UI state, optimistic updates, active workspace/space selection, and session state.

### Security & Auth Boundary
- **Milestone 1 Dev Session:** Authentication in Milestone 1 is a **mock dev-only session** stored in `localStorage` so developers and reviewers can test login, onboarding, and instant role switching (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`). It does **not** enforce cryptographic security.
- **Target Full-Stack Security (Phase 11):** Real JWT/HTTP-only cookie authentication, server-side RBAC middleware (`requireRole`, `requireSpaceAccess`), and MongoDB persistence.

---

## 5. RBAC Architecture

Centralized permission enforcement prevents scattered role-string checks across components:

- **Permission Map (`src/features/permissions/permissions.ts`):** Maps roles (`OWNER | ADMIN | MANAGER | MEMBER | GUEST`) to granular capabilities (e.g., `workspace:manage`, `member:invite`, `member:manage`, `space:create`, `task:create`, `task:update`, `task:delete`, `dashboard:create`).
- **Helper & Hooks (`can(user, permission)`, `usePermission`):** Used by navigation config, buttons, menus, and route guards.
- **Declarative Guard (`PermissionGuard`):** Conditionally renders or falls back when a user lacks a required permission.

---

## 6. Target Full-Stack Architecture (Phase 11 Reference)

Per [`PROJECT_PROPOSAL.md`](../../PROJECT_PROPOSAL.md):

| Layer | Planned Technology | Responsibilities |
| :--- | :--- | :--- |
| **Frontend** | Next.js App Router + Tailwind + Zustand | Role-aware App Shell, multi-view task engine, optimistic drag-and-drop, live timer state |
| **Backend API** | Node.js / Express REST API (or Next.js API routes) | JWT auth, RBAC middleware, Task/Sprint CRUD, time logs, notifications, immutable activity log |
| **Database** | MongoDB + Mongoose ODM | Multi-tenant scoped collections (`Users`, `Workspaces`, `Spaces`, `Folders`, `Lists`, `Tasks`, `Subtasks`, `TimeEntries`, `Comments`, `Notifications`, etc.) |
