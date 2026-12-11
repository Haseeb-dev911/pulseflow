# Authentication & Session Security — PulseFlow Backend

PulseFlow uses stateless short-lived JWT access cookies paired with stateful, rotating SHA-256 refresh token cookies and double-submit CSRF protection.

---

## 1. Cookie Configuration (`src/config/cookies.ts`)

All three cookies are **unsigned** (`req.cookies`) because each carries independent cryptographic verification:

| Cookie Name | Purpose | `httpOnly` | `sameSite` | `secure` | `path` | TTL |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `pf_access_token` | Signed JWT (`HS256`) | `true` | `"lax"` | `isProd` | `"/"` | `JWT_ACCESS_EXPIRES_IN` (default `15m`) |
| `pf_refresh_token` | 48-byte CSPRNG hex secret | `true` | `"lax"` | `isProd` | `"/api/v1/auth"` | `JWT_REFRESH_EXPIRES_IN` (default `7d`) |
| `pf_csrf_token` | 32-byte CSPRNG hex token | `false` | `"lax"` | `isProd` | `"/"` | `REFRESH_TOKEN_TTL_MS` (default `7d`) |

*(Note: `pf_refresh_token` is restricted to `path: "/api/v1/auth"` so it is never transmitted on general `/api/v1/workspaces/...` requests.)*

---

## 2. Signup & Dual-Mode Email Verification

1. **Signup (`POST /api/v1/auth/signup`):**
   - Rejects duplicate email with `409 EMAIL_EXISTS`.
   - Hashes password with `bcryptjs` (`12` rounds in dev/prod, `10` rounds in test).
   - Creates `User` with `emailVerified: false`, `hasCompletedOnboarding: false`, deterministic `avatarColor`, and `initials`.
   - Generates a 32-byte random link token and a 6-digit numeric CSPRNG OTP (`generateNumericOtp(6)`), stores SHA-256 hashes (`tokenHash`, `otpHash`) in `EmailVerificationToken` (24-hour expiry), invalidates any prior pending verification tokens for that user, and sends a branded HTML email linking to `${CLIENT_URL}/verify-email?token=...&email=...`.
2. **Verify Email (`POST /api/v1/auth/verify-email`):**
   - Accepts either `{ token }` (from email link) OR `{ email, code }` (6-digit OTP).
   - Enforces max `5` OTP attempts (`MAX_OTP_ATTEMPTS = 5`); exceeding 5 invalid attempts consumes/invalidates the token.
   - Uses `timingSafeCompare(sha256(code), tokenDoc.otpHash)`.
   - Inside `withTransaction`: atomically marks `EmailVerificationToken.consumedAt = now` and sets `User.emailVerified = true`.
   - Issues full session cookies (`pf_access_token`, `pf_refresh_token`, `pf_csrf_token`) and returns `{ user, csrfToken }`.
3. **Resend Verification (`POST /api/v1/auth/resend-verification`):**
   - Rate-limited (`authRateLimiter`). Silently returns `200` regardless of whether the email exists or is already verified (prevents account enumeration).

---

## 3. Login, Token Rotation & Reuse Detection

1. **Login (`POST /api/v1/auth/login`):**
   - Queries `User` with `.select("+passwordHash")`.
   - Invalid credentials return generic `401 "Invalid email or password."`.
   - Suspended accounts return `403 ACCOUNT_SUSPENDED`.
   - Unverified accounts return `403 EMAIL_NOT_VERIFIED`.
   - Updates `lastActiveAt`, issues access JWT (`{ sub: userId, type: "access" }`), stores SHA-256 hash of a new 48-byte refresh token in `RefreshToken` with a new `familyId` (`crypto.randomUUID()`), sets all 3 cookies, and returns `{ user, csrfToken }`.

2. **Refresh Rotation & Reuse Detection (`POST /api/v1/auth/refresh`):**
   - Reads `pf_refresh_token` cookie (and requires `X-CSRF-Token` header).
   - Hashes raw token with `sha256()` and looks up `RefreshToken`:
     - Missing -> `401 REFRESH_INVALID`.
     - `revokedAt` is already set -> **Token Reuse Detected!** Immediately revokes all tokens in `existingToken.familyId`, logs security warning, clears cookies, and returns `401 TOKEN_REUSE_DETECTED`.
     - `expiresAt <= now` -> `401 REFRESH_INVALID`.
     - User missing or `SUSPENDED` -> revokes family and returns `401`/`403`.
   - Atomically marks the old token `revokedAt = now` and `replacedByTokenHash = nextHash` via `rotateRefreshTokenAtomically`. If a concurrent request already rotated it (`rotated === null`), revokes the entire `familyId` and returns `401 TOKEN_REUSE_DETECTED`.
   - Inserts the successor `RefreshToken` in the same `familyId`, issues fresh cookies, and returns `{ csrfToken }`.
   - `RefreshToken` TTL index expires documents `30 days` (`2592000s`) **after** `expiresAt`, preserving revoked records long enough to detect delayed replay attacks.

---

## 4. Logout, Session Inspection & Password Management

- **`POST /api/v1/auth/logout`:** Revokes the current `familyId` (if refresh cookie present) and clears all 3 cookies.
- **`POST /api/v1/auth/logout-all`:** Requires `authenticate` + CSRF; revokes every active `RefreshToken` for `req.user.id` and clears cookies.
- **`GET /api/v1/auth/me`:** Requires `authenticate`; returns `{ user, pendingInvitationCount }`.
- **`POST /api/v1/auth/forgot-password`:** Non-enumerating (`200` always). Creates a 30-minute single-use `PasswordResetToken` (`tokenHash`), invalidates prior pending reset tokens, and emails `${CLIENT_URL}/reset-password?token=...&email=...`.
- **`POST /api/v1/auth/reset-password`:** Consumes single-use token inside `withTransaction`, updates `User.passwordHash`, revokes **all** refresh tokens for that user, and clears auth cookies.
- **`POST /api/v1/auth/change-password`:** Requires `authenticate` + CSRF; verifies `currentPassword`, updates `passwordHash`, and revokes all refresh tokens **except** the caller's current refresh token hash (`exceptTokenHash`).

---

## 5. Double-Submit CSRF Protection (`src/middleware/csrf.ts`)

1. Safe methods (`GET`, `HEAD`, `OPTIONS`) are always allowed.
2. Mutating `/api/v1/*` requests must present `X-CSRF-Token` matching `req.cookies.pf_csrf_token` via `timingSafeCompare`, **except** these unauthenticated entrypoints:
   - `POST /api/v1/auth/login`
   - `POST /api/v1/auth/signup`
   - `POST /api/v1/auth/forgot-password`
   - `POST /api/v1/auth/reset-password`
   - `POST /api/v1/auth/verify-email`
   - `POST /api/v1/auth/resend-verification`
   - `POST /api/v1/invitations/accept` when no access token is attached
   - `POST /api/v1/invitations/decline` when no access token is attached AND a non-empty `body.token` is provided
3. `GET /api/v1/auth/csrf`, `POST /login`, `POST /verify-email`, `POST /refresh`, and unauthenticated `POST /invitations/accept` return `csrfToken` in JSON `data` so cross-origin SPAs (`localhost:3000 -> localhost:5000`) can cache it in memory even if cross-origin `document.cookie` is inaccessible.
