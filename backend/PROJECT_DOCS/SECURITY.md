# Security Architecture & Controls — PulseFlow Backend

PulseFlow implements defense-in-depth across HTTP transport, input parsing, authentication, tenant isolation, file handling, rate limiting, and structured logging.

---

## 1. HTTP Headers & CORS

- **Helmet (`src/app.ts`):** Applies `helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })` for secure headers (`X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, etc.) while allowing cross-origin API/attachment responses to the frontend origin.
- **Strict CORS Allowlist (`src/config/cors.ts`):**
  - Builds allowed origins from `CLIENT_URL` and comma-separated `ALLOWED_ORIGINS`.
  - Rejects disallowed browser `Origin` headers with `403 FORBIDDEN` (`"Origin is not allowed by CORS policy."`).
  - Allows `credentials: true` and exposes `X-Request-Id`.
- **Body Size Caps:** `express.json({ limit: "2mb" })` and `express.urlencoded({ extended: true, limit: "2mb" })` mitigate payload-flooding DoS.

---

## 2. Mass-Assignment, NoSQL Injection & Prototype Pollution Protection

- **Zod `.strict()` Validation (`src/middleware/validate.ts`):**
  - All request body schemas use `.strict()`, rejecting any unexpected keys (e.g., injected `role`, `ownerId`, `workspaceId`, `emailVerified`, `passwordHash`) with `400 VALIDATION_ERROR`.
  - All ObjectId params/query/body fields validate against `^[a-fA-F0-9]{24}$` (`objectIdSchema`), returning `400` rather than leaking Mongoose `CastError` internals.
  - Stores validated data on `req.validatedBody`, `req.validatedQuery`, and `req.validatedParams` without mutating Express 5's getter-only `req.query`.
- **In-Place Request Sanitizer (`src/middleware/sanitize.ts`):**
  - Runs globally before routing on `req.body`, `req.query`, and `req.params` using cycle-safe `WeakSet` traversal.
  - Strips `$`-prefixed keys (blocking MongoDB operators such as `$ne`, `$gt`, `$where`, `$regex`), prototype-pollution keys (`__proto__`, `constructor`, `prototype`), and NUL bytes (`\0`).
  - Mutates nested structures in-place without reassigning `req.query`.
- **Regex Escaping:** Search queries (`SearchService`, `MembershipService`, `TaskRepository`) escape RegExp metacharacters (`/[.*+?^${}()|[\]\\]/g`) before constructing `new RegExp(..., "i")` to prevent ReDoS.

---

## 3. Attachment Upload & Authorized Download Security

### 3.1 Upload Validation (`src/middleware/upload.ts`)
- Uses `multer.memoryStorage()` with `limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1 }` (default `10 MB`; oversizes return `413 PAYLOAD_TOO_LARGE`).
- **Blocked Extensions:** Explicitly rejects `.svg`, `.html`, `.htm`, `.xhtml`, `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx`, `.exe`, `.dll`, `.bat`, `.cmd`, `.com`, `.msi`, `.sh`, `.bash`, `.zsh`, `.ps1`, `.php`, `.py`, `.rb`, `.pl` (`400 UNSUPPORTED_MEDIA_TYPE`) to prevent stored XSS and RCE.
- **MIME + Extension Allowlist:** Permits only matching pairs for `image/png` (`.png`), `image/jpeg` (`.jpg`, `.jpeg`), `image/webp` (`.webp`), `application/pdf` (`.pdf`), `text/plain` (`.txt`), `text/csv` (`.csv`), `application/json` (`.json`), `.docx`, `.xlsx`, `.pptx`, and `.zip`.
- **Magic-Byte Verification (`verifyFileMagicBytes`):** Inspects raw buffer headers for PNG (`89 50 4E 47 0D 0A 1A 0A`), JPEG (`FF D8 FF`), WebP (`RIFF...WEBP`), PDF (`%PDF-`), ZIP/OOXML (`PK\x03\x04` etc.), and rejects NUL bytes in text/CSV/JSON uploads.

### 3.2 Storage Isolation & Authorized Downloads (`src/infrastructure/storage/`, `attachment.controller.ts`)
- **Outside App Root:** `LocalDiskStorageProvider` writes files to `path.resolve(process.cwd(), env.STORAGE_LOCAL_DIR)` (default `.pulseflow-uploads`), **never** mounted via `express.static`.
- **UUID Keys & Path Traversal Guard:** Files are stored under `<sanitizedWorkspaceId>/<uuid><safeExt>` and verified via `resolved.startsWith(basePrefix)` before disk I/O. Original filenames are stored only in MongoDB (`name`) and sanitized for `Content-Disposition`.
- **Cloudinary Authenticated Mode:** `CloudinaryStorageProvider` uploads with `type: "authenticated"` and streams via short-lived signed HTTPS URLs (`sign_url: true`, `secure: true`).
- **Authorized Streaming Endpoint:** `GET /api/v1/workspaces/:workspaceId/attachments/:attachmentId/download` requires `authenticate`, `workspaceContext`, `requirePermission("task:view")`, and `assertSpaceAccess(...)` (private space ACL), and responds with:
  - `Content-Disposition: attachment; filename="..."; filename*=UTF-8''...`
  - `X-Content-Type-Options: nosniff`
  - `Cache-Control: private, no-store`

---

## 4. Rate Limiting (`src/middleware/rate-limit.ts`)

| Limiter | Window | Default Max | Applied Routes |
| :--- | :--- | :--- | :--- |
| `globalRateLimiter` | 15 min | `RATE_LIMIT_GLOBAL_MAX` (`300`) | All HTTP requests |
| `authRateLimiter` | 15 min | `RATE_LIMIT_AUTH_MAX` (`20`) | `/auth/signup`, `/verify-email`, `/resend-verification`, `/login` |
| `passwordResetRateLimiter` | 15 min | `RATE_LIMIT_AUTH_MAX` (`20`) | `/auth/forgot-password`, `/reset-password` |
| `inviteRateLimiter` | 15 min | `RATE_LIMIT_INVITE_MAX` (`30`) | `POST /invitations`, `POST /invitations/:id/resend` |
| `uploadRateLimiter` | 15 min | `RATE_LIMIT_UPLOAD_MAX` (`30`) | `POST /tasks/:taskId/attachments` |

Uses `standardHeaders: "draft-8"` and returns `429 RATE_LIMIT_EXCEEDED`. In non-production environments only (`!isProd`), `x-rate-limit-bypass: 1` allows isolated functional tests to bypass limits while dedicated rate-limit security tests omit the header.

---

## 5. Cryptographic Hygiene & Secret Redaction

- **Password Hashing:** `bcryptjs` (12 rounds in dev/prod, 10 in test).
- **Token Hashing:** Verification tokens, OTPs, password reset tokens, invitation tokens, and refresh tokens are never stored in plaintext; only SHA-256 digests (`sha256()`) are persisted, and comparisons use `crypto.timingSafeEqual` (`timingSafeCompare`).
- **Pino Redaction (`src/infrastructure/logging/logger.ts`):** Redacts `req.headers.authorization`, `req.headers.cookie`, `res.headers['set-cookie']`, `password`, `passwordHash`, `currentPassword`, `newPassword`, `token`, `refreshToken`, `accessToken`, `otp`, `secret` (top-level and `*.field` nested paths) with `"[REDACTED]"`.
- **DTO Stripping:** `serializeDocument` strips `passwordHash`, `tokenHash`, `otpHash`, and `storageKey` globally; `html` emails escape all dynamic values via `escapeHtml()`.
