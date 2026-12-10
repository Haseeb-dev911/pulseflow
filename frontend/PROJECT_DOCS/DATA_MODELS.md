# Data Models — PulseFlow (`pulseflow-web`)

All 20 core TypeScript domain entities are defined across `src/types/` (`auth.ts`, `workspace.ts`, `task.ts`, `engagement.ts`, re-exported via `src/types/index.ts`).

---

## 1. Entity Inventory (20 Core Entities)

### Identity & Access (`src/types/auth.ts`)
| # | Entity | Purpose | Key Fields |
| :-: | :--- | :--- | :--- |
| 1 | **`User`** | Global user account profile & dev-session state | `id`, `name`, `email`, `role` (`Role`), `title`, `department?`, `avatarUrl?`, `avatarColor`, `initials`, `timezone`, `status` (`ACTIVE \| INVITED \| SUSPENDED`), `emailVerified`, `hasCompletedOnboarding`, `createdAt`, `lastActiveAt` |

Supporting RBAC unions in `src/types/auth.ts`:
- `Role`: `"OWNER" | "ADMIN" | "MANAGER" | "MEMBER" | "GUEST"`
- `Permission`: 37 granular capability keys (`workspace:*`, `member:*`, `team:manage`, `space:*`, `folder:*`, `list:*`, `task:*`, `comment:create`, `time:*`, `dashboard:*`, `doc:*`, `goal:*`, `form:*`, `settings:*`)

---

### Workspace Hierarchy & Governance (`src/types/workspace.ts`)
| # | Entity | Purpose | Key Fields |
| :-: | :--- | :--- | :--- |
| 2 | **`Workspace`** | Top-level organization / tenant container | `id`, `name`, `slug`, `description`, `logoColor`, `logoInitials`, `plan` (`FREE \| PRO \| BUSINESS \| ENTERPRISE`), `ownerId`, `defaultStatusIds[]`, `memberCount`, `isArchived?`, `archivedAt?`, `createdAt`, `updatedAt` |
| 3 | **`WorkspaceMember`** | Scoped membership linking a `User` to a `Workspace` with a workspace `Role` | `id`, `workspaceId`, `userId`, `role` (`Role`), `inviteStatus` (`ACTIVE \| PENDING \| DEACTIVATED`), `teamIds[]`, `joinedAt`, `invitedById?` |
| 4 | **`Team`** | Functional squad or group inside a workspace | `id`, `workspaceId`, `name`, `description`, `color`, `leadId`, `memberIds[]`, `createdAt` |
| 5 | **`Space`** | Department or product line inside a workspace | `id`, `workspaceId`, `name`, `description`, `color`, `icon`, `isPrivate`, `memberIds[]`, `defaultView` (`ViewType`), `statusIds[]`, `order`, `isArchived?`, `archivedAt?`, `createdById`, `createdAt` |
| 6 | **`Folder`** | Optional project, client, or release grouping inside a `Space` | `id`, `workspaceId`, `spaceId`, `name`, `description?`, `color?`, `isCollapsed?`, `order`, `isArchived?`, `archivedAt?`, `createdById`, `createdAt` |
| 7 | **`List`** | Sprint, module, or backlog holding tasks (parent `folderId?` is optional for Space-level lists) | `id`, `workspaceId`, `spaceId`, `folderId?`, `name`, `description?`, `color?`, `defaultView`, `statusIds[]`, `taskCount`, `order`, `isArchived?`, `archivedAt?`, `createdById`, `createdAt` |
| 8 | **`CustomStatus`** | Configurable workflow stage per workspace or space | `id`, `workspaceId`, `spaceId?`, `name`, `color`, `category` (`NOT_STARTED \| ACTIVE \| REVIEW \| DONE \| CLOSED`), `order`, `isDefault?` |
| 9 | **`CustomField`** | Typed custom metadata definition (`TEXT`, `NUMBER`, `DROPDOWN`, `DATE`, `CHECKBOX`, `URL`, `CURRENCY`) | `id`, `workspaceId`, `spaceId?`, `name`, `type`, `description?`, `required?`, `options?` (`CustomFieldOption[]`), `createdAt` |

---

### Tasks, Collaboration & Time (`src/types/task.ts`)
| # | Entity | Purpose | Key Fields |
| :-: | :--- | :--- | :--- |
| 10 | **`Task`** | Primary deliverable/ticket inside a `List` | `id`, `key`, `workspaceId`, `spaceId`, `folderId?`, `listId`, `title`, `description`, `statusId`, `priority` (`URGENT \| HIGH \| NORMAL \| LOW`), `assigneeIds[]`, `reporterId`, `tags[]`, `dueDate?`, `startDate?`, `estimatedMinutes?`, `loggedMinutes`, `storyPoints?`, `subtasks` (`Subtask[]`), `commentCount`, `attachmentCount`, `customFieldValues` (`CustomFieldValue[]`), `dependencyTaskIds[]`, `order`, `isArchived?`, `createdAt`, `updatedAt` |
| 11 | **`Subtask`** | Granular child work item nested under a `Task` | `id`, `taskId`, `title`, `completed`, `assigneeId?`, `dueDate?`, `order`, `createdAt` |
| 12 | **`Comment`** | Threaded task discussion entry with `@mentions` | `id`, `taskId`, `authorId`, `body`, `mentions[]`, `isEdited?`, `createdAt`, `updatedAt` |
| 13 | **`Attachment`** | File deliverable or asset linked to a `Task` | `id`, `taskId`, `name`, `mimeType`, `sizeBytes`, `url`, `uploadedById`, `uploadedAt` |
| 14 | **`TimeEntry`** | Live timer or manual time log associated with a `Task` & `User` | `id`, `workspaceId`, `taskId`, `userId`, `description`, `startedAt`, `endedAt?`, `durationMinutes`, `billable`, `createdAt` |

---

### Engagement, Analytics & Knowledge (`src/types/engagement.ts`)
| # | Entity | Purpose | Key Fields |
| :-: | :--- | :--- | :--- |
| 15 | **`Notification`** | Inbox feed item for assignments, mentions, comments, status transitions, due dates | `id`, `workspaceId`, `recipientId`, `actorId`, `type` (`NotificationType`), `title`, `message`, `entityType` (`TASK \| DOC \| GOAL \| WORKSPACE`), `entityId`, `isRead`, `isArchived?`, `createdAt` |
| 16 | **`Dashboard`** | Configurable analytics board per workspace | `id`, `workspaceId`, `name`, `description`, `isShared`, `isPinned?`, `createdById`, `widgets` (`DashboardWidget[]`), `createdAt`, `updatedAt` |
| 17 | **`DashboardWidget`** | Individual KPI/chart/feed card on a `Dashboard` | `id`, `dashboardId`, `title`, `type` (`KPI_SUMMARY \| TASK_STATUS_BREAKDOWN \| PRIORITY_DISTRIBUTION \| WORKLOAD_BY_ASSIGNEE \| SPRINT_BURNDOWN \| TIME_TRACKED \| RECENT_ACTIVITY`), `layout` (`colSpan`, `rowSpan`, `order`), `config` (`spaceId?`, `listId?`, `dateRangeDays?`, `showCompleted?`, `metricLabel?`) |
| 18 | **`Document`** | Workspace wiki page or SOP (supports nested `parentDocId?`) | `id`, `workspaceId`, `spaceId?`, `parentDocId?`, `title`, `excerpt`, `content`, `icon`, `tags[]`, `authorId`, `collaboratorIds[]`, `isPinned?`, `isPublished`, `createdAt`, `updatedAt` |
| 19 | **`Goal`** | High-level OKR/milestone with `GoalKeyResult[]` and linked tasks | `id`, `workspaceId`, `spaceId?`, `title`, `description`, `status` (`ON_TRACK \| AT_RISK \| OFF_TRACK \| COMPLETED`), `progressPercent`, `ownerId`, `teamId?`, `dueDate`, `keyResults[]`, `linkedTaskIds[]`, `createdAt`, `updatedAt` |
| 20 | **`Form`** | Intake form mapping `FormField[]` submissions into tasks in a `targetListId` | `id`, `workspaceId`, `spaceId`, `targetListId`, `title`, `description`, `isActive`, `submissionCount`, `fields[]`, `createdById`, `createdAt`, `updatedAt` |

---

## 2. Entity Relationships

```mermaid
erDiagram
  User ||--o{ WorkspaceMember : "joins"
  Workspace ||--o{ WorkspaceMember : "has"
  Workspace ||--o{ Team : "organizes"
  Workspace ||--o{ Space : "contains"
  Workspace ||--o{ CustomStatus : "defines"
  Workspace ||--o{ CustomField : "defines"
  Space ||--o{ Folder : "groups"
  Space ||--o{ List : "contains_direct"
  Folder ||--o{ List : "contains"
  List ||--o{ Task : "holds"
  Task ||--o{ Subtask : "breaks_into"
  Task ||--o{ Comment : "has"
  Task ||--o{ Attachment : "has"
  Task ||--o{ TimeEntry : "logs"
  Workspace ||--o{ Notification : "emits"
  Workspace ||--o{ Dashboard : "owns"
  Dashboard ||--o{ DashboardWidget : "renders"
  Workspace ||--o{ Document : "stores"
  Workspace ||--o{ Goal : "tracks"
  Workspace ||--o{ Form : "publishes"
```

---

## 3. MongoDB & Mongoose Integration Considerations (Phase 11)

When migrating from Milestone 1 TypeScript mock stores to MongoDB + Mongoose:

1. **Multi-Tenant Partitioning:** Every top-level collection (`spaces`, `folders`, `lists`, `tasks`, `time_entries`, `notifications`, `dashboards`, `documents`, `goals`, `forms`, `custom_statuses`, `custom_fields`) carries `workspaceId` (`ObjectId`, indexed) so all queries enforce tenant isolation at the API/middleware layer.
2. **Embedding vs. Referencing:**
   - **Embed** bounded arrays inside parent documents where cardinality is small: `Subtask[]` & `CustomFieldValue[]` on `Task`; `DashboardWidget[]` on `Dashboard`; `GoalKeyResult[]` on `Goal`; `FormField[]` on `Form`.
   - **Reference** unbounded or independently queried collections: `Comment`, `Attachment`, `TimeEntry`, and `Notification` as separate collections indexed by `taskId` or `recipientId`.
3. **Recommended Compound Indexes:**
   - `tasks`: `{ workspaceId: 1, listId: 1, statusId: 1, order: 1 }` (List & Kanban queries)
   - `tasks`: `{ workspaceId: 1, assigneeIds: 1, dueDate: 1 }` (My Tasks & Workload queries)
   - `tasks`: `{ workspaceId: 1, key: 1 }` (Unique task key lookup)
   - `notifications`: `{ recipientId: 1, workspaceId: 1, isRead: 1, createdAt: -1 }` (Inbox feed)
   - `time_entries`: `{ workspaceId: 1, userId: 1, startedAt: -1 }` and `{ taskId: 1 }`
   - `workspace_members`: `{ workspaceId: 1, userId: 1 }` (Unique membership constraint)
4. **Denormalized Counters & Consistency:** Fields like `Workspace.memberCount`, `List.taskCount`, `Task.loggedMinutes`, `Task.commentCount`, and `Task.attachmentCount` optimize Milestone 1 UI rendering; in MongoDB, keep them synchronized via atomic `$inc` updates or aggregation pipelines.
5. **Soft Delete & Archival:** Preserve `isArchived` on `List`, `Task`, and `Notification` and `inviteStatus: "DEACTIVATED"` on `WorkspaceMember` to protect audit history and referential integrity.
