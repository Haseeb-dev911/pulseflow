# Project Overview — PulseFlow Backend

## 1. Vision & Purpose

**PulseFlow** is a multi-tenant project execution, team collaboration, and operational intelligence platform (inspired by ClickUp). The `backend/` service (`pulseflow-backend`) provides the authoritative REST API, MongoDB persistence layer, cryptographic authentication, fine-grained RBAC enforcement, transactional integrity, file attachment storage, and transactional email delivery powering the Next.js 16 PulseFlow frontend.

---

## 2. Core Capabilities

1. **Identity, Session & Account Security**
   - Email/password signup with dual-mode email verification (6-digit OTP + single-use verification link).
   - Short-lived JWT access cookie (`pf_access_token`) + rotating opaque SHA-256 refresh token cookie (`pf_refresh_token`) with token-family reuse detection.
   - Double-submit cookie CSRF protection (`pf_csrf_token` + `X-CSRF-Token`) compatible with cross-origin `localhost:3000 <-> localhost:5000` cookie credentials.
   - Password reset (non-enumerating, 30-minute single-use token) and authenticated password change (revokes other sessions).

2. **Multi-Tenant Workspaces, Memberships, Teams & Invitations**
   - Atomic onboarding workspace creation (workspace + `OWNER` membership + 4 default custom statuses + initial Space & List).
   - Workspace-scoped RBAC with 5 roles (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) and 37 permissions.
   - Secure single-use workspace invitations with 7-day expiry, Nodemailer HTML emails, public metadata preview, email-conflict protection on accept, and automatic `WORKSPACE_INVITE` notifications.
   - Team management with active-member validation and `MANAGER` team-scoped time tracking visibility.
   - Protected `OWNER` invariants and transactional ownership transfer.

3. **ClickUp-Style Work Hierarchy & Task Execution**
   - Spaces (including `isPrivate` ACL spaces and member management), Folders (with optional list-cascade or re-parenting delete), and Lists (folder-nested or space-root).
   - Custom Statuses (workspace-wide or space-scoped, with safe deletion that reassigns tasks) and Custom Fields (`TEXT`, `NUMBER`, `DROPDOWN`, `DATE`, `CHECKBOX`, `URL`, `CURRENCY`).
   - Tasks with atomic sequential workspace keys (e.g., `PF-101`), batch-hydrated Subtasks and `BLOCKS` Task Dependencies (with BFS cycle detection), Comments with `@mentions` and `MENTION`/`TASK_COMMENT` notifications, and secure File Attachments.

4. **Time Tracking, Analytics & Collaboration Modules**
   - Live timer (`start` / `stop` with database-enforced max 1 active timer per user per workspace) and manual time entries, automatically recomputing `Task.loggedMinutes`.
   - Role- and team-scoped time entry queries (`OWNER`/`ADMIN` all, `MANAGER` self + led teams, `MEMBER` self).
   - Dashboards with 7 configurable widget types (`KPI_SUMMARY`, `TASK_STATUS_BREAKDOWN`, `PRIORITY_DISTRIBUTION`, `WORKLOAD_BY_ASSIGNEE`, `SPRINT_BURNDOWN`, `TIME_TRACKED`, `RECENT_ACTIVITY`).
   - Collaborative Documents (hierarchical `parentDocId`, space-scoped or workspace-wide, full-text indexed), OKR-style Goals with Key Results & linked tasks, Intake Forms that validate answers and atomically create mapped Tasks, Notifications, Immutable Activity Logs, and Cross-Module Tenant-Scoped Search.

---

## 3. Technology Stack

| Layer | Technology | Version (from `package.json`) | Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime** | Node.js (ESM) | `>= 22` / `v24.15.0` | Server runtime (`"type": "module"`) |
| **Language** | TypeScript | `^6.0.3` | Strict static typing (`strict: true`, `NodeNext`) |
| **Web Framework** | Express | `^5.2.1` | HTTP routing, async error handling, middleware |
| **ODM / Database** | Mongoose / MongoDB | `^9.0.0` (Atlas / ReplSet) | Schema modeling, indexes, ACID transactions |
| **Validation** | Zod | `^4.6.7` | Environment & strict `.strict()` request schemas |
| **Authentication** | `jsonwebtoken` + `bcryptjs` | `^9.0.3` / `^3.0.3` | Signed access JWTs & bcrypt password hashing |
| **Security** | `helmet`, `cors`, `cookie-parser`, `express-rate-limit` | `^9.0.0`, `^2.8.6`, `^1.4.7`, `^8.7.6` | Headers, CORS allowlist, cookies, rate limiting |
| **File Uploads** | `multer` + `cloudinary` | `^2.5.0` / `^2.11.0` | In-memory upload parsing + local/Cloudinary adapters |
| **Email** | `nodemailer` | `^10.6.6` | SMTP / Gmail transactional HTML emails |
| **Caching** | `ioredis` (+ In-Memory) | `^6.1.1` | Tenant-prefixed cache with automatic fallback |
| **Logging** | `pino` + `pino-http` | `^10.4.0` / `^11.0.0` | Structured JSON logs with secret redaction |
| **Testing** | Vitest + Supertest + `mongodb-memory-server` | `^5.1.2`, `^7.3.2`, `^12.0.0` | Deterministic unit, integration, security & E2E tests |
| **Linting / Dev** | ESLint + `tsx` | `^10.16.0` / `^4.23.15` | TypeScript linting and fast watch/CLI execution |

---

## 4. Integration with the Next.js Frontend

- **API Origin & Cookies:** Frontend runs at `CLIENT_URL` (default `http://localhost:3000`) and sends requests to `NEXT_PUBLIC_API_URL` (default `http://localhost:5000/api/v1`) with `credentials: "include"`.
- **Session Bootstrap & Refresh:** On mount, the frontend calls `GET /api/v1/auth/me` (using `pf_access_token`). On `401`, it performs a single-flight `POST /api/v1/auth/refresh` (with `X-CSRF-Token`) to rotate cookies and retry.
- **Workspace Hydration:** Selecting a workspace triggers `GET /api/v1/workspaces/:workspaceId/snapshot`, returning the workspace, active members (with `UserSummaryDto` and derived `teamIds`), teams, visible spaces, folders, lists, hydrated tasks, custom statuses, custom fields, user notifications, docs, goals, forms, dashboards, and recent comments in one call.
- **1:1 Domain Parity:** All DTOs convert MongoDB `_id` to `id: string`, format Dates as ISO-8601 strings, and match the 20 entity types and 37-permission RBAC matrix defined in `frontend/src/types/` and `frontend/src/features/permissions/permissions.ts`.
