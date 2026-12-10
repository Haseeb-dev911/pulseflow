<<<<<<< HEAD
# PulseFlow (`pulseflow-web`)

PulseFlow is a hierarchical project, sprint, task, and time-management SaaS workspace inspired by ClickUp, built with Next.js App Router, TypeScript, Tailwind CSS v4, and Role-Based Access Control (RBAC).

> **Workspace Note:** This Next.js application lives in `pulseflow-web/`. Legacy Phase 1 static HTML prototype files (`index.html`, `app.html`, `login.html`, etc.) and `PROJECT_PROPOSAL.md` remain untouched in the parent repository root.

---

## Current Project Status

**Milestone 1 (Foundation, Core Data, Auth/Onboarding & App Shell) — Completed & Verified**

- **Completed (`npm run typecheck`, `npm run lint`, and `npm run build` all pass with exit code `0`):**
  - Next.js `16.5.1` App Router scaffold, strict TypeScript (`strict: true`), Tailwind CSS `4.3.3` (`oklch` light/dark tokens), zero-flash `ThemeProvider`, `AppProviders`, and 16 `shadcn/ui` primitives.
  - All 20 typed domain entities (`src/types/`), centralized 5-role RBAC permission system (`src/features/permissions/`), connected mock dataset (`src/mock-data/`), and Zustand stores + service abstractions (`src/features/auth/`, `src/features/workspace/`).
  - Full Authentication & Onboarding flows (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/accept-invitation`, `/onboarding` 4-step wizard, root `/` hydration-aware redirect, and Dev User Switcher).
  - Persistent `AppShell` (collapsible sidebar with Space/Folder/List tree, Workspace Switcher, Top Header with Breadcrumbs, `Ctrl+K` Global Search, `+` Quick Create, Notifications popover, Theme Toggle, User Profile Menu) and personalized `/home` + 11 module shell routes.
- **Next Up (Phase 05+):** Full Workspace Hierarchy CRUD (Spaces, Folders, Lists management), multi-view Task engines (List, Kanban Board, Calendar, Timeline), Task Detail Drawer, and full module feature views.

See [PROJECT_DOCS/PROGRESS.md](PROJECT_DOCS/PROGRESS.md) and [PROJECT_DOCS/FEATURES.md](PROJECT_DOCS/FEATURES.md) for verified module statuses.

---

## Tech Stack Summary

- **Framework:** Next.js `16.5.1` (App Router, Turbopack, `cacheComponents`, `partialPrefetching`)
- **UI & Styling:** React `19.3.1`, Tailwind CSS `4.3.3`, `shadcn/ui` (`4.24.1`, `radix-nova`), `radix-ui` (`1.8.4`), `lucide-react` (`1.89.0`), `tw-animate-css` (`1.4.0`)
- **State & Forms:** Zustand `5.1.0`, React Hook Form `7.93.0`, Zod `4.6.7`, `@hookform/resolvers` `7.0.13`, Sonner `2.0.8`
- **Tooling:** TypeScript `5.9.3` (`strict: true`), ESLint `10.16.0` (`eslint-config-next` `16.5.1`)

Full package inventory and planned Phase 7–11 dependencies are documented in [PROJECT_DOCS/TECH_STACK.md](PROJECT_DOCS/TECH_STACK.md).

---

## Local Development

Run all commands from inside `pulseflow-web/`:

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Type-check with TypeScript
npm run typecheck

# Run ESLint
npm run lint

# Create production build
npm run build
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Directory Structure

```text
pulseflow-web/
├── PROJECT_DOCS/                # Architecture, models, roadmap, and AI handoff docs
├── public/                      # Static assets
├── src/
│   ├── app/
│   │   ├── (auth)/              # Login, signup, password reset, verify email, accept-invitation
│   │   ├── (onboarding)/        # 4-step workspace onboarding wizard
│   │   ├── (app)/               # Guarded AppShell + /home & 11 workspace module routes
│   │   ├── globals.css          # Tailwind v4 tokens, light/dark oklch variables, brand styles
│   │   ├── layout.tsx           # Root font & provider shell
│   │   └── page.tsx             # Root '/' hydration-aware redirect router
│   ├── components/
│   │   ├── common/              # BrandLogo, EmptyState, ErrorState, Skeletons, PageHeader, ThemeToggle
│   │   ├── layout/              # AppShell, AppSidebar, TopHeader, Search/QuickCreate/Profile/Notifications
│   │   ├── providers/           # ThemeProvider (zero-flash) & AppProviders
│   │   └── ui/                  # 16 shadcn/ui + Radix primitives
│   ├── config/                  # navigation.ts (PRIMARY_NAV_ITEMS, AUTH_ROUTES, ROUTE_META)
│   ├── features/
│   │   ├── auth/                # Auth forms, onboarding wizard, mock dev-session store & service
│   │   ├── navigation/          # SpaceTree, DevRoleSwitcherMenu, useNavigationState
│   │   ├── permissions/         # Centralized RBAC map, can(), usePermission, PermissionGuard
│   │   └── workspace/           # Workspace/hierarchy/task Zustand store & service layer
│   ├── lib/                     # Shared utilities (cn)
│   ├── mock-data/               # Connected seed dataset (users, workspaces, hierarchy, tasks, engagement)
│   └── types/                   # 20 canonical TypeScript domain entities
├── AGENTS.md                    # Next.js 16 agent upgrade & docs notice
├── components.json              # shadcn/ui configuration (radix-nova)
├── next.config.ts               # Next.js configuration (Turbopack workerThreads strategy)
├── package.json                 # Dependencies and scripts
└── tsconfig.json                # Strict TypeScript configuration (@/* -> ./src/*)
```

---

## Project Documentation

| Document | Purpose |
| :--- | :--- |
| [PROJECT_OVERVIEW.md](PROJECT_DOCS/PROJECT_OVERVIEW.md) | Product vision, 6-level hierarchy, roles, and roadmap |
| [ARCHITECTURE.md](PROJECT_DOCS/ARCHITECTURE.md) | App Router architecture, state, RBAC, and service layers |
| [TECH_STACK.md](PROJECT_DOCS/TECH_STACK.md) | Installed packages, planned libraries, and installed skills |
| [ROUTES.md](PROJECT_DOCS/ROUTES.md) | Verified route map across auth, onboarding, and workspace views |
| [FEATURES.md](PROJECT_DOCS/FEATURES.md) | 20-module feature matrix with strict implementation status |
| [PROGRESS.md](PROJECT_DOCS/PROGRESS.md) | Milestone tracking and verification history |
| [DECISIONS.md](PROJECT_DOCS/DECISIONS.md) | Architecture Decision Records (ADRs) |
| [DATA_MODELS.md](PROJECT_DOCS/DATA_MODELS.md) | All 20 core TypeScript entities, relations, and MongoDB notes |
| [COMPONENTS.md](PROJECT_DOCS/COMPONENTS.md) | UI primitives, providers, and feature component inventory |
| [AI_CONTEXT.md](PROJECT_DOCS/AI_CONTEXT.md) | 14-section rapid context guide for future AI sessions |
| [CHANGELOG.md](PROJECT_DOCS/CHANGELOG.md) | Chronological log of verified changes |
=======
# pulseflow
A tool to manage your work.
>>>>>>> 7f5f6a6dc350bcb92b836373bd7832b78d481696
