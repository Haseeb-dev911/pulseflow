# PulseFlow Tech Talk: Custom Member Tags, Granular Permissions & Backend-Driven Workflow Automations

> **Document Location:** `frontend/PROJECT_DOCS/phases/PHASE_CUSTOM_TAGS_AND_AUTOMATIONS.md` (mirrored in `backend/PROJECT_DOCS/PHASE_CUSTOM_TAGS_AND_AUTOMATIONS.md`)  
> **Audience:** Engineering Team Leads, Product Stakeholders, Non-Technical Readers, and Developers  
> **Style:** Plain-English "Tech Talk" walkthrough paired with verified system architecture, database, API, and test records.

---

## Welcome to the Tech Talk (The 60-Second Executive Story)

Imagine running a growing company inside one office building (**your PulseFlow Workspace**):

1. **Before this phase**, everyone walked in carrying one of five standard **Security Keycards** (`Owner`, `Admin`, `Manager`, `Member`, or `Guest`). That worked well—until a stakeholder said:
   - *"Wait—I want to see who in this workspace is our **QA Engineer**, **Designer**, or **Finance** lead, without changing what doors they can unlock."* → **Custom Member Tags**
   - *"And what if a specific **Member** needs permission to manage a Form, or a **Manager** on a special project shouldn't delete tasks?"* → **Granular Custom Permission Overrides**
   - *"Also, when a task becomes Urgent, or someone finishes the last subtask, or a client submits a 'critical outage' Form, why does a human still have to tag it, notify managers, and unblock the next task by hand?"* → **Backend-Driven Workflow Automations**

In short: **Tags describe who you are. Permissions decide what you can touch. Backend Automations handle the repetitive teamwork automatically behind the scenes.**

---

## 1. Phase Objectives & Scope

### What We Built
1. **Workspace-Scoped Custom Member Tags:** Admins and Owners can create reusable labels (`Developer`, `Designer`, `QA Engineer`, `Project Lead`, `Finance`, `Marketing`, or any custom label) with colors and descriptions, assign them during invitations or later from **People**, and filter members by tag.
2. **Granular Per-Member Permissions:** On top of the 5 existing RBAC roles, Admins/Owners can selectively **grant extra** or **restrict baseline** permissions for an individual invitee or active member, with strict security guardrails enforced in MongoDB, Express middleware, services, Socket.IO, and the UI.
3. **Backend-Driven Workflow Automation Engine:** A centralized, modular-monolith event bus (`DomainEventBus`) and scheduler (`AutomationSchedulerWorker`) running **23 predefined workflow rules** coded and maintained exclusively on the backend—covering tasks, subtasks/dependencies, forms, workspace/project milestones, chat/mentions/email hooks, and scheduled deadline sweeps.

### What We Intentionally Did *Not* Build (Scope Guardrails)
- **No visual automation rule builder UI** and **no API endpoints to create/edit/delete automation rules**—all workflow logic lives in audited TypeScript code under `backend/src/modules/automations/triggers/`.
- **No automatic permissions on tags**—assigning the `"Finance"` or `"Developer"` tag never unlocks a single extra endpoint or button.

---

## 2. Custom Member Tags vs Predefined RBAC Roles (Lanyard vs Keycard)

Think of the difference like a modern office badge:

| Concept | Everyday Analogy | Real Role in PulseFlow | Can It Unlock Actions? | Stored Where? |
| :--- | :--- | :--- | :---: | :--- |
| **Predefined Role** (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) | **The Keycard** issued at orientation | Sets your default 37-permission baseline | **Yes** | `WorkspaceMembership.role` |
| **Custom Member Tag** (e.g., `QA Engineer`, `Designer`) | **The Color Lanyard** saying what department/craft you do | Helps teammates filter and organize **People** | **No (Zero permissions)** | `member_tags` collection, referenced by `customTagId` |
| **Custom Permission Overrides** (`grant` / `deny`) | **Special Door Exceptions** signed by Security | Fine-tunes an individual member's access above or below their role baseline | **Yes (with safety locks)** | `customPermissions: { grant, deny }` |

Why separate **Roles** from **Tags**?  
If `"Project Lead"` or `"QA Engineer"` were made into new roles, every new team would explode into dozens of fragile permission templates. Instead, PulseFlow keeps **5 clean, predictable roles** (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) and lets every team name as many craft/department **tags** as they want—without ever risking accidental security leaks.

---

## 3. Permission Inheritance, Overrides & Precedence

When someone clicks a button or calls any PulseFlow API or WebSocket channel, PulseFlow computes their **Effective Permissions** in four predictable steps inside `resolveEffectivePermissions(...)` (shared 1:1 between `backend/src/shared/constants/rbac.ts` and `frontend/src/features/permissions/permissions.ts`):

```text
Step 1: Start with the member's Predefined Role baseline (ROLE_PERMISSIONS[role])
Step 2: Add any individual Extra Grants (+ customPermissions.grant)
Step 3: Remove any individual Restrictions (- customPermissions.deny)
Step 4: Apply Safety Locks (guardrails below) -> Final Effective Permissions
```

### Plain-English Safety Locks (`permission-policy.ts`)
Even if a clever user crafts a raw API request, the backend enforces five hard rules before saving:
1. **Owner Is Immutable:** Nobody (not even the Owner) can attach overrides to `OWNER`—the Owner always holds all **37 permissions**.
2. **`workspace:delete` Is Owner-Only:** Only the actual `OWNER` can ever hold `workspace:delete`. Neither an `ADMIN` nor any custom override can grant it to anyone else.
3. **No Privilege Escalation on `MEMBER` / `GUEST`:** Elevated admin controls (`workspace:manage`, `member:manage`, `settings:manage`) cannot be granted onto `MEMBER` or `GUEST` memberships or invitations.
4. **Cannot Lock Someone Out of Viewing Their Workspace:** `workspace:view` is in `NON_DENIABLE_PERMISSIONS`—an active member can never have `workspace:view` placed in `deny`.
5. **You Cannot Give What You Don't Have (and No Self-Promotion):** Non-`OWNER` managers/admins cannot grant a permission they personally lack, cannot edit their own `customPermissions` (`You cannot modify your own permissions`), and `grant` and `deny` cannot contain the same permission simultaneously.

### Full-Stack Enforcement Consistency
Instead of checking `req.membership.role` directly, all **13 domain controllers**, `authorize.ts`, `workspace.service.ts` (`GET /snapshot`), `search.service.ts` (`GET /search`), `time-entry.service.ts` (`team-scoped queries` & `workload`), and `socket.server.ts` evaluate the full `MembershipContextData` (`RbacSubject`) via `resolveEffectivePermissions` / `hasPermission`.

---

## 4. Invitation & Acceptance Flow (The "Locked Envelope" Walk-Through)

How does a new hire keep the exact **Role + Custom Tag + Extra Permissions** chosen by the Admin when they accept an invite days later?

Think of the invitation as a **tamper-proof wax-sealed envelope**:

```mermaid
sequenceDiagram
    actor Admin as Admin / Owner
    participant UI as InviteMemberDialog (/people)
    participant API as InvitationService (Backend)
    participant DB as MongoDB
    actor Invitee as Invited User
    participant AcceptUI as AcceptInvitationCard

    Admin->>UI: Picks Role + Optional Tag + Extra Grant/Deny Overrides
    UI->>API: POST /workspaces/:id/invitations
    API->>API: validateAndNormalizeCustomPermissions() (Safety Locks!)
    API->>DB: Save WorkspaceInvitation (status: PENDING, SHA-256 tokenHash, role, customTagId, customPermissions)
    API-->>Invitee: Sends Branded Email + In-App Notification
    Invitee->>AcceptUI: Opens invite link -> GET /invitations/preview?token=...
    AcceptUI-->>Invitee: Shows Role, Custom Tag pill, and Read-Only Extra/Restricted Summary
    Invitee->>API: POST /invitations/accept (sends ONLY token / invitationId, name?, password?)
    API->>DB: Single MongoDB Transaction: Copy role + customTagId + customPermissions verbatim -> Active WorkspaceMembership
    API-->>Invitee: Logged in with exact pre-assigned access (zero self-escalation possible)
```

- **Why can't the invitee cheat?** Notice what `POST /invitations/accept` accepts: only the token (plus `name` and `password` if they are a brand-new user). Zod `.strict()` rejects any `role`, `customTagId`, or `customPermissions` passed during acceptance. The server reads those fields straight from the stored `WorkspaceInvitation` inside a single atomic transaction (`withTransaction`).

---

## 5. Database Schema Changes & Indexes

PulseFlow runs on **MongoDB** (Atlas Replica Set in production, `MongoMemoryReplSet` in automated tests). Everything in this phase preserves existing multi-tenant isolation (`{ workspaceId, ... }` on every query) and avoids unbounded embedded arrays.

### New Collections & Updated Fields

| Collection | Status | Key Fields Added / Stored | Indexes |
| :--- | :--- | :--- | :--- |
| **`member_tags`** | **New** (`MemberTagModel`) | `workspaceId`, `name` (2–40 chars), `slug`, `color`, `description`, `createdById` | `{ workspaceId: 1, slug: 1 }` (**Unique**), `{ workspaceId: 1, name: 1 }` |
| **`workspace_memberships`** | **Updated** | Added `customTagId` (`ObjectId \| null`, ref `MemberTag`) and `customPermissions: { grant: Permission[], deny: Permission[] }` | Added `{ workspaceId: 1, customTagId: 1 }` alongside existing unique `{ workspaceId: 1, userId: 1 }` |
| **`workspace_invitations`** | **Updated** | Added `customTagId` and `customPermissions: { grant, deny }` | Preserves partial unique `{ workspaceId: 1, email: 1 }` (`status: "PENDING"`) |
| **`tasks`** | **Updated** | Added `watcherIds: ObjectId[]` (max 25, validated workspace-scoped active members) for escalation notifications | Existing 6 compound/text indexes preserved |
| **`automation_executions`** | **New** (`AutomationExecutionModel`) | `workspaceId`, `ruleId`, `ruleName`, `eventType`, `eventId`, `entityType`, `entityId`, `idempotencyKey`, `correlationId`, `depth`, `status` (`RUNNING \| SUCCEEDED \| SKIPPED_LOOP \| RETRY_SCHEDULED \| DEAD_LETTER`), `attempts`, `maxAttempts`, `nextRetryAt`, `lockedUntil`, `errorMessage`, `actionSummary[]`, `payloadSnapshot`, `executedAt` | `{ idempotencyKey: 1 }` (**Unique**), `{ workspaceId: 1, createdAt: -1 }`, `{ workspaceId: 1, ruleId: 1, createdAt: -1 }`, `{ status: 1, nextRetryAt: 1, lockedUntil: 1 }`, `{ createdAt: 1 }` (**30-day TTL** `expireAfterSeconds: 2592000`) |

> **Why a 30-day TTL index on `automation_executions`?** Without automatic expiration, months of background execution logs would grow forever. MongoDB's native TTL index automatically prunes audit records older than 30 days so the database stays fast and bounded.

---

## 6. Automation Architecture & Event Flow (The "Digital Newsroom")

If you remember one picture of how PulseFlow Automations work, think of a **Newsroom**:

1. **Reporters (Existing Services):** When something meaningful happens in `TaskService`, `SubtaskService`, `CommentService`, `FormService`, `GoalService`, `ChatService`, `WorkspaceService`, `SpaceService`, `FolderService`, or `ListService`, that service finishes saving the database change first and then drops a brief announcement onto the **Newsroom Bulletin Board (`DomainEventBus`)**—for example: *"Hey, task `PF-42` just changed priority to `URGENT`!"*
2. **Controllers stay thin:** HTTP controllers never contain automation logic.
3. **The Editor-in-Chief (`AutomationEngineService`):** Listens to `DomainEventBus`, checks every registered rule interested in that event type, evaluates its **Conditions** in pure memory, claims a unique **Idempotency Ticket** in MongoDB, checks the **Loop Guard**, and executes reusable **Action Handlers**.

```mermaid
flowchart LR
    S["Domain Service (Task, Subtask, Comment, Form, Goal, Chat, Hierarchy)"] -->|"1. Saves DB + emits real-time Socket.IO"| DB1[("MongoDB Core Collections")]
    S -->|"2. domainEventBus.publish(event)"| BUS["Central DomainEventBus (Async Queue)"]
    SCHED["AutomationSchedulerWorker (Every 5 mins)"] -->|"Due / Overdue / Inactive / Goal / Digest events"| BUS
    BUS -->|"3. Dispatches by eventType"| ENG["AutomationEngineService"]
    ENG -->|"4. Evaluate AND/OR Conditions"| COND{"Condition Matches?"}
    COND -->|"No"| SKIP["Do Nothing (Zero DB Write)"]
    COND -->|"Yes"| CLAIM["5. Atomic Claim in automation_executions (Unique idempotencyKey)"]
    CLAIM -->|"Duplicate"| DUP["Already Handled -> Skip"]
    CLAIM -->|"Claimed"| LOOP{"Depth >= 3 or Rule Already Visited?"}
    LOOP -->|"Yes"| HALT["Mark SKIPPED_LOOP & Stop"]
    LOOP -->|"No"| ACT["6. Run Task / Notification / Workflow Actions (with context depth + 1)"]
    ACT -->|"Success"| OK["Mark SUCCEEDED"]
    ACT -->|"Error"| RETRY["Schedule Exponential Retry or DEAD_LETTER after 3 tries"]
```

---

## 7. Implemented Triggers, Conditions & Actions

All **23 predefined backend rules** live inside `backend/src/modules/automations/triggers/`.

### A. Task Events (`triggers/task.triggers.ts` — 5 Rules)
- **`task.urgent_unassigned_triage`** (`task.created`): When a task is created with `URGENT` priority and no assignees → tags `urgent-triage` + alerts `OWNER`/`ADMIN`/`MANAGER`.
- **`task.priority_escalated_to_urgent`** (`task.updated`): When priority changes to `URGENT` on an open task → atomically adds tag `escalated` + notifies reporter, assignees, and watchers.
- **`task.review_checklist_bootstrap`** (`task.updated`): When status category moves into `REVIEW` → adds default subtask `"Peer / QA review verification"`.
- **`task.completed_audit_clear_escalations`** (`task.completed`): When a completed task carries `blocked`, `escalated`, or `overdue` tags → clears those triage tags and writes an `ActivityLog` audit record.
- **`task.comment_blocker_flag`** (`comment.created`): When a comment contains `#blocked` or `blocker:` → tags task `blocked`, posts confirmation comment, and notifies workspace leads.

### B. Subtasks & Dependencies (`triggers/subtask-dependency.triggers.ts` — 3 Rules)
- **`subtask.auto_complete_parent_when_all_done`** (`subtask.completed`, `task.all_subtasks_completed`): Automatically moves parent task into a `DONE` status when its last remaining subtask completes (if subtasks exist and none remain open).
- **`dependency.unblock_downstream_on_completion`** (`task.completed`): Scans `TaskDependency` edges; for downstream tasks whose **every** blocker is now `DONE`/`CLOSED`, emits `task.unblocked`, notifies downstream assignees/reporter, and tags `unblocked` if tagged `blocked`.
- **`dependency.audit_resolved_link`** (`dependency.resolved`): Records `AUTOMATION_DEPENDENCY_RESOLVED` in immutable `activity_logs`.

### C. Forms (`triggers/form.triggers.ts` — 2 Rules)
- **`form.urgent_intake_escalation`** (`form.submitted`): If a submission created a task AND any answer contains `"urgent"`, `"critical"`, or `"outage"` → escalates task priority to `URGENT`, adds `form-escalation` tag, posts escalation note, alerts workspace leads + sends email.
- **`form.submission_converted_notify`** (`form.submission_updated`): Alerts workspace leads when a form submission is manually converted into a task (`convertedTaskId` becomes populated).

### D. Workspace & Project Events (`triggers/workspace-project.triggers.ts` — 5 Rules)
- **`workspace.welcome_onboarding_notification`** (`workspace.created`): Sends a welcome notification to the workspace Owner.
- **`workspace.hierarchy_created_audit`** (`space.created`, `folder.created`, `list.created`): Records workspace provisioning audit logs.
- **`project.goal_status_at_risk_alert`** (`project.status_changed`): Alerts workspace leads when a Goal transitions to `AT_RISK` or `BEHIND`.
- **`project.milestone_completed_celebration`** (`milestone.completed`): Notifies the Goal Owner when a Goal hits `100%`.
- **`project.goal_overdue_alert`** (`project.overdue`): Notifies Goal Owner (in-app + email) when a Goal passes its target date.

### E. Communication & Email Integration Hooks (`triggers/communication.triggers.ts` — 3 Rules)
- **`communication.chat_urgent_escalation`** (`chat.message_received`): Notifies chat participants when a direct message includes `#urgent` or `#blocker`.
- **`communication.mention_audit`** (`mention.created`): Audits comment `@mentions` into `activity_logs`.
- **`communication.inbound_email_linked_handler`** (`email.received`, `email.linked`): Ready-to-fire typed hooks (`DomainEvent` union) that automatically append inbound email context onto the linked task as a comment once the outbound/inbound Email module publishes those events.

### F. Scheduled / Time-Based Events (`triggers/schedule.triggers.ts` — 5 Rules)
- **`schedule.task_due_soon_reminder`** (`task.due_soon`): Reminds assignees/watchers/reporter when an open task is due within 24 hours.
- **`schedule.task_due_today_reminder`** (`task.due_today`): Notifies assignees/reporter/watchers on the exact UTC due date.
- **`schedule.task_overdue_escalation`** (`task.overdue`): Tags task `overdue`, elevates `LOW`/`NORMAL` priority to `HIGH`, and notifies stakeholders (with email) + managers.
- **`schedule.task_inactive_nudge`** (`task.inactive`): Sends a friendly check-in nudge when an open task has had zero updates for `7+` days.
- **`schedule.recurring_digest_audit`** (`schedule.recurring_digest`): Writes a daily sweep summary per workspace.

### Internal Condition Operators (`conditions/condition-evaluator.ts`)
Supports recursive `{ and: [...] }` and `{ or: [...] }` trees across **11 operators**: `is`, `isNot`, `contains`, `notContains`, `gt`, `lt`, `isEmpty`, `isNotEmpty`, `before`, `after`, and `changedTo`, plus prototype-pollution guards (`__proto__`, `constructor`, `prototype`).

### Reusable Action Handlers (`actions/`)
- **Task Actions (`task.actions.ts`):** Assign user, change status category, change priority, change due date, add/remove tags (**using atomic MongoDB `$pull` / `$addToSet` via `taskService.mutateTaskTags` so concurrent automations never overwrite each other's tags**), add comment, create subtask, add watchers.
- **Notification Actions (`notification.actions.ts`):** Send recipient notifications (`createNotification` + Socket.IO push + optional HTML email) or broadcast to workspace `OWNER`/`ADMIN`/`MANAGER`.
- **Workflow Actions (`workflow.actions.ts`):** Complete parent task when all subtasks finish, check and unblock downstream dependent tasks, and recalculate Goal/milestone progress.

---

## 8. Background Workers & Scheduling (`AutomationSchedulerWorker`)

- **Cadence:** Starts automatically with the Express server (`startAutomationWorker()`, skipped during Vitest automated tests via `isTest` so unit/integration tests stay deterministic) and runs a sweep every **5 minutes** (`DEFAULT_SWEEP_INTERVAL_MS = 5 * 60 * 1000`), guarded by an in-memory `isTickRunning` lock so overlapping ticks cannot stack up.
- **What each tick checks:**
  1. Claims and re-runs any due retry jobs (`processDueRetries()`).
  2. Finds open tasks across active workspaces that are due within 24h (`task.due_soon`), due today (`task.due_today`), past due (`task.overdue`), or untouched for `>= 7` days (`task.inactive`).
  3. Finds active non-completed Goals past their `dueDate` (`project.overdue`).
  4. Emits one `schedule.recurring_digest` per workspace per day.

---

## 9. Idempotency, Retries & Loop Prevention

| Safety Challenge | How PulseFlow Prevents It | Plain-English Analogy |
| :--- | :--- | :--- |
| **Duplicate runs** (e.g., two servers or 5-minute ticks seeing the same overdue task twice) | Every rule computes a deterministic `idempotencyKey` (`ws:<wsId>:<rule>:<entity>:<dayBucket>`) stored with a **unique MongoDB index** on `automation_executions`. `tryClaimExecution` uses atomic `create` (`E11000` conflict → cleanly skipped). | Tear-off concert ticket stub—once scanned, nobody enters twice with that ticket. |
| **Infinite loops** (Rule A updates Task → emits `task.updated` → triggers Rule B → updates Task → triggers Rule A forever) | Every chained event carries `AutomationExecutionContext` (`correlationId`, `depth`, `visitedRules[]`). Engine halts any rule whose `depth >= MAX_AUTOMATION_DEPTH (3)` OR whose `ruleId:entityId` is already in `visitedRules`, logging `SKIPPED_LOOP`. | Relay-race baton limit—after 3 handoffs, or seeing the same runner twice, the baton stops. |
| **Temporary failures** (e.g., transient DB hiccup) | On failure with `attempts < maxAttempts` (default `3`), status becomes `RETRY_SCHEDULED` with backoff (`30s * 2^(attempts-1)`, then reclaimed atomically via `lockedUntil` lease). | Automatic redial with a short pause. |
| **Permanent failures** | Once `attempts >= maxAttempts`, execution stops retrying and moves to `DEAD_LETTER` with the error text preserved for admins in Settings. | Undeliverable letter box for manual inspection. |
| **Concurrent tag race condition** | `taskService.mutateTaskTags` applies atomic MongoDB `$pull` and `$addToSet` instead of read-then-overwrite `$set`, ensuring two simultaneous rules (e.g., `form.urgent_intake_escalation` + `task.priority_escalated_to_urgent`) keep **both** tags. | Adding two sticky notes independently instead of rewriting the whole notepad. |

---

## 10. API Changes & Authorization Rules

All new endpoints require `authenticate` + `workspaceContext` + `csrfProtection` (for mutating routes):

| Method & Endpoint | Permission | Purpose |
| :--- | :--- | :--- |
| `GET /workspaces/:workspaceId/member-tags` | `member:view` | List workspace custom member tags |
| `POST /workspaces/:workspaceId/member-tags` | `member:manage` | Create custom member tag (409 on duplicate slug) |
| `PATCH /workspaces/:workspaceId/member-tags/:tagId` | `member:manage` | Update tag name/color/description |
| `DELETE /workspaces/:workspaceId/member-tags/:tagId` | `member:manage` | Delete tag & clear `customTagId` from memberships and pending invitations inside transaction |
| `POST /workspaces/:workspaceId/invitations` | `member:invite` | Accept optional `customTagId` & `customPermissions: { grant, deny }` validated against safety locks |
| `GET /workspaces/:workspaceId/members` | `member:view` | Supports `?customTagId=` filter; returns `customTagId`, `customTag`, `customPermissions`, `effectivePermissions` |
| `PATCH /workspaces/:workspaceId/members/:memberId` | `member:manage` | Update `role`, `customTagId`, `customPermissions`, or `inviteStatus` (blocks `OWNER` target and self override changes) |
| `GET /workspaces/:workspaceId/automations/catalog` | `workspace:manage` | Read-only catalog of registered predefined backend rules |
| `GET /workspaces/:workspaceId/automations/executions` | `workspace:manage` | Read-only paginated execution & failure audit trail |

---

## 11. Frontend Implementation

- **Shared RBAC Parity (`src/features/permissions/`):** `permissions.ts` and `use-permission.ts` mirror `resolveEffectivePermissions(subject)` so `usePermission`, `usePermissionCheck`, `PermissionGuard`, sidebar items, and action buttons react accurately when overrides grant or deny individual permissions.
- **People Directory (`src/app/(app)/people/page.tsx` & `src/features/people/components/`):**
  - Displays separate badges for **Predefined Role** (access level), **Custom Tag** (craft/department pill), and an **override indicator badge** (`+N extra` / `-M restricted`).
  - Adds tag filter dropdown alongside role/search filters.
  - **`MemberTagsSection`:** Quick-create presets (`Developer`, `Designer`, `QA Engineer`, `Project Lead`, `Finance`, `Marketing`), color picker, create/edit/delete tag dialogs.
  - **`InviteMemberDialog`:** Role selector + Custom Tag selector + collapsible **`PermissionMatrixEditor`** with live effective permission counter and disabled guardrails for locked permissions.
  - **`MemberAccessDialog`:** Edit member Role, Custom Tag, and granular Grants/Restrictions + read-only inspect mode (`View access`).
- **Invitation Preview (`src/features/auth/components/accept-invitation-card.tsx`):** Shows assigned role, custom tag pill, and granted/restricted summary before accepting.
- **Settings Monitor (`src/features/settings/components/automation-activity-panel.tsx`):** Read-only **Workflow Automations** panel inside `/settings` (gated behind `workspace:manage`) showing active backend rule count and execution statuses (`SUCCEEDED`, `RETRY_SCHEDULED`, `DEAD_LETTER`, `SKIPPED_LOOP`) with zero rule-builder controls.

---

## 12. Testing Performed & Exact Verification Results

Verification was run after the final code edit (adding atomic `taskService.mutateTaskTags` to resolve a concurrent tag overwrite race):

### Targeted Phase & Security Suites (`npx vitest run ...` — All Passed)
- `tests/unit/rbac.test.ts` — **11 / 11 passed** (5 roles, 37 permissions, precedence, owner immutability, non-`OWNER` restrictions)
- `tests/unit/automation-conditions.test.ts` — **3 / 3 passed** (all 11 operators + nested `AND` / `OR` combinators + forbidden prototype paths)
- `tests/integration/member-tags-permissions.test.ts` — **3 / 3 passed** (tag CRUD, workspace isolation, invite tag/override preservation, tamper blocking, guardrail enforcement, runtime RBAC enforcement on REST & Socket.IO init)
- `tests/integration/automations.test.ts` — **3 / 3 passed** (task urgent triage, `#blocked` comment flagging, parent auto-completion on subtasks, dependency unblocking, form urgent escalation preserving concurrent tags, loop & duplicate prevention, scheduler due-soon/overdue/inactive/goal ticks, retries & `DEAD_LETTER`)
- `tests/integration/advanced-modules.test.ts` — **4 / 4 passed** (Docs, Goals, Forms, Whiteboards regression)
- `tests/security/security.test.ts` — **10 / 10 passed** (IDOR, private space isolation, NoSQLi, strict mass-assignment, CSRF, upload safety)
- **Subtotal (6 targeted suites):** **6 / 6 files, 34 / 34 tests passed**.

### Full Backend Regression Run (`npm test`, Typecheck, Lint, Build)
- **Backend `npm run typecheck`:** Passed (exit `0`)
- **Backend `npm run lint`:** Passed (exit `0`)
- **Backend `npm run build`:** Passed (exit `0`)
- **Backend `npm test` (full 19-file regression suite):** `14 passed | 4 failed (19 files)`, `85 passed | 5 failed (94 tests)`, plus `1` worker fork exit error on `tasks-dependencies.test.ts` under parallel load. Note on the 5 pre-existing test failures across 4 untouched files: `scenarios.test.ts:123` (`"Member"` vs `"MEMBER"` in email HTML), `invitations.test.ts:152` (masked email `"n***9@example.com"` vs `"***@"`), `teams-rbac.test.ts:96` (`403` on manager deleting owner task), and `time-tracking.test.ts:42,125`. Re-running `npx vitest run tests/integration/tasks-dependencies.test.ts` standalone **passed 7 / 7 tests**.

### Frontend Verification
- **Frontend `npm run typecheck`:** Passed (exit `0`)
- **Frontend `npm run lint`:** Passed (exit `0`)
- **Frontend `npm run build` (`next build`):** Passed (exit `0`, 28/28 routes built/prerendered)

---

## 13. Known Limitations & Future Improvements

1. **Email-Trigger Runtime Source:** `email.received` and `email.linked` triggers are typed, registered, and unit/event-ready on `DomainEventBus`, awaiting a future inbound email webhook/IMAP integration to emit those events automatically.
2. **Scheduled Sweep Scale:** `AutomationSchedulerWorker` sweeps workspaces sequentially every 5 minutes in the single Express process; if PulseFlow scales to thousands of active workspaces or multi-instance horizontal scaling, the sweep should move to a distributed queue/cron lock (e.g., BullMQ + Redis) while keeping the `automation_executions` idempotency index unchanged.
3. **One Tag vs Many Tags per Member:** Currently a membership carries one primary `customTagId` (`ObjectId | null`) for clean UI badges; extending to multi-tags (`tagIds: ObjectId[]`) in the future would be additive without breaking existing RBAC.
4. **Socket Push on Access Change:** When an Admin updates a member's `customTagId` or `customPermissions`, `/snapshot` refreshes across tabs; pushing an explicit `member:access_updated` event directly to `user:{targetUserId}` would instantly refresh open client menus without waiting for navigation/snapshot reload.

---

## Post-Implementation Debugging & Regression Audit

Following initial delivery of Phase 12, a structured debugging and regression audit investigated all 5 failing backend test assertions, the Vitest parallel worker crash, RBAC/custom permission propagation, automation concurrency, and frontend permission integration.

### 1. Original Failures & Root Causes
1. **`tests/integration/time-tracking.test.ts:42` (`endedAt` received `undefined` instead of `null`) — Confirmed Bug:**
   - **Root Cause:** `toTimeEntryDto()` in `backend/src/modules/time-tracking/time-entry.model.ts` explicitly deleted `serialized.endedAt` whenever `endedAt === null`, stripping active-timer state from API responses.
2. **`tests/integration/time-tracking.test.ts:125` (`PATCH /time-entries/:id` returned `400 Bad Request`) — Confirmed Bug:**
   - **Root Cause:** Extending `durationMinutes` alone on a completed manual entry in `backend/src/modules/time-tracking/time-entry.service.ts` computed `nextEndedAt = existing.startedAt + durationMinutes * 60000`, pushing `endedAt` past `Date.now() + FUTURE_CLOCK_SKEW_MS` inside `assertValidTimeRange()`.
3. **`tests/integration/tasks-dependencies.test.ts` (Parallel worker crash, exit code `3221226505`) — Confirmed Infrastructure Contention:**
   - **Root Cause:** `backend/vitest.config.ts` ran `pool: "forks"` with uncapped workers, spawning ~8 simultaneous `MongoMemoryReplSet` (`mongod` WiredTiger) processes on Windows and exhausting worker heap/stack resources.
4. **`tests/e2e/scenarios.test.ts:123` (`emailMsg.html` `"MEMBER"` vs `"Member"`) — Pre-Existing Divergence (Unchanged):**
   - **Root Cause:** `workspace-invitation-email.ts` intentionally renders `ROLE_LABELS[role]` (`"Member"`), whereas this legacy E2E assertion checked uppercase `"MEMBER"`.
5. **`tests/integration/invitations.test.ts:152` (`maskedEmail` `"n***0@example.com"` vs `"***@"`) — Pre-Existing Divergence (Unchanged):**
   - **Root Cause:** `maskEmail()` in `backend/src/shared/utils/crypto.ts` preserves both first and last characters of local parts (`"a***e@example.com"`, explicitly tested by `tests/unit/crypto.test.ts:48`).
6. **`tests/integration/teams-rbac.test.ts:96` (`403 Forbidden` when `MANAGER` deletes `MEMBER`-created task) — Intentional M9 Policy (Unchanged):**
   - **Root Cause:** M9 restricted `taskService.deleteTask()` so only the task creator (`reporterId`) or Workspace `OWNER` can delete tasks (`"Only the task creator or workspace owner can delete this task."`). Bypassing this rule would weaken security.

### 2. Audit Bugs Discovered & Fixes Applied
| Area | Bug Found | Fix Applied | File(s) Changed |
| :--- | :--- | :--- | :--- |
| **Time Tracking Active DTO** | `toTimeEntryDto` removed `endedAt: null` | Preserved `endedAt: null` on active timer DTOs & typed `endedAt?: string \| null` | `backend/src/modules/time-tracking/time-entry.model.ts`, `frontend/src/types/task.ts` |
| **Time Tracking Duration Update** | Extending `durationMinutes` pushed `endedAt` into future | Anchored completed entries to `existing.endedAt` and slid `startedAt` backward when `startedAt`/`endedAt` omitted | `backend/src/modules/time-tracking/time-entry.service.ts` |
| **Vitest Windows Worker Pool** | Unbounded forks crashed `mongod` workers (`3221226505`) | Configured `maxWorkers: 2` in Vitest fork pool | `backend/vitest.config.ts` |
| **Frontend Sidebar RBAC** | `useNavigationState()` checked `can(role, ...)` instead of effective overrides | Switched to `usePermissionCheck()` so sidebar nav respects `customPermissions` (`grant` & `deny`) | `frontend/src/features/navigation/hooks/use-navigation-state.ts` |
| **Invitation Preview Access Display** | `previewInvitation` & `listPendingForUser` omitted `customPermissions` | Exposed normalized `customPermissions` on `InvitationPreviewDto` / `PendingUserInvitationDto` and rendered extra/restricted badges in `AcceptInvitationCard` | `backend/src/modules/invitations/invitation.service.ts`, `frontend/src/types/workspace.ts`, `frontend/src/features/auth/components/accept-invitation-card.tsx` |

### 3. Regression Tests Added
- `backend/tests/integration/member-tags-permissions.test.ts`:
  - Verified `GET /invitations/preview` exposes `customTag` and `customPermissions` (`grant` / `deny`).
  - Verified concurrent double-accept (`Promise.all` with two `POST /invitations/accept` requests) allows only 1 winner (`200`) and rejects the duplicate (`>= 400`).
  - Verified non-`OWNER` actors cannot edit their own `customPermissions` (`403`) or grant permissions they do not possess (`403`).
- `backend/tests/integration/automations.test.ts`:
  - Verified parallel `taskService.mutateTaskTags` updates preserve all tags atomically without overwrites.
  - Verified retry exhaustion transitions `AutomationExecution` cleanly to `DEAD_LETTER`.

### 4. Final Verification Results (Post-Fixes)
- **Backend `npm run typecheck`, `npm run lint`, `npm run build`:** Passed (`exit 0`).
- **Targeted Suites (`7 / 7 files, 41 / 41 tests passed`):** `time-tracking.test.ts`, `member-tags-permissions.test.ts`, `automations.test.ts`, `tasks-dependencies.test.ts`, `rbac.test.ts`, `automation-conditions.test.ts`, `security.test.ts`.
- **Full Backend Regression (`npm test` with `maxWorkers: 2`):** **Zero worker crashes** — `16 passed | 3 failed (19 files)`, `92 passed | 3 failed (95 tests)`. The 3 remaining failures are the documented pre-existing divergences listed above (`scenarios.test.ts:123`, `invitations.test.ts:152`, `teams-rbac.test.ts:96`).
- **Frontend `npm run typecheck`, `npm run lint`, `npm run build`:** Passed (`exit 0`, `28/28` routes built).

### 5. Remaining Known Issues / Manual Follow-ups
- Decide separately whether `tests/e2e/scenarios.test.ts:123`, `tests/integration/invitations.test.ts:152`, and `tests/integration/teams-rbac.test.ts:96` should have their legacy assertions aligned with `ROLE_LABELS`, `crypto.test.ts`, and M9 creator/owner delete ownership rules.
