# AI Context — PulseFlow Backend

High-density engineering onboarding reference for AI coding agents and engineers working in `backend/`.

---

## 1. System Snapshot

- **Service:** `pulseflow-backend` (Node.js + TypeScript + Express 5 + Mongoose 9 + MongoDB)
- **Architecture:** Modular Monolith under `backend/src/`
- **Module System:** Native ESM (`"type": "module"`, TypeScript `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `strict: true`). Local relative imports in TS **must** end with `.js` (e.g., `import { env } from "./config/env.js";`).
- **API Base Path:** `/api/v1` (plus root `GET /` and `GET /health`, and `GET /api/v1/health`)
- **Frontend Partner:** Next.js 16 App Router (`frontend/`, default `http://localhost:3000`) communicating via `credentials: "include"` cookies and `X-CSRF-Token` header.

---

## 2. Directory Layout

```text
backend/
├── .env.example                 # Safe placeholder template (never commit .env)
├── eslint.config.mjs            # ESLint 10 + typescript-eslint rules for src, tests, scripts
├── package.json                 # Scripts: dev, build, start, typecheck, lint, test, test:coverage, seed
├── tsconfig.json                # Strict TS config (ES2023, NodeNext, noEmit: true)
├── tsconfig.build.json          # Production emit -> dist/ (includes src/**/*.ts only)
├── vitest.config.ts             # Vitest node environment, forks pool, setupFiles: ["./tests/setup.ts"]
├── scripts/
│   └── seed.ts                  # Idempotent demo seed script (slug: "pulseflow-demo")
├── src/
│   ├── app.ts                   # createApp(): middleware stack, /, /health, /api/v1, error handlers
│   ├── server.ts                # Bootstrap: DB connect, cache init, HTTP listen, graceful shutdown
│   ├── config/
│   │   ├── env.ts               # Zod-validated environment config & duration parser
│   │   ├── db.ts                # Mongoose connection (maxPoolSize: 20, strictQuery: true)
│   │   ├── cookies.ts           # pf_access_token, pf_refresh_token, pf_csrf_token builders
│   │   └── cors.ts              # Strict origin allowlist from CLIENT_URL & ALLOWED_ORIGINS
│   ├── infrastructure/
│   │   ├── cache/               # ICacheProvider (RedisCacheProvider + MemoryCacheProvider)
│   │   ├── email/               # Nodemailer (SMTP or Gmail fallback) + test outbox + 3 HTML templates
│   │   ├── logging/             # Pino + pino-http with strict secret redaction
│   │   └── storage/             # IStorageProvider (LocalDiskStorageProvider + CloudinaryStorageProvider)
│   ├── middleware/
│   │   ├── request-id.ts        # Validates/generates X-Request-Id
│   │   ├── sanitize.ts          # In-place NoSQLi ($-keys), prototype-pollution, & null-byte stripping
│   │   ├── rate-limit.ts        # Global, auth, invite, password-reset, and upload limiters
│   │   ├── csrf.ts              # Double-submit pf_csrf_token cookie vs X-CSRF-Token header
│   │   ├── authenticate.ts      # JWT cookie verification (+ Bearer in test env) & requireVerifiedEmail
│   │   ├── workspace-context.ts # Validates :workspaceId, loads Workspace & ACTIVE WorkspaceMembership
│   │   ├── authorize.ts         # requirePermission, requireAnyPermission, requireWorkspaceOwner
│   │   ├── validate.ts          # Zod validation storing parsed data on req.validated*
│   │   ├── upload.ts            # Multer memoryStorage + MIME/extension allowlist + magic-byte check
│   │   └── error-handler.ts     # notFoundHandler + global errorHandler
│   ├── shared/
│   │   ├── constants/rbac.ts    # 5 roles, 37 permissions (exact 1:1 mirror of frontend)
│   │   ├── context/tenant-resolver.ts # Port decoupling middleware from M2 repositories
│   │   ├── errors/app-error.ts  # AppError class + ErrorCode enum
│   │   ├── types/               # api-response.ts, common.ts, express.d.ts
│   │   └── utils/               # crypto, pagination, response, serializer, slug, transaction
│   └── modules/                 # 23 domain modules + modules/index.ts bootstrap & v1 router
└── tests/
    ├── setup.ts                 # MongoMemoryReplSet lifecycle + index creation + DB cleanup
    ├── helpers/                 # TestAgent (cookie jar + CSRF) & factories
    ├── unit/                    # Pure unit tests (rbac, cycle-detection, duration, crypto, cache)
    ├── integration/             # Supertest integration suites per domain
    ├── security/                # IDOR, NoSQLi, RBAC escalation, cross-tenant, token reuse, upload/ACL
    └── e2e/                     # 3 full multi-step user/workspace/invitation E2E scenarios
```

---

## 3. Request Layering & Conventions

Every feature module under `src/modules/<domain>/` follows a strict unidirectional layering:

```text
Routes (*.routes.ts)
  -> Middleware (authenticate, workspaceContext, requirePermission, validate, upload)
  -> Controller (*.controller.ts)     # Extracts req.validated*, calls service, formats ApiSuccessResponse
  -> Service (*.service.ts)           # Business rules, cross-tenant checks, private-space ACL, transactions, cache invalidation, activity/notifications
  -> Repository (*.repository.ts)     # Encapsulated Mongoose queries scoped by workspaceId
  -> Model (*.model.ts)               # Mongoose Schema + Indexes + DTO serializer (to*Dto)
  -> MongoDB
```

### Standard Response Envelopes (`shared/utils/response.ts`)
- **Success (`200`/`201`):** `{ success: true, message: string, data: T, meta?: PaginationMeta }`
- **Error (`4xx`/`5xx`):** `{ success: false, message: string, code: ErrorCode, errors?: Array<{ field?: string, message: string }> }`

---

## 4. Express 5 Critical Gotchas (`express@^5.2.1`)

1. **`req.query` is getter-only in Express 5:**
   - Assigning `req.query = ...` throws a runtime `TypeError`.
   - `sanitize.ts` recursively mutates `req.body`, `req.query`, and `req.params` **in-place** without ever reassigning `req.query`.
   - `validate.ts` stores Zod-parsed outputs on `req.validatedBody`, `req.validatedQuery`, and `req.validatedParams`. Controllers **must** read inputs via `getValidatedBody<T>(req)`, `getValidatedQuery<T>(req)`, and `getValidatedParams<T>(req)`—never raw `req.body` or `req.query`.
2. **Router param inheritance:**
   - All workspace-scoped child routers use `Router({ mergeParams: true })` so `:workspaceId` (and `:spaceId` / `:taskId`) from `modules/index.ts` are present on `req.params`.

---

## 5. Multi-Tenancy & Authorization Invariants

1. **Workspace-Only Role Resolution:** `User` has **no** stored authorization `role` (`toUserDto` returns `role: "MEMBER"` only as a display fallback). Effective authorization always comes from `WorkspaceMembership` (`{ workspaceId, userId, inviteStatus: "ACTIVE" }`) attached to `req.membership` by `workspaceContext`.
2. **Cross-Tenant Reference Validation:** Before storing or updating any reference (`spaceId`, `folderId`, `listId`, `statusId`, `assigneeIds`, `dependsOnTaskId`, `teamId`, `leadId`, `memberIds`, `targetListId`, `linkedTaskIds`, `mentions`), services verify the target exists and belongs to the same `workspaceId` (and matching parent space/folder). Violations throw `400` with `ErrorCode.CROSS_TENANT_REFERENCE`.
3. **Private Space ACL:** When `Space.isPrivate === true`, access is granted only if the caller holds `workspace:manage` (`OWNER`/`ADMIN`) OR `space.memberIds` contains `req.user.id`. Enforced across `Space`, `Folder`, `List`, `Task`, `Subtask`, `Comment`, `Attachment`, `Document`, `Goal`, `Form`, `Dashboard` widgets, `TimeEntry` start/manual, `Search`, and `GET /snapshot`.
4. **Zero Unbounded Arrays:** `Subtask`, `TaskDependency`, `Comment`, `Attachment`, `TimeEntry`, `ActivityLog`, `Notification`, and `FormSubmission` are standalone collections. Embedded arrays (`Dashboard.widgets`, `Goal.keyResults`, `Form.fields`, `Task.customFieldValues`, `Task.tags`, `Task.assigneeIds`, `Space.memberIds`, `Team.memberIds`) have explicit schema length caps.
5. **Immutable Audit Trail:** `ActivityLog` blocks `update*`/`delete*` via Mongoose pre-hooks and exposes only `GET /activity-logs`.
6. **Module Decoupling Ports:** Middleware uses `shared/context/tenant-resolver.ts`; `workspaces`/`memberships`/`invitations` use `modules/workspaces/workspace-hooks.port.ts`. Both are wired once in `modules/index.ts` (`ensureModulesInitialized()`).
7. **DTO Serialization:** `serializeDocument()` maps `_id` to `id`, formats Dates to ISO-8601 strings, converts nested ObjectIds to strings, and strips `_id`, `__v`, `passwordHash`, `tokenHash`, `otpHash`, and `storageKey`.

---

## 6. Verification Commands

Run from `backend/`:
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — `eslint --no-error-on-unmatched-pattern src tests scripts`
- `npm test` — `vitest run` (uses `MongoMemoryReplSet`, requires no external DB)
- `npm run build` — `tsc -p tsconfig.build.json` (emits `dist/`)
