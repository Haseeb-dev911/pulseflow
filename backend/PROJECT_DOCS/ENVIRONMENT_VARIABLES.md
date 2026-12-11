# Environment Variables — PulseFlow Backend

All environment variables are validated at startup by Zod in `src/config/env.ts` (`envSchema`). Calling `loadEnv()` throws immediately with field-level diagnostics if required settings are missing or malformed.

> **Security Note:** Never read, print, or commit `backend/.env`. All examples below come strictly from `backend/.env.example` and `src/config/env.ts`.

---

## 1. Server & Database

| Variable | Type / Validation | Required | Default | Example / Description |
| :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | `"development" \| "test" \| "production"` | No | `"development"` | Runtime environment mode (`isProd`, `isTest`, `isDev`) |
| `PORT` | Integer `1..65535` | No | `5000` | HTTP server port |
| `CLIENT_URL` | Valid URL string | No | `"http://localhost:3000"` | Primary frontend origin for CORS & email links (`verify-email`, `reset-password`, `accept-invitation`) |
| `ALLOWED_ORIGINS` | Comma-separated URLs | No | `""` | Additional CORS origins merged with `CLIENT_URL` |
| `MONGODB_URI` | String | **Yes in `production`** | `""` | MongoDB Atlas / Replica Set URI (`mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/pulseflow?retryWrites=true&w=majority`) |

---

## 2. JWT & Cookie Security

| Variable | Type / Validation | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `JWT_ACCESS_SECRET` | String (`>= 16` chars in non-test) | **Yes (non-test)** | Test default only in `NODE_ENV=test` | HS256 signing secret for `pf_access_token` |
| `JWT_ACCESS_EXPIRES_IN` | Compact duration (`15m`, `1h`, etc.) | No | `"15m"` | Access JWT + cookie `maxAge` |
| `JWT_REFRESH_SECRET` | String (`>= 16` chars in non-test) | **Yes (non-test)** | Test default only in `NODE_ENV=test` | Refresh secret configuration (>= 16 chars in non-test) |
| `JWT_REFRESH_EXPIRES_IN` | Compact duration (`7d`, `30d`, etc.) | No | `"7d"` | Refresh token & CSRF cookie `maxAge` |
| `COOKIE_SECRET` | String | No | Test default only in `NODE_ENV=test` | Reserved secret (`auth/csrf` cookies are unsigned; see `.env.example`) |

*(Supported duration units in `parseDurationToMs()`: `ms`, `s`, `m`, `h`, `d`.)*

---

## 3. Transactional Email (SMTP Primary + Gmail Fallback)

`EmailService` (`src/infrastructure/email/email.service.ts`) resolves transport in the following order:
1. If `NODE_ENV === "test"` -> routes to in-memory `testEmailOutbox` (no network calls).
2. Else if `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are all set -> creates Nodemailer SMTP transport (`secure: SMTP_PORT === 465`).
3. Else if `USEREMAIL` and `EMAILPASSWORD` are set -> creates Nodemailer `service: "gmail"` fallback transport.
4. Else -> logs warning and captures emails in the in-memory outbox without crashing startup.

| Variable | Type / Validation | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SMTP_HOST` | String | Optional | `""` | Primary SMTP host (e.g. `smtp.example.com`) |
| `SMTP_PORT` | Positive integer | No | `587` | SMTP port (`465` enables implicit TLS `secure: true`) |
| `SMTP_USER` | String | Optional | `""` | Primary SMTP username |
| `SMTP_PASS` | String | Optional | `""` | Primary SMTP password |
| `EMAIL_FROM` | String | No | `"PulseFlow <no-reply@pulseflow.app>"` | Sender header (`From`) |
| `USEREMAIL` | String | Optional | `""` | Legacy Gmail fallback email |
| `EMAILPASSWORD` | String | Optional | `""` | Legacy Gmail app password fallback |

---

## 4. Caching & Attachment Storage

| Variable | Type / Validation | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `REDIS_URL` | String | Optional | `""` | Redis connection string; falls back to `MemoryCacheProvider` if blank or unreachable |
| `STORAGE_PROVIDER` | `"local" \| "cloudinary"` | No | `"local"` | Selects `LocalDiskStorageProvider` or `CloudinaryStorageProvider` |
| `STORAGE_LOCAL_DIR` | String | No | `".pulseflow-uploads"` | Directory path (resolved relative to `cwd`) for local attachment binaries |
| `MAX_UPLOAD_BYTES` | Positive integer | No | `10485760` (`10 MB`) | Maximum single-file upload size in bytes |
| `CLOUDINARY_CLOUD_NAME` | String | Optional | `""` | Required when `STORAGE_PROVIDER=cloudinary` |
| `CLOUDINARY_API_KEY` | String | Optional | `""` | Required when `STORAGE_PROVIDER=cloudinary` |
| `CLOUDINARY_API_SECRET` | String | Optional | `""` | Required when `STORAGE_PROVIDER=cloudinary` |

---

## 5. OAuth Placeholders & Rate Limiting

| Variable | Type / Validation | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GOOGLE_CLIENT_ID` | String | Optional | `""` | Reserved OAuth client ID placeholder |
| `GOOGLE_CLIENT_SECRET` | String | Optional | `""` | Reserved OAuth client secret placeholder |
| `RATE_LIMIT_GLOBAL_MAX` | Positive integer | No | `300` | Global requests allowed per 15-minute window per IP |
| `RATE_LIMIT_AUTH_MAX` | Positive integer | No | `20` | Auth & password-reset requests per 15-minute window |
| `RATE_LIMIT_INVITE_MAX` | Positive integer | No | `30` | Workspace invitation create/resend requests per 15-minute window |
| `RATE_LIMIT_UPLOAD_MAX` | Positive integer | No | `30` | Attachment upload requests per 15-minute window |
