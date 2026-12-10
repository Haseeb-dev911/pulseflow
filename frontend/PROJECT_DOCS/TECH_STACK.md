# Tech Stack — PulseFlow (`pulseflow-web`)

All versions below are verified against `e:\Arzen\Clickup\pulseflow-web\package.json`, `components.json`, and resolved `node_modules` packages from Milestone 1 initialization.

---

## 1. Technologies & Packages Inventory

| Technology | Version | Purpose | Where Used | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Next.js** | `16.5.1` | Full-stack React App Router framework, Turbopack, SSR/CSR routing | `next.config.ts`, `src/app/` | `INSTALLED` |
| **React & React DOM** | `19.3.1` | Component rendering, hooks (`useSyncExternalStore`, `useCallback`) | `src/` | `INSTALLED` |
| **TypeScript** | `5.9.3` | Static type safety (`strict: true`, `@/*` path alias) | `tsconfig.json`, `src/**/*.ts(x)` | `INSTALLED` |
| **Tailwind CSS** | `4.3.3` | Utility-first styling, `@theme inline` CSS variables (`oklch`) | `src/app/globals.css`, all UI components | `INSTALLED` |
| **@tailwindcss/turbopack** | `4.3.3` | Turbopack CSS loader for Tailwind v4 | `next.config.ts` | `INSTALLED` |
| **tw-animate-css** | `1.4.0` | CSS keyframe & transition utilities for Radix/shadcn overlays | `src/app/globals.css` | `INSTALLED` |
| **shadcn/ui** | `4.24.1` | Accessible component templates (`radix-nova` style) | `components.json`, `src/components/ui/` | `INSTALLED` |
| **radix-ui** | `1.8.4` | Unstyled accessible primitives (Dialog, Dropdown, Tabs, Tooltip, Sheet, Select) | `src/components/ui/` | `INSTALLED` |
| **lucide-react** | `1.89.0` | Consistent vector icon set configured for shadcn/ui | `components.json`, UI & navigation icons | `INSTALLED` |
| **Zustand** | `5.1.0` | Lightweight client state management for auth & workspace stores | `src/features/*/store/` | `INSTALLED` |
| **React Hook Form** | `7.93.0` | Performant uncontrolled/controlled form state management | Auth, onboarding, task & settings forms | `INSTALLED` |
| **Zod** | `4.6.7` | Schema validation & TypeScript type inference | Form schemas & service payload validation | `INSTALLED` |
| **@hookform/resolvers** | `7.0.13` | Bridges Zod schemas with React Hook Form validation | Auth & modal forms | `INSTALLED` |
| **Sonner** | `2.0.8` | Toast notification system (`Toaster` in `AppProviders`) | `src/components/providers/app-providers.tsx`, `src/components/ui/sonner.tsx` | `INSTALLED` |
| **clsx** | `2.1.1` | Conditional className joining | Class composition | `INSTALLED` |
| **tailwind-merge** | `3.7.3` | Tailwind class conflict resolution | UI variant merging | `INSTALLED` |
| **cn** | `0.5.2` | Re-exported `cn` helper used across UI primitives | `src/lib/utils.ts` | `INSTALLED` |
| **class-variance-authority** | `0.7.1` | Type-safe component variant definitions (e.g., `Button`, `Badge`) | `src/components/ui/` | `INSTALLED` |
| **ESLint** | `10.16.0` | Code quality & Next.js rule enforcement | `eslint.config.mjs` | `INSTALLED` |
| **eslint-config-next** | `16.5.1` | `core-web-vitals` + `typescript` ESLint presets | `eslint.config.mjs` | `INSTALLED` |
| **Recharts** | `—` | Responsive SVG charts (KPI trends, status donuts, burnup/velocity) | Dashboards & Analytics (Phase 7) | `PLANNED` |
| **dnd-kit** | `—` | Accessible drag-and-drop (`@dnd-kit/core`, `@dnd-kit/sortable`) | Kanban Board & List reordering (Phase 7+) | `PLANNED` |
| **date-fns** | `—` | Date math, formatting, relative timestamps, sprint ranges | Calendar, Timeline, Due Dates, Time Tracking | `PLANNED` |
| **Tiptap** | `—` | Extensible ProseMirror-based rich text / block editor | Docs (Wiki) & rich task descriptions (Phase 8+) | `PLANNED` |
| **Node.js / Express + MongoDB** | `—` | REST API, JWT auth, RBAC middleware, Mongoose ODM | Phase 11 Full-Stack Backend | `PLANNED` |

---

## 2. Typography & Design Tokens

Configured in `src/app/layout.tsx` via `next/font/google` and mapped in `src/app/globals.css`:

- **Body Sans:** `Inter` (`--font-inter` -> `--font-sans`)
- **Heading Sans:** `Plus_Jakarta_Sans` (`--font-plus-jakarta` -> `--font-heading`)
- **Monospace:** `JetBrains_Mono` (`--font-jetbrains-mono` -> `--font-mono`)

---

## 3. Installed Agent Skills

Recorded in `e:\Arzen\Clickup\skills-lock.json` and stored under `e:\Arzen\Clickup\.agents\skills\`:

| Skill | Path | Source | Purpose & Key Guidelines |
| :--- | :--- | :--- | :--- |
| **`frontend-design`** | `e:\Arzen\Clickup\.agents\skills\frontend-design\SKILL.md` | Local (`anthropics-skills`) | Enforces intentional studio-grade visual identity, deliberate typography (`<80ch` measure, avoid all-caps labels or single-word headline accents), cohesive 4–6 hex palette, restrained action-confirming motion, zero AI-cliché SaaS card grids, and active-voice sentence-case UX copy. |
| **`vercel-react-best-practices`** | `e:\Arzen\Clickup\.agents\skills\vercel-react-best-practices\SKILL.md` | GitHub (`vercel-labs/agent-skills`) | Next.js & React performance optimization rules covering async waterfall elimination, bundle size reduction, server/client boundary hygiene, and re-render minimization. |
