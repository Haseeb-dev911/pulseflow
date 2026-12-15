# Role-Based Access Control (RBAC) — PulseFlow Backend

PulseFlow implements **workspace-scoped RBAC** with **5 roles** and **37 granular permissions** in `src/shared/constants/rbac.ts`, mirroring `frontend/src/features/permissions/permissions.ts` 1:1.

---

## 1. Roles & Effective Role Resolution

| Role | Label | Summary |
| :--- | :--- | :--- |
| `OWNER` | Workspace Owner | Full control including `workspace:delete` and `transfer-ownership`. |
| `ADMIN` | Admin | Manage members, teams, spaces, settings, dashboards, and all workspace data. |
| `MANAGER` | Manager / Team Lead | Lead teams, create/update spaces, manage folders/lists/goals/forms/dashboards, delete tasks, view led-team time. |
| `MEMBER` | Member | Create/update/assign tasks, log personal time, create/edit docs, submit/view forms. |
| `GUEST` | Guest | Read shared spaces/tasks/docs/goals/dashboards/settings and post comments. |

### Resolution Rules (`src/middleware/workspace-context.ts`)
- `User` documents hold **no** authorization role.
- Every `/api/v1/workspaces/:workspaceId/...` route runs `workspaceContext`, which:
  1. Validates `:workspaceId` format (`24-hex` ObjectId, else `400 VALIDATION_ERROR`).
  2. Loads `Workspace` and verifies `!workspace.isArchived` (else `404`).
  3. Queries `WorkspaceMembership` for `{ workspaceId, userId: req.user.id, inviteStatus: "ACTIVE" }` (else `403`).
  4. Attaches `req.workspace` and `req.membership` (including `role`, `customTagId`, and `customPermissions: { grant, deny }`).
- `authorize.ts` enforces `requirePermission(...perms)`, `requireAnyPermission(...perms)`, or `requireWorkspaceOwner()` against the full `req.membership` (`RbacSubject`) via `resolveEffectivePermissions(...)`.

### Custom Member Tags & Effective Permission Precedence (`src/shared/constants/rbac.ts`, `src/modules/memberships/permission-policy.ts`)
- **Custom Member Tags (`member_tags`):** Organizational workspace-scoped labels (e.g., Developer, Designer, QA Engineer, Project Lead, Finance, Marketing). Tags **never** grant or revoke permissions—they are purely descriptive metadata (`customTagId`).
- **Effective Permission Formula:**
  `effective = (ROLE_PERMISSIONS[role] ∪ customPermissions.grant) \ customPermissions.deny`
  (while removing `workspace:delete` for any non-`OWNER` and guaranteeing `OWNER` immutably holds all 37 permissions).
- **Guardrails (`validateAndNormalizeCustomPermissions`):**
  - `OWNER` memberships/invitations cannot hold custom overrides.
  - `workspace:delete` is strictly reserved for `OWNER`.
  - Elevated management permissions (`workspace:manage`, `member:manage`, `settings:manage`) cannot be granted to `MEMBER` or `GUEST`.
  - Baseline `workspace:view` (`NON_DENIABLE_PERMISSIONS`) cannot be placed in `deny`.
  - Non-`OWNER` actors cannot grant permissions they do not personally hold, and non-`OWNER` members cannot edit their own `customPermissions`.

---

## 2. Complete 37-Permission Matrix

| Permission | `OWNER` | `ADMIN` | `MANAGER` | `MEMBER` | `GUEST` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `workspace:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `workspace:manage` | ✓ | ✓ | — | — | — |
| `workspace:delete` | ✓ | — | — | — | — |
| `member:view` | ✓ | ✓ | ✓ | ✓ | — |
| `member:invite` | ✓ | ✓ | — | — | — |
| `member:manage` | ✓ | ✓ | — | — | — |
| `team:manage` | ✓ | ✓ | ✓ | — | — |
| `space:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `space:create` | ✓ | ✓ | ✓ | — | — |
| `space:update` | ✓ | ✓ | ✓ | — | — |
| `space:delete` | ✓ | ✓ | — | — | — |
| `folder:create` | ✓ | ✓ | ✓ | — | — |
| `folder:update` | ✓ | ✓ | ✓ | — | — |
| `folder:delete` | ✓ | ✓ | ✓ | — | — |
| `list:create` | ✓ | ✓ | ✓ | — | — |
| `list:update` | ✓ | ✓ | ✓ | — | — |
| `list:delete` | ✓ | ✓ | ✓ | — | — |
| `task:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `task:create` | ✓ | ✓ | ✓ | ✓ | — |
| `task:update` | ✓ | ✓ | ✓ | ✓ | — |
| `task:delete` | ✓ | ✓ | ✓ | — | — |
| `task:assign` | ✓ | ✓ | ✓ | ✓ | — |
| `comment:create` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `time:track` | ✓ | ✓ | ✓ | ✓ | — |
| `time:view_all` | ✓ | ✓ | ✓ | — | — |
| `dashboard:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `dashboard:create` | ✓ | ✓ | ✓ | — | — |
| `dashboard:manage` | ✓ | ✓ | ✓ | — | — |
| `doc:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `doc:create` | ✓ | ✓ | ✓ | ✓ | — |
| `doc:edit` | ✓ | ✓ | ✓ | ✓ | — |
| `goal:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `goal:manage` | ✓ | ✓ | ✓ | — | — |
| `form:view` | ✓ | ✓ | ✓ | ✓ | — |
| `form:manage` | ✓ | ✓ | ✓ | — | — |
| `settings:view` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `settings:manage` | ✓ | ✓ | — | — | — |

---

## 3. OWNER Protection & Ownership Transfer

- **Invitations Exclude `OWNER`:** `INVITABLE_ROLES = ["ADMIN", "MANAGER", "MEMBER", "GUEST"]` in both `WorkspaceInvitation` Mongoose enum and Zod `createInvitationSchema`.
- **Direct Promotion Blocked:** `PATCH /members/:memberId` rejects `{ role: "OWNER" }` with `403`.
- **Owner Modification/Removal Blocked:** `PATCH /members/:memberId` and `DELETE /members/:memberId` reject targeting the existing `OWNER` membership with `403`.
- **Atomic Ownership Transfer (`POST /workspaces/:workspaceId/transfer-ownership`):**
  - Enforces `requireWorkspaceOwner()` and verifies `workspace.ownerId === req.user.id`.
  - Target must be an `ACTIVE` member of the same workspace (and not already the owner).
  - Inside `withTransaction`: demotes current `OWNER` -> `ADMIN`, promotes target -> `OWNER`, updates `Workspace.ownerId`, and logs `OWNERSHIP_TRANSFERRED` in `ActivityLog`.

---

## 4. Private Space ACL & Resource-Level Ownership Rules

### 4.1 Private Space ACL (`modules/spaces/space.service.ts`)
- `canAccessSpace(space, userId, canManageWorkspace)` returns `true` iff:
  - `!space.isPrivate`, OR
  - `canManageWorkspace` (`hasPermission(role, "workspace:manage")`, i.e., `OWNER` / `ADMIN`), OR
  - `space.memberIds` includes `userId`.
- Enforced across `Spaces`, `Folders`, `Lists`, `Tasks`, `Subtasks`, `TaskDependencies`, `Comments`, `Attachments` (including binary download), `Documents`, `Goals`, `Forms`, `Dashboards` (widget space/list config), `TimeTracking` (start/manual on task), `Search`, and `GET /snapshot`.
- Private spaces must retain at least 1 member (`DELETE /spaces/:spaceId/members/:userId` rejects removing the last member of a private space).

### 4.2 MANAGER Team-Scoped Time Tracking (`modules/time-tracking/time-entry.service.ts`)
- On `GET /api/v1/workspaces/:workspaceId/time-entries`:
  - `OWNER` / `ADMIN` (`workspace:manage`): can view all workspace entries and filter by any `userId`.
  - `MANAGER` (`time:view_all` without `workspace:manage`): queries `Team`s where `leadId === callerId`, builds `allowedUserIds = [callerId, ...ledTeams.memberIds]`, rejects `query.userId` outside that set with `403`, and restricts results to `allowedUserIds`.
  - `MEMBER` (`time:track` only): restricted strictly to `callerId` (`403` if querying another `userId`).

### 4.3 Author / Creator Guards
- **Comments:** `PATCH /comments/:id` is author-only; `DELETE /comments/:id` requires author OR `task:delete`.
- **Attachments:** `DELETE /attachments/:id` requires uploader OR `task:update`.
- **Dashboards:** `PATCH`/`DELETE` dashboard or widgets requires creator (`createdById === actorId`) OR `dashboard:manage`.
- **Time Entries:** `stop`, `PATCH`, and `DELETE` require entry owner (`userId === actorId`) OR `workspace:manage`.
- **Notifications:** `GET`, `PATCH /:id/read`, and `POST /mark-all-read` filter strictly by `recipientId: req.user.id`.
