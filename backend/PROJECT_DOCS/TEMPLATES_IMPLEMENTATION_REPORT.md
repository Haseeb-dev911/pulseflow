# Implementation Report — Task & Project Templates Module (`M14`)

**Date:** 2026-12-16  
**Project:** PulseFlow (`pulseflow-web` + `pulseflow-backend`)  
**Scope:** End-to-end Task Templates and Project Templates engine with nested subtasks, task checklists, custom fields/statuses, view configurations, dependency ID remapping, attachment reference preservation, MongoDB transaction safety, RBAC/visibility enforcement, `/templates` hub UI, and task/space integrations.

---

## 1. Features Implemented

### 1.1 Existing Core Extensions (Reusing Existing Modules)
- **Nested Subtasks Hierarchy (`backend/src/modules/subtasks/`):** Extended `SubtaskModel` with optional `parentSubtaskId` (`ref: "Subtask"`), workspace/task ancestor validation and cycle prevention on update, recursive child cleanup on subtask deletion, and indented tree UI (`+ Sub`) inside `TaskDetailDialog`.
- **Task Checklists (`backend/src/modules/tasks/`):** Added bounded `checklists: ITaskChecklistItem[]` (up to 50 items per task) on `TaskModel`, `createTaskSchema` / `updateTaskSchema`, `TaskService`, and interactive checklist controls in `TaskDetailDialog`.
- **Space & List View Configurations (`backend/src/modules/spaces/`, `lists/`):** Added optional `enabledViews: ViewType[]` alongside `defaultView` so project blueprints preserve enabled views cleanly.
- **Shared Attachment Blob Safety (`backend/src/modules/attachments/`):** Guarded physical blob deletion in `AttachmentService.deleteAttachment` so cloned attachments applied from templates retain readable files when a source attachment is deleted.

### 1.2 Task Templates
- Create templates from scratch or snapshot an existing task (`POST /templates/tasks/from-task/:taskId`) with selective include/exclude toggles (`includeDescription`, `includeSubtasks`, `includeChecklists`, `includeCustomFields`, `includeEstimatedMinutes`, `includeAssignees`, `includeDependencies`, `includeAttachments`, `includeTags`).
- Preserve nested subtasks (`parentKey`), checklist items, custom field metadata & values, time estimates, tags, relative due/start day offsets, optional assignees/watchers, blocking dependency IDs, and attachment references.
- Apply templates (`POST /templates/tasks/:templateId/apply`) into any accessible active `List` with selective property overrides (`titleOverride`, `statusIdOverride`, `dueDate`, `startDate`, `anchorDate`, include toggles) inside `withTransaction`, never mutating the source task or original template.
- Edit, duplicate, soft archive/restore, delete, filter by visibility/category/archive status, search, paginate, and sort.

### 1.3 Project Templates
- Save any accessible Space structure (`POST /templates/projects/from-space/:spaceId`) or author a Space blueprint from scratch (`POST /templates/projects`), preserving Space metadata, `defaultView`, `enabledViews`, custom statuses, custom fields, Folders, folder-nested and root Lists, Tasks, nested Subtasks, Checklists, and intra-space `TaskDependency` edges (using portable keys).
- Apply a Project Template (`POST /templates/projects/:templateId/apply`) atomically inside `withTransaction` to provision a brand-new `Space` with fresh ObjectIds across statuses, custom fields, folders, lists, tasks, nested subtasks, checklists, and remapped dependencies. If any step fails mid-flight, MongoDB rolls back all documents cleanly.
- Edit, duplicate, soft archive/restore, delete, filter, search, paginate, and sort.

### 1.4 Frontend UI
- Added `/templates` navigation item (`nav.config` + `AppSidebar`) and `<TemplatesHub />` page (`src/app/(app)/templates/page.tsx`) with Task/Project tabs, search, visibility filter, active/archived toggle, sort selector, Grid/List view toggle, Preview modal, Create/Edit builders, Apply dialogs, Duplicate, Archive/Restore, and Delete controls.
- Integrated **Save as Template** + nested Subtasks + Checklists + Attachments directly into `TaskDetailDialog`.
- Integrated **Start from Template** with include toggles into `QuickCreateDialog`.
- Integrated **Save as Template** (Space menu) and **From template** (Create Space from Template modal) into `HierarchyWorkspace` (`/spaces`).

---

## 2. Files Created & Modified

### Backend Created
- `backend/src/modules/templates/template.model.ts`
- `backend/src/modules/templates/template.validation.ts`
- `backend/src/modules/templates/template.repository.ts`
- `backend/src/modules/templates/template.service.ts`
- `backend/src/modules/templates/template.controller.ts`
- `backend/src/modules/templates/template.routes.ts`
- `backend/tests/integration/templates.test.ts`

### Backend Modified
- `backend/src/modules/subtasks/subtask.model.ts`, `subtask.repository.ts`, `subtask.validation.ts`, `subtask.service.ts`
- `backend/src/modules/tasks/task.model.ts`, `task.repository.ts`, `task.validation.ts`, `task.service.ts`
- `backend/src/modules/spaces/space.model.ts`, `space.repository.ts`, `space.validation.ts`, `space.service.ts`
- `backend/src/modules/lists/list.model.ts`, `list.repository.ts`, `list.validation.ts`, `list.service.ts`
- `backend/src/modules/attachments/attachment.service.ts`
- `backend/src/modules/workspaces/workspace-hooks.port.ts`
- `backend/src/modules/activity-logs/activity-log.model.ts`
- `backend/src/modules/index.ts`

### Frontend Created
- `frontend/src/types/template.ts`
- `frontend/src/features/templates/services/template-service.ts`
- `frontend/src/features/templates/components/save-task-template-dialog.tsx`
- `frontend/src/features/templates/components/apply-task-template-dialog.tsx`
- `frontend/src/features/templates/components/save-space-template-dialog.tsx`
- `frontend/src/features/templates/components/apply-project-template-dialog.tsx`
- `frontend/src/features/templates/components/task-template-dialog.tsx`
- `frontend/src/features/templates/components/project-template-dialog.tsx`
- `frontend/src/features/templates/components/template-preview-dialog.tsx`
- `frontend/src/features/templates/components/templates-hub.tsx`
- `frontend/src/app/(app)/templates/page.tsx`

### Frontend Modified
- `frontend/src/types/task.ts`, `frontend/src/types/workspace.ts`, `frontend/src/types/index.ts`
- `frontend/src/features/workspace/types/index.ts`
- `frontend/src/features/workspace/services/workspace-service.ts`
- `frontend/src/features/workspace/store/workspace-store.ts`
- `frontend/src/config/navigation.ts`
- `frontend/src/components/layout/app-sidebar.tsx`
- `frontend/src/components/layout/quick-create-dialog.tsx`
- `frontend/src/features/tasks/components/task-detail-dialog.tsx`
- `frontend/src/features/spaces/components/hierarchy-workspace.tsx`

### Documentation Created & Updated
- `backend/PROJECT_DOCS/TEMPLATES_IMPLEMENTATION_REPORT.md` & `frontend/PROJECT_DOCS/TEMPLATES_IMPLEMENTATION_REPORT.md`
- `backend/PROJECT_DOCS/DATABASE_DESIGN.md`
- `backend/PROJECT_DOCS/API_REFERENCE.md`
- `backend/PROJECT_DOCS/PROGRESS.md`, `backend/PROJECT_DOCS/CHANGELOG.md`
- `frontend/PROJECT_DOCS/PROGRESS.md`, `frontend/PROJECT_DOCS/CHANGELOG.md`

---

## 3. API Endpoints

Base path: `/api/v1/workspaces/:workspaceId/templates` (all protected by `authenticate`, `workspaceContext`, Zod validation, CSRF on mutating routes):

### Task Templates
- `GET /tasks` (`task:view`) — paginated list filtered by `search`, `visibility`, `category`, `isArchived`, sorted via `sort`
- `POST /tasks` (`task:create`) — create task template from scratch
- `POST /tasks/from-task/:taskId` (`task:create` + task space/reporter/assignee ACL) — save existing task with include flags
- `GET /tasks/:templateId` (`task:view` + visibility ACL) — fetch task template details
- `PATCH /tasks/:templateId` (`task:update` + creator or `workspace:manage`) — update template metadata/payload
- `POST /tasks/:templateId/duplicate` (`task:create` + visibility ACL) — clone task template
- `POST /tasks/:templateId/archive` / `POST /tasks/:templateId/restore` (`task:update` + creator or `workspace:manage`) — soft archive/restore
- `DELETE /tasks/:templateId` (`task:view` + creator/owner/delete policy) — delete task template
- `POST /tasks/:templateId/apply` (`task:create` + `task:assign` if assigning + target space ACL) — create hydrated `Task` + `Attachment[]`

### Project Templates
- `GET /projects` (`space:view`) — paginated project blueprint list
- `POST /projects` (`space:create`) — create project template from scratch
- `POST /projects/from-space/:spaceId` (`space:create` + `assertSpaceAccess`) — snapshot Space structure
- `GET /projects/:templateId` (`space:view` + visibility ACL) — fetch project template details
- `PATCH /projects/:templateId` (`space:update` + creator or `workspace:manage`) — update blueprint
- `POST /projects/:templateId/duplicate` (`space:create` + visibility ACL) — clone project template
- `POST /projects/:templateId/archive` / `POST /projects/:templateId/restore` (`space:update` + creator or `workspace:manage`) — soft archive/restore
- `DELETE /projects/:templateId` (`space:view` + creator/owner/delete policy) — delete project template
- `POST /projects/:templateId/apply` (`space:create`, plus conditional `folder:create`, `list:create`, `task:create`, `task:assign`, `space:update`/`settings:manage`) — atomic Space creation transaction

---

## 4. Database Models & Indexes

1. **`task_templates` (`TaskTemplateModel`):**
   - Stores `workspaceId`, `createdById`, `visibility` (`"WORKSPACE" | "PRIVATE"`), `name`, `description`, `category`, `tags`, `sourceTaskId?`, embedded `template` (`title`, `description`, `priority`, `statusId?`, `statusCategory?`, `tags`, `estimatedMinutes?`, `storyPoints?`, `startOffsetDays?`, `dueOffsetDays?`, `assigneeIds`, `watcherIds`, bounded `subtasks <= 100`, `checklistItems <= 50`, `customFields <= 50`, `dependencyTaskIds <= 25`, `attachments <= 25` with `storageKey` `select: false`), `usageCount`, `isArchived`, `archivedAt`.
   - Indexes: `{ workspaceId: 1, isArchived: 1, visibility: 1, updatedAt: -1 }`, `{ workspaceId: 1, createdById: 1, visibility: 1, isArchived: 1 }`, `{ workspaceId: 1, name: "text", description: "text", category: "text", tags: "text" }`.
2. **`project_templates` (`ProjectTemplateModel`):**
   - Stores `workspaceId`, `createdById`, `visibility` (`"WORKSPACE" | "PRIVATE"`), `name`, `description`, `category`, `tags`, `sourceSpaceId?`, `spaceConfig` (`name`, `description`, `color`, `icon`, `defaultView`, `enabledViews`), bounded `customStatuses <= 25`, `customFields <= 50`, `folders <= 50`, `lists <= 100`, `tasks <= 300`, `usageCount`, `isArchived`, `archivedAt`.
   - Indexes: `{ workspaceId: 1, isArchived: 1, visibility: 1, updatedAt: -1 }`, `{ workspaceId: 1, createdById: 1, visibility: 1, isArchived: 1 }`, `{ workspaceId: 1, name: "text", description: "text", category: "text", tags: "text" }`.
3. **Extended Existing Models:**
   - `subtasks`: added `parentSubtaskId` (`default: null`) and compound index `{ workspaceId: 1, taskId: 1, parentSubtaskId: 1, order: 1 }`.
   - `tasks`: added bounded embedded `checklists` array (`id`, `title`, `completed`, `order`, `<= 50`).
   - `spaces` & `lists`: added optional `enabledViews: ViewType[]`.

---

## 5. Permission & Visibility Rules

- **Private Template Isolation (`visibility: "PRIVATE"`):** Strictly accessible, editable, duplicatable, archivable, applicable, and deletable **only** by `createdById === actorId`. Even Workspace `OWNER` or `ADMIN` receives `403 Forbidden` when attempting to read, mutate, or delete another user's private template.
- **Workspace Shared Templates (`visibility: "WORKSPACE"`):**
  - Viewed by active workspace members (`task:view` / `space:view`).
  - Task template create/duplicate/apply requires `task:create` (so `GUEST` receives `403`); editing/archiving requires `(creator && task:update) || workspace:manage`; deleting shared task templates requires `workspace:manage || (creator && task:delete)`.
  - Project template create/duplicate/apply requires `space:create` (so `GUEST` and default `MEMBER` receive `403` unless granted via `customPermissions`); editing/archiving requires `(creator && space:update) || workspace:manage`; deleting shared project templates requires `workspace:manage || (creator && space:delete)`.
- **No RBAC Bypass on Application:**
  - `applyTaskTemplate` enforces `assertSpaceAccess` on the target List's Space and enforces `task:assign` whenever assignees are preserved.
  - `applyProjectTemplate` enforces `space:create`, `folder:create`, `list:create`, `task:create`, `task:assign`, and `space:update`/`settings:manage` according to the blueprint sections and options being applied.
- **Cross-Workspace Tenant Isolation:** Every query scopes by authenticated `req.params.workspaceId` after `workspaceContext`; foreign workspace IDs, user IDs, custom field IDs, status IDs, and attachment IDs are rejected with `404`/`403`/`400 CROSS_TENANT_REFERENCE`.

---

## 6. Tests Performed & Results

| Target | Command | Result |
| :--- | :--- | :--- |
| Backend Typecheck, Lint & Build | `npm run typecheck; npm run lint; npm run build` | Passed (`exit 0`, zero TS/ESLint issues) |
| Templates Integration & Security | `npx vitest run tests/integration/templates.test.ts` | Passed (`1/1` file, `4/4` tests) |
| Tasks, Subtasks & Dependencies Regression | `npx vitest run tests/integration/tasks-dependencies.test.ts` | Passed (`1/1` file, `7/7` tests) |
| Engagement & Notifications Regression | `npx vitest run tests/integration/engagement-modules.test.ts` | Passed (`1/1` file, `5/5` tests) |
| Security Controls Regression | `npx vitest run tests/security/security.test.ts` | Passed (`1/1` file, `10/10` tests) |
| Frontend Typecheck & Lint | `npm run typecheck; npm run lint` | Passed (`exit 0`, `0` errors, `0` warnings) |
| Frontend Production Build | `npm run build` (`BypassSandbox: true` for Google Fonts) | Passed (`exit 0`, `29/29` routes including `/templates`) |

*(Scope note: Standalone Vitest sequential runs above covered `4/4` files / `26/26` tests with exit `0`; unrelated pre-existing backend suites were not re-run in bulk in this verification pass.)*

---

## 7. Known Limitations & Remaining Issues

- **Attachment Preservation Across Project Templates:** Single Task Templates snapshot and clone attachment references with storage-reference protection; Project Templates focus on Space, Views, Custom Statuses, Custom Fields, Folders, Lists, Tasks, Nested Subtasks, Checklists, and Dependencies, and do not currently bundle binary file attachments across Space blueprints.
- **List Custom Field Scoping:** PulseFlow custom fields (`CustomFieldModel`) are scoped at workspace or `Space` level rather than per-List, so Project Templates capture and recreate Space/referenced custom fields cleanly at the newly created Space level.
- **Task Template Relative Offset UX:** The backend supports both `startOffsetDays` and `dueOffsetDays` from `anchorDate`, whereas the scratch `TaskTemplateDialog` exposes `Due (+days)` for simplicity (all other properties including dependencies, checklists, nested subtasks, estimates, and custom fields are editable in the dialog).
