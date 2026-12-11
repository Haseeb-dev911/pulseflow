# Deployment Guide — PulseFlow Backend

## 1. Prerequisites

1. **Node.js:** `>= 22` (verified on Node `v24.15.0`).
2. **MongoDB Atlas / Replica Set:** **Mandatory** in production. PulseFlow executes multi-document ACID transactions (`withTransaction()`) for workspace creation, invitation acceptance, ownership transfer, task mutations, status deletion, and form submissions. Standalone MongoDB instances without replica-set initialization are not supported in production.
3. **Optional Redis:** Recommended for multi-instance cache coherence (`REDIS_URL`). Without `REDIS_URL`, each process uses `MemoryCacheProvider`.
4. **Storage:**
   - Single-node / persistent volume: `STORAGE_PROVIDER=local` with `STORAGE_LOCAL_DIR` pointing to persistent disk outside the application source directory.
   - Stateless / multi-replica deployments: `STORAGE_PROVIDER=cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.

---

## 2. Production Build & Startup

From `backend/`:

```bash
# 1. Install dependencies cleanly
npm ci

# 2. Verify types & lint
npm run typecheck
npm run lint

# 3. Compile TypeScript (src/ -> dist/) using tsconfig.build.json
npm run build

# 4. Start production server
NODE_ENV=production node dist/server.js
# or: npm start
```

`tsconfig.build.json` compiles `src/**/*.ts` into `dist/` with source maps while excluding `tests/`, `scripts/`, `node_modules/`, and `coverage/`.

---

## 3. Reverse Proxy, Cookies & CORS Checklist

When deploying behind Nginx, Cloudflare, AWS ALB, Render, Fly.io, or Railway:

- **`trust proxy`:** `app.set("trust proxy", 1)` is enabled in `src/app.ts` so `express-rate-limit` and `req.ip` read the client IP from `X-Forwarded-For` behind one reverse proxy hop.
- **HTTPS & Secure Cookies:** When `NODE_ENV=production`, `cookies.ts` sets `secure: true` on `pf_access_token`, `pf_refresh_token`, and `pf_csrf_token`. Terminate TLS at your reverse proxy or load balancer; plain HTTP will drop `secure` cookies in browsers.
- **Cross-Origin Subdomains vs Same-Site:** Cookies use `sameSite: "lax"`. For seamless cookie sharing in production, host frontend and backend under the same registrable site (e.g., `app.example.com` and `api.example.com`, or proxy `/api/v1` through the frontend origin).
- **CORS Allowlist:** Set `CLIENT_URL` to the exact production frontend URL (e.g., `https://app.example.com`) and add any additional allowed origins in `ALLOWED_ORIGINS` (comma-separated). Never use `*` with `credentials: true`.
- **Strong Secrets:** Generate 64+ character random secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.

---

## 4. Health Checks & Graceful Shutdown

- **Health Endpoints:**
  - `GET /health`
  - `GET /api/v1/health`
  - Returns `200` with `{ success: true, data: { service: "pulseflow-backend", environment, uptimeSeconds, database, cache } }`.
  - `database` reports Mongoose readyState (`"connected"`, `"connecting"`, `"disconnecting"`, `"disconnected"`).
  - `cache` reports `"connected"` or `"degraded"`.
- **Graceful Shutdown (`src/server.ts`):**
  - Traps `SIGINT`, `SIGTERM`, `unhandledRejection`, and `uncaughtException`.
  - Closes the HTTP server to stop accepting new connections, disconnects Redis/cache (`disconnectCache()`), and closes Mongoose (`disconnectDatabase()`) cleanly.

---

## 5. Initial Data Seeding (Development / Demo Only)

To populate a sample workspace (`slug: "pulseflow-demo"`) with 5 role users, spaces, folders, lists, tasks, subtasks, comments, time entries, a dashboard, doc, goal, form, and notification:

```bash
npm run seed
```

The seed script (`scripts/seed.ts`) is idempotent (skips if `pulseflow-demo` exists) and is never imported at runtime by `server.ts` or `app.ts`.
