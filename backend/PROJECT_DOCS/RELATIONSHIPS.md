# Entity Relationships — PulseFlow Backend

## 1. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    User ||--o{ RefreshToken : "owns sessions"
    User ||--o{ EmailVerificationToken : "verifies email"
    User ||--o{ PasswordResetToken : "resets password"
    User ||--o{ Workspace : "owns (ownerId)"
    User ||--o{ WorkspaceMembership : "joins via"
    Workspace ||--o{ WorkspaceMembership : "has members"
    Workspace ||--o{ WorkspaceInvitation : "issues invites"
    Workspace ||--o{ Team : "organizes teams"
    User ||--o{ Team : "leads / joins"

    Workspace ||--o{ CustomStatus : "defines workflows"
    Workspace ||--o{ CustomField : "defines fields"
    Workspace ||--o{ Space : "contains spaces"
    Space ||--o{ CustomStatus : "optional space scope"
    Space ||--o{ CustomField : "optional space scope"
    Space ||--o{ Folder : "contains folders"
    Space ||--o{ List : "contains root/nested lists"
    Folder ||--o{ List : "groups lists (optional)"
    List ||--o{ Task : "contains tasks"

    Task ||--o{ Subtask : "has subtasks"
    Task ||--o{ TaskDependency : "blocked by (taskId)"
    Task ||--o{ TaskDependency : "blocks (dependsOnTaskId)"
    Task ||--o{ Comment : "discusses"
    Task ||--o{ Attachment : "attaches files"
    Task ||--o{ TimeEntry : "tracks time"

    Workspace ||--o{ ActivityLog : "records audit trail"
    Workspace ||--o{ Notification : "delivers alerts"
    Workspace ||--o{ Dashboard : "hosts dashboards"
    Workspace ||--o{ Document : "stores docs"
    Space ||--o{ Document : "optional space scope"
    Document ||--o{ Document : "nested parentDocId"
    Workspace ||--o{ Goal : "tracks OKRs"
    Space ||--o{ Goal : "optional space scope"
    Team ||--o{ Goal : "optional team owner"
    Workspace ||--o{ Form : "collects intake"
    Space ||--o{ Form : "belongs to space"
    List ||--o{ Form : "targetListId"
    Form ||--o{ FormSubmission : "receives answers"
    Task ||--o| FormSubmission : "createdTaskId"
```

---

## 2. Parent-Child & Cross-Reference Rules by Domain

### 2.1 Identity & Multi-Tenancy
- **`User` <-> `Workspace` (M:N via `WorkspaceMembership`):**
  - Enforced unique index `{ workspaceId: 1, userId: 1 }`.
  - A user can belong to multiple workspaces with completely different roles (`OWNER` in one, `MEMBER` or `GUEST` in another).
  - Removing or deactivating a `WorkspaceMembership` cascades cleanup in `Team` (`memberIds` pull + `leadId` fallback to workspace `ownerId` or actor) and `Space` (`memberIds` pull), and decrements `Workspace.memberCount`.
- **`WorkspaceInvitation` -> `Workspace` & `Team`:**
  - `invitation.teamIds[]` are validated against `Team` records in the same `workspaceId` on creation.
  - On acceptance, the user is added to those teams (if they still exist in the workspace).
- **`Team` -> `User`:**
  - `leadId` and all `memberIds[]` must hold `ACTIVE` `WorkspaceMembership` records in the same `workspaceId`. `leadId` is automatically included in `memberIds`.
  - `WorkspaceMembershipDto.teamIds` is derived dynamically from `Team` documents (no redundant array stored on `WorkspaceMembership`).

### 2.2 Hierarchy (`Workspace -> Space -> Folder -> List -> Task`)
- **`Space`:** Belongs to `Workspace`. Optional `statusIds[]` must belong to the same `Workspace`. If `isPrivate: true`, `memberIds[]` controls visibility (alongside `workspace:manage` role override). Deleting a Space cascades deletion to all child Tasks, Subtasks, TaskDependencies, Comments, Attachments, TimeEntries, Lists, Folders, space-scoped CustomStatuses, CustomFields, Documents, Goals, and Forms.
- **`Folder`:** Belongs to `Space` and `Workspace`. Deleting a Folder supports two modes:
  - `?deleteLists=true`: cascades deletion to all child Lists and their Tasks/children.
  - `?deleteLists=false` (default): re-parents child Lists and Tasks to Space root (`folderId: null`).
- **`List`:** Belongs to `Space` and `Workspace`, with optional `folderId` (`null` for direct Space-root lists). Moving a List to another Space or Folder updates `spaceId`/`folderId` across all Tasks inside that List atomically inside `withTransaction`. Deleting a List cascades deletion to all Tasks and child records inside it.

### 2.3 Task Execution & Dependencies
- **`Task`:** Derived `spaceId` and `folderId` always match its parent `List`. `statusId` must belong to the same `Workspace`; `assigneeIds[]` must be `ACTIVE` workspace members; `customFieldValues[].fieldId` must exist in the same `Workspace`. Deleting a Task cascades deletion to `Subtask`, `TaskDependency` (both directions), `Comment`, `Attachment` (DB + binary storage), `TimeEntry`, and decrements `List.taskCount`.
- **`Subtask`:** Belongs to `Task` and `Workspace`. Optional `assigneeId` must be an `ACTIVE` workspace member.
- **`TaskDependency`:** Directed edge `(taskId -> dependsOnTaskId)` meaning `taskId` is blocked by `dependsOnTaskId`. Both tasks must belong to the same `Workspace` and be accessible to the actor. Self-dependencies and cycles are rejected with `400 DEPENDENCY_CYCLE_DETECTED` via BFS graph traversal (`wouldCreateDependencyCycle`).
- **`Comment` & `Attachment`:** Belong to `Task` and `Workspace`. Creating/deleting atomically increments/decrements `Task.commentCount` / `Task.attachmentCount`. `Comment.mentions[]` must be `ACTIVE` workspace members and trigger `MENTION` notifications.
- **`TimeEntry`:** Belongs to `Task`, `User`, and `Workspace`. Stopping, creating manually, updating, or deleting recomputes `Task.loggedMinutes` via aggregation over completed entries (`endedAt != null`). Partial unique index `{ workspaceId: 1, userId: 1 }` with `{ endedAt: null }` guarantees at most one active timer per user per workspace.

### 2.4 Engagement & Intelligence Modules
- **`Document`:** Belongs to `Workspace`, optional `spaceId` (respects private-space ACL when set), optional `parentDocId` (must exist in same `Workspace` and cannot equal self), and `collaboratorIds[]` (validated `ACTIVE` workspace members).
- **`Goal`:** Belongs to `Workspace`, optional `spaceId`, optional `teamId`, `ownerId` (`ACTIVE` member), `keyResults[].ownerId` (`ACTIVE` member), and `linkedTaskIds[]` (validated `Task`s in same `Workspace`).
- **`Form` & `FormSubmission`:** `Form` belongs to `Workspace`, `spaceId`, and `targetListId` (where `targetListId.spaceId === form.spaceId`). Submitting an active form validates answers against `Form.fields` and atomically creates a `FormSubmission`, increments `Form.submissionCount`, creates a mapped `Task` in `targetListId`, and increments `List.taskCount`.
- **`Dashboard`:** Belongs to `Workspace` and `createdById`. Visible when `isShared === true` OR `createdById === req.user.id`. Embedded `widgets[].config.spaceId` and `listId` are cross-tenant and space-ACL validated.
- **`Notification` & `ActivityLog`:** Both carry `workspaceId`. `Notification` is strictly scoped to `recipientId === req.user.id` on reads and read-mutations. `ActivityLog` is append-only and immutable.
