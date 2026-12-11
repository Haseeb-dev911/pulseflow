# Workspace Invitation Flow — PulseFlow Backend

End-to-end lifecycle implemented across `src/modules/invitations/`, `src/infrastructure/email/`, and `src/modules/notifications/`.

---

## 1. Invitation Lifecycle State Machine

```text
  [POST /workspaces/:wsId/invitations]
                  │
                  ▼
              PENDING  ────(POST /:id/resend)────▶ PENDING (new tokenHash & 7-day expiresAt)
             /   │   \
(accept)    /    │    \  (DELETE /:id)
           ▼     │     ▼
       ACCEPTED  │   REVOKED
                 │
        (POST /invitations/decline)
                 ▼
             DECLINED
```
*(If `status === "PENDING"` and `expiresAt <= now`, read/preview endpoints report `status: "EXPIRED"` and accept/decline reject the invitation; creating a new invite to that email marks the expired `PENDING` document `EXPIRED` first so the partial unique index `{ workspaceId, email }` where `status: "PENDING"` permits re-inviting.)*

---

## 2. Creation (`POST /api/v1/workspaces/:workspaceId/invitations`)

- **Auth & Limits:** `inviteRateLimiter` (30/15m), `authenticate`, `workspaceContext`, `requirePermission("member:invite")`, CSRF required.
- **Validation (`createInvitationSchema`):** `{ email, role: "ADMIN" | "MANAGER" | "MEMBER" | "GUEST", teamIds?: ObjectId[] }` (`OWNER` strictly rejected).
- **Pre-Checks (`invitation.service.ts`):**
  1. Validates every `teamId` belongs to `:workspaceId` (`400 CROSS_TENANT_REFERENCE` otherwise).
  2. Checks if `email` already maps to a `User` holding an `ACTIVE` `WorkspaceMembership` in `:workspaceId` -> rejects `409 ALREADY_MEMBER`.
  3. Checks for an existing `PENDING` invitation for `(workspaceId, email)`. If unexpired, rejects `409 CONFLICT`; if expired, transitions it to `EXPIRED`.
- **Persistence & Delivery:**
  - Generates 32-byte CSPRNG `rawToken`, stores `sha256(rawToken)` in `WorkspaceInvitation` with `expiresAt = now + 7 days`.
  - Sends Nodemailer HTML email (`workspace-invitation-email.ts`) containing workspace name, inviter name/title, assigned role badge, 7-day notice, and CTA link `${CLIENT_URL}/accept-invitation?token=<rawToken>`.
  - If `existingUser` exists, emits a `WORKSPACE_INVITE` `Notification` with `metadata: { invitationId, role }`.
  - Records `INVITATION_SENT` in `ActivityLog`.

---

## 3. Public Preview & Recipient Discovery

- **Public Preview (`GET /api/v1/invitations/preview?token=...`):**
  - Looks up `sha256(token)` and returns safe metadata: `{ id, workspaceId, workspaceName, inviterName, inviterTitle, role, maskedEmail, hasExistingAccount, expiresAt, status }`.
  - Never exposes raw tokens or unmasked recipient emails.
- **Authenticated Pending List (`GET /api/v1/invitations/pending`):**
  - Returns unexpired `PENDING` invitations matching `req.user.email` with workspace branding (`workspaceName`, `workspaceSlug`, `workspaceLogoColor`, `workspaceLogoInitials`) and inviter details.
  - Also surfaced as `pendingInvitationCount` on `GET /api/v1/auth/me`.

---

## 4. Acceptance (`POST /api/v1/invitations/accept`)

Uses `optionalAuthenticate` + `acceptInvitationSchema` (`{ token?, invitationId?, name?, password? }`), handling two distinct security paths:

### 4.1 Path A: Unauthenticated New User (`{ token, name, password }`)
1. Validates `token`, `name` (min 2), and `password` (min 6).
2. Looks up `sha256(token)` -> verifies `PENDING` and unexpired.
3. **Email-Conflict Protection:** Checks `userRepository.findByEmail(invitation.email)`. If an account **already exists**, rejects `409 EMAIL_EXISTS` (`"An account with this email already exists. Please sign in to accept this invitation."`)—preventing unauthenticated password overwrite or account takeover.
4. Inside `withTransaction`:
   - Atomically marks `WorkspaceInvitation` `PENDING -> ACCEPTED` (`markAcceptedIfPending`).
   - Creates `User` with `emailVerified: true`, `hasCompletedOnboarding: true`, `status: "ACTIVE"`.
   - Upserts `WorkspaceMembership` (`inviteStatus: "ACTIVE"`, `role: invitation.role`).
   - Increments `Workspace.memberCount` by `1` (unless already active).
   - Adds user to `invitation.teamIds` if present.
   - Records `INVITATION_ACCEPTED` in `ActivityLog`.
5. Invalidates workspace cache, issues `pf_access_token`, `pf_refresh_token`, and `pf_csrf_token` cookies, and returns `{ user, workspace, membership, csrfToken }`.

### 4.2 Path B: Authenticated Existing User (`{ invitationId }` or `{ token }`)
1. Resolves invitation by `invitationId` or `sha256(token)`.
2. **Email Match Guard:** Enforces `req.user.email.toLowerCase().trim() === invitation.email.toLowerCase().trim()`, else `403 FORBIDDEN`.
3. Verifies `PENDING`, unexpired, and active workspace.
4. Inside `withTransaction`:
   - Marks invitation `ACCEPTED` (`acceptedByUserId = req.user.id`).
   - Upserts `WorkspaceMembership` (`ACTIVE`, `invitation.role`) and increments `Workspace.memberCount` if newly active.
   - Marks `User.hasCompletedOnboarding = true`.
   - Adds user to `invitation.teamIds`, marks matching `WORKSPACE_INVITE` notifications as read (`markInvitationNotificationsRead`), and records `INVITATION_ACCEPTED`.
5. Invalidates workspace cache and returns `{ user, workspace, membership }`.

---

## 5. Decline, Resend & Revoke

- **Decline (`POST /api/v1/invitations/decline`):**
  - Supports unauthenticated `{ token }` (CSRF-exempt when `req.user` is absent and `body.token` is present) or authenticated `{ invitationId | token }` (enforces email match).
  - Marks `PENDING -> DECLINED`, marks invitation notification read if authenticated, and logs `INVITATION_DECLINED`. Does **not** create any `WorkspaceMembership`.
- **Resend (`POST /api/v1/workspaces/:workspaceId/invitations/:invitationId/resend`):**
  - Requires `member:invite` + `inviteRateLimiter`. Rotates `tokenHash` to a new 32-byte token, resets `expiresAt` to +7 days, resends email, and logs `INVITATION_RESENT`.
- **Revoke (`DELETE /api/v1/workspaces/:workspaceId/invitations/:invitationId`):**
  - Requires `member:invite`. Atomically marks `PENDING -> REVOKED` and logs `INVITATION_REVOKED`.
