# REST API Reference — PulseFlow Backend

**Base URL:** `/api/v1` (plus root `GET /` and `GET /health`).  
**Authentication:** `pf_access_token` HttpOnly cookie (`authenticate` middleware; `Bearer` header also supported in `NODE_ENV=test`).  
**CSRF:** All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) require `X-CSRF-Token` matching `pf_csrf_token` cookie, except explicitly exempt unauthenticated auth/invitation endpoints (see `AUTHENTICATION.md`).  
**Standard Success Envelope:** `{ success: true, message: string, data: T, meta?: { page, limit, total, totalPages } }`  
**Standard Error Envelope:** `{ success: false, message: string, code: ErrorCode, errors?: [{ field?, message }] }`

---

## 1. Root & Health

| Method | Path | Auth / Permission | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | `{ service, environment, apiBase }` | `200` |
| `GET` | `/health` | Public | `{ service, environment, uptimeSeconds, database, cache }` | `200` |
| `GET` | `/api/v1/health` | Public | `{ service, environment, uptimeSeconds, database, cache }` | `200` |

---

## 2. Authentication (`/api/v1/auth`)

| Method | Path | Auth / Rate Limit | Validated Body / Cookies | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/auth/csrf` | Public | Sets `pf_csrf_token` cookie | `{ csrfToken }` | `200` |
| `POST` | `/auth/signup` | Public, `authRateLimiter`, CSRF-exempt | `{ name, email, password, title?, department?, timezone? }` | `{ user }` | `201` |
| `POST` | `/auth/verify-email` | Public, `authRateLimiter`, CSRF-exempt | `{ token }` OR `{ email, code }` (6 digits); sets auth cookies | `{ user, csrfToken }` | `200` |
| `POST` | `/auth/resend-verification` | Public, `authRateLimiter`, CSRF-exempt | `{ email }` | `null` | `200` |
| `POST` | `/auth/login` | Public, `authRateLimiter`, CSRF-exempt | `{ email, password }`; sets auth cookies | `{ user, csrfToken }` | `200` |
| `POST` | `/auth/refresh` | Cookie `pf_refresh_token` + CSRF | Rotates refresh token; sets new auth cookies | `{ csrfToken }` | `200` |
| `POST` | `/auth/logout` | CSRF | Revokes refresh token family & clears cookies | `null` | `200` |
| `POST` | `/auth/logout-all` | `authenticate` + CSRF | Revokes all user refresh tokens & clears cookies | `null` | `200` |
| `GET` | `/auth/me` | `authenticate` | — | `{ user, pendingInvitationCount }` | `200` |
| `POST` | `/auth/forgot-password` | Public, `passwordResetRateLimiter`, CSRF-exempt | `{ email }` (non-enumerating) | `null` | `200` |
| `POST` | `/auth/reset-password` | Public, `passwordResetRateLimiter`, CSRF-exempt | `{ token, password \| newPassword }`; clears cookies | `null` | `200` |
| `POST` | `/auth/change-password` | `authenticate` + CSRF | `{ currentPassword, newPassword }` | `null` | `200` |

---

## 3. Users (`/api/v1/users`)

| Method | Path | Auth / Permission | Validated Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PATCH` | `/users/me` | `authenticate` + CSRF | `{ name?, title?, department?, timezone?, avatarColor? }` | `{ user }` | `200` |

---

## 4. Invitations — User & Token Scope (`/api/v1/invitations`)

| Method | Path | Auth / CSRF | Query / Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/invitations/preview` | Public | Query: `token` | `{ id, workspaceId, workspaceName, inviterName, inviterTitle, role, maskedEmail, hasExistingAccount, expiresAt, status }` | `200` |
| `GET` | `/invitations/pending` | `authenticate` | — | `{ invitations }` (`PendingUserInvitationDto[]`) | `200` |
| `POST` | `/invitations/accept` | `optionalAuthenticate` (CSRF-exempt if unauth) | Unauth: `{ token, name, password }`; Auth: `{ invitationId \| token }` | `{ user, workspace, membership, csrfToken? }` | `200` |
| `POST` | `/invitations/decline` | `optionalAuthenticate` (CSRF-exempt if unauth with `token`) | `{ token \| invitationId }` | `null` | `200` |

---

## 5. Workspaces (`/api/v1/workspaces`)

| Method | Path | Auth / Permission | Validated Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/workspaces` | `authenticate` | — | `{ workspaces }` (each with `myRole`) | `200` |
| `POST` | `/workspaces` | `authenticate` + `requireVerifiedEmail` + CSRF | `{ name, slug?, description?, logoColor?, plan?, initialSpace?, initialList? }` | `{ workspace, membership, defaultSpaceId?, defaultListId? }` | `201` |
| `GET` | `/workspaces/:workspaceId` | `workspace:view` | — | `{ workspace }` | `200` |
| `GET` | `/workspaces/:workspaceId/snapshot` | `workspace:view` | — | `{ workspace, members, teams, spaces, folders, lists, tasks, statuses, customFields, notifications, docs, goals, forms, dashboards, recentComments }` | `200` |
| `PATCH` | `/workspaces/:workspaceId` | `workspace:manage` + CSRF | `{ name?, description?, logoColor?, plan? }` | `{ workspace }` | `200` |
| `DELETE` | `/workspaces/:workspaceId` | `workspace:delete` + `requireWorkspaceOwner` + CSRF | — | `null` | `200` |
| `POST` | `/workspaces/:workspaceId/transfer-ownership` | `requireWorkspaceOwner` + CSRF | `{ targetUserId \| targetMemberId \| memberId }` | `{ workspace }` | `200` |

---

## 6. Workspace Members, Invitations & Teams (`/api/v1/workspaces/:workspaceId/...`)

| Method | Path | Permission | Query / Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/members` | `member:view` | Query: `page?, limit?, role?, customTagId?, inviteStatus?, search?` | `HydratedMemberDto[]` (`customTagId`, `customTag`, `customPermissions`, `effectivePermissions`, `meta`) | `200` |
| `PATCH` | `/members/:memberId` | `member:manage` + CSRF | `{ role?, customTagId?, customPermissions?, inviteStatus? }` (`OWNER` rejected) | `{ member }` | `200` |
| `DELETE` | `/members/:memberId` | `member:manage` + CSRF | — (`OWNER` protected) | `null` | `200` |
| `GET` | `/member-tags` | `member:view` | — | `{ tags }` (`MemberTagDto[]`) | `200` |
| `POST` | `/member-tags` | `member:manage` + CSRF | `{ name, color?, description? }` | `{ tag }` | `201` |
| `PATCH` | `/member-tags/:tagId` | `member:manage` + CSRF | `{ name?, color?, description? }` | `{ tag }` | `200` |
| `DELETE` | `/member-tags/:tagId` | `member:manage` + CSRF | — (clears `customTagId` on memberships/pending invitations) | `{ id }` | `200` |
| `GET` | `/invitations` | `member:invite` | — | `{ invitations }` | `200` |
| `POST` | `/invitations` | `member:invite` + `inviteRateLimiter` + CSRF | `{ email, role, customTagId?, customPermissions?, teamIds? }` | `{ invitation }` | `201` |
| `POST` | `/invitations/:invitationId/resend` | `member:invite` + `inviteRateLimiter` + CSRF | — | `{ invitation }` | `200` |
| `DELETE` | `/invitations/:invitationId` | `member:invite` + CSRF | — | `null` | `200` |
| `GET` | `/teams` | `member:view` | — | `{ teams }` | `200` |
| `POST` | `/teams` | `team:manage` + CSRF | `{ name, description?, color?, leadId, memberIds? }` | `{ team }` | `201` |
| `PATCH` | `/teams/:teamId` | `team:manage` + CSRF | `{ name?, description?, color?, leadId?, memberIds? }` | `{ team }` | `200` |
| `DELETE` | `/teams/:teamId` | `team:manage` + CSRF | — | `null` | `200` |

---

## 7. Hierarchy & Configuration (`/api/v1/workspaces/:workspaceId/...`)

| Method | Path | Permission | Query / Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/spaces` | `space:view` | Query: `isArchived?` | `{ spaces }` | `200` |
| `POST` | `/spaces` | `space:create` + CSRF | `{ name, description?, color?, icon?, isPrivate?, memberIds?, defaultView?, statusIds?, order? }` | `{ space }` | `201` |
| `PATCH` | `/spaces/:spaceId` | `space:update` + CSRF | Partial space update | `{ space }` | `200` |
| `POST` | `/spaces/:spaceId/archive` | `space:update` + CSRF | — | `{ space }` | `200` |
| `POST` | `/spaces/:spaceId/restore` | `space:update` + CSRF | — | `{ space }` | `200` |
| `DELETE` | `/spaces/:spaceId` | `space:delete` + CSRF | — | `null` | `200` |
| `POST` | `/spaces/:spaceId/members` | `space:update` + CSRF | `{ userId }` | `{ space }` | `200` |
| `DELETE` | `/spaces/:spaceId/members/:userId` | `space:update` + CSRF | — | `{ space }` | `200` |
| `GET` | `/folders` or `/spaces/:spaceId/folders` | `space:view` | Query: `spaceId?, isArchived?` | `{ folders }` | `200` |
| `POST` | `/folders` or `/spaces/:spaceId/folders` | `folder:create` + CSRF | `{ spaceId?, name, description?, color?, isCollapsed?, order? }` | `{ folder }` | `201` |
| `PATCH` | `/folders/:folderId` (or nested) | `folder:update` + CSRF | `{ name?, description?, color?, isCollapsed?, order? }` | `{ folder }` | `200` |
| `POST` | `/folders/:folderId/archive\|restore` | `folder:update` + CSRF | — | `{ folder }` | `200` |
| `DELETE` | `/folders/:folderId` | `folder:delete` + CSRF | Query: `deleteLists?` (`true\|false`) | `null` | `200` |
| `GET` | `/lists` | `space:view` | Query: `spaceId?, folderId?, isArchived?` | `{ lists }` | `200` |
| `POST` | `/lists` | `list:create` + CSRF | `{ spaceId?, folderId?, name, description?, color?, defaultView?, statusIds?, order? }` | `{ list }` | `201` |
| `PATCH` | `/lists/:listId` | `list:update` + CSRF | `{ spaceId?, folderId?, name?, description?, color?, defaultView?, statusIds?, order? }` | `{ list }` | `200` |
| `POST` | `/lists/:listId/archive\|restore` | `list:update` + CSRF | — | `{ list }` | `200` |
| `DELETE` | `/lists/:listId` | `list:delete` + CSRF | — | `null` | `200` |
| `GET` | `/statuses` | `workspace:view` | Query: `spaceId?` | `{ statuses }` | `200` |
| `POST` | `/statuses` | `space:update \| settings:manage` + CSRF | `{ spaceId?, name, color, category, order?, isDefault? }` | `{ status }` | `201` |
| `PATCH` | `/statuses/:statusId` | `space:update \| settings:manage` + CSRF | Partial status update | `{ status }` | `200` |
| `DELETE` | `/statuses/:statusId` | `space:update \| settings:manage` + CSRF | — | `null` | `200` |
| `GET` | `/custom-fields` | `workspace:view` | Query: `spaceId?` | `{ customFields }` | `200` |
| `POST` | `/custom-fields` | `space:update \| settings:manage` + CSRF | `{ spaceId?, name, type, description?, required?, options? }` | `{ customField }` | `201` |
| `PATCH` | `/custom-fields/:fieldId` | `space:update \| settings:manage` + CSRF | Partial field update | `{ customField }` | `200` |
| `DELETE` | `/custom-fields/:fieldId` | `space:update \| settings:manage` + CSRF | — | `null` | `200` |

---

## 8. Tasks, Subtasks, Dependencies, Comments & Attachments (`/api/v1/workspaces/:workspaceId/...`)

| Method | Path | Permission | Query / Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/tasks` | `task:view` | Query: `spaceId?, folderId?, listId?, statusId?, priority?, assigneeId?, reporterId?, tag?, isArchived?, search?, dueDateFrom?, dueDateTo?, startDateFrom?, startDateTo?, unscheduled?, page?, limit?, sort?` | `TaskDto[]` (`meta`) | `200` |
| `PATCH` | `/tasks/reorder` | `task:update` + CSRF | `{ taskId, targetStatusId?, targetListId?, orderedTaskIds[] }` | `{ task, orderedTaskIds }` | `200` |
| `POST` | `/tasks` | `task:create` (+ `task:assign` if assignees) + CSRF | `{ listId, spaceId?, folderId?, title, description?, statusId?, priority?, assigneeIds?, tags?, dueDate?, startDate?, estimatedMinutes?, storyPoints?, customFieldValues?, order? }` | `{ task }` | `201` |
| `GET` | `/tasks/:taskId` | `task:view` | — | `{ task }` | `200` |
| `PATCH` | `/tasks/:taskId` | `task:update` (+ `task:assign` if assignees change) + CSRF | Partial task update + optional `recurrenceEditScope?` (`THIS_ONLY \| THIS_AND_FUTURE \| ENTIRE_SERIES`) | `{ task }` | `200` |
| `DELETE` | `/tasks/:taskId` | `task:delete` + CSRF | — | `null` | `200` |
| `POST` | `/tasks/:taskId/dependencies` | `task:update` + CSRF | `{ dependsOnTaskId }` | `{ dependency }` | `201` |
| `DELETE` | `/tasks/:taskId/dependencies/:dependsOnTaskId` | `task:update` + CSRF | — | `null` | `200` |
| `POST` | `/tasks/:taskId/subtasks` | `task:update` + CSRF | `{ parentSubtaskId?, title, completed?, assigneeId?, dueDate?, order? }` | `{ subtask }` | `201` |
| `PATCH` | `/tasks/:taskId/subtasks/:subtaskId` | `task:update` + CSRF | Partial subtask update | `{ subtask }` | `200` |
| `DELETE` | `/tasks/:taskId/subtasks/:subtaskId` | `task:update` + CSRF | — | `null` | `200` |
| `GET` | `/comments` | `task:view` | Query: `limit?` (1..100) | `{ comments }` | `200` |
| `GET` | `/tasks/:taskId/comments` | `task:view` | — | `{ comments }` | `200` |
| `POST` | `/tasks/:taskId/comments` | `comment:create` + CSRF | `{ body, mentions? }` | `{ comment }` | `201` |
| `PATCH` | `/comments/:commentId` (or `/tasks/:taskId/comments/:commentId`) | `task:view` + author check + CSRF | `{ body, mentions? }` | `{ comment }` | `200` |
| `DELETE` | `/comments/:commentId` (or `/tasks/:taskId/comments/:commentId`) | `task:view` + author or `task:delete` + CSRF | — | `null` | `200` |
| `GET` | `/tasks/:taskId/attachments` | `task:view` | — | `{ attachments }` | `200` |
| `POST` | `/tasks/:taskId/attachments` | `task:update` + `uploadRateLimiter` + CSRF | Multipart form-data field `file` | `{ attachment }` | `201` |
| `GET` | `/attachments/:attachmentId/download` | `task:view` + private space ACL | — | Binary file stream (`Content-Disposition: attachment`) | `200` |
| `DELETE` | `/attachments/:attachmentId` | `task:view` + uploader or `task:update` + CSRF | — | `null` | `200` |
| `GET` | `/recurring-tasks` | `task:view` (+ private space ACL) | Query: `spaceId?, listId?, status?, includeArchived?` | `{ series }` (`RecurringTaskSeriesDto[]`) | `200` |
| `GET` | `/recurring-tasks/calendar-preview` | `task:view` (+ private space ACL) | Query: `from, to, spaceId?, listId?` | `{ occurrences }` (virtual upcoming repeat dates) | `200` |
| `POST` | `/recurring-tasks` | `task:create` (+ `task:assign` if assignees) + CSRF | `{ listId, spaceId?, folderId?, sourceTaskId?, createInitialOccurrence?, template, schedule, generation }` | `{ series, initialTask? }` | `201` |
| `GET` | `/recurring-tasks/:seriesId` | `task:view` (+ private space ACL) | — | `{ series, occurrences, upcomingDates }` | `200` |
| `PATCH` | `/recurring-tasks/:seriesId` | `task:update` + creator/owner + CSRF | `{ editScope?, targetTaskId?, template?, schedule?, generation? }` | `{ series, updatedTaskCount }` | `200` |
| `POST` | `/recurring-tasks/:seriesId/pause` | `task:update` + creator/owner + CSRF | — | `{ series }` | `200` |
| `POST` | `/recurring-tasks/:seriesId/resume` | `task:update` + creator/owner + CSRF | — | `{ series }` | `200` |
| `POST` | `/recurring-tasks/:seriesId/stop` | `task:update` + creator/owner + CSRF | — | `{ series }` | `200` |
| `POST` | `/recurring-tasks/:seriesId/generate-now` | `task:create` + creator/owner + CSRF | — | `{ task, series, created }` | `200` |
| `DELETE` | `/recurring-tasks/:seriesId` | `task:delete` + creator/owner + CSRF | Query: `deleteOccurrences?` (`true\|false`) | `null` | `200` |
| `GET` | `/templates/tasks` | `task:view` | Query: `search?, visibility?, category?, isArchived?, page?, limit?, sort?` | `TaskTemplateDto[]` (`meta`) | `200` |
| `POST` | `/templates/tasks` | `task:create` + CSRF | `{ name, description?, category?, tags?, visibility?, template }` | `{ template }` | `201` |
| `POST` | `/templates/tasks/from-task/:taskId` | `task:create` + source task ACL + CSRF | `{ name, visibility?, include* toggles }` | `{ template }` | `201` |
| `GET` | `/templates/tasks/:templateId` | `task:view` (+ `PRIVATE` creator-only) | — | `{ template }` | `200` |
| `PATCH` | `/templates/tasks/:templateId` | `task:update` + creator or `workspace:manage` + CSRF | Partial task template update | `{ template }` | `200` |
| `POST` | `/templates/tasks/:templateId/duplicate` | `task:create` + visibility + CSRF | — | `{ template }` | `201` |
| `POST` | `/templates/tasks/:templateId/archive\|restore` | `task:update` + creator or `workspace:manage` + CSRF | — | `{ template }` | `200` |
| `DELETE` | `/templates/tasks/:templateId` | `task:view` + owner/creator/delete ACL + CSRF | — | `null` | `200` |
| `POST` | `/templates/tasks/:templateId/apply` | `task:create` (+ `task:assign` if assignees) + target space ACL + CSRF | `{ listId, titleOverride?, include* toggles }` | `{ task, attachments }` | `201` |
| `GET` | `/templates/projects` | `space:view` | Query: `search?, visibility?, category?, isArchived?, page?, limit?, sort?` | `ProjectTemplateDto[]` (`meta`) | `200` |
| `POST` | `/templates/projects` | `space:create` + CSRF | `{ name, spaceConfig, customStatuses?, customFields?, folders?, lists?, tasks? }` | `{ template }` | `201` |
| `POST` | `/templates/projects/from-space/:spaceId` | `space:create` + source space ACL + CSRF | `{ name, visibility?, include* toggles }` | `{ template }` | `201` |
| `GET` | `/templates/projects/:templateId` | `space:view` (+ `PRIVATE` creator-only) | — | `{ template }` | `200` |
| `PATCH` | `/templates/projects/:templateId` | `space:update` + creator or `workspace:manage` + CSRF | Partial project template update | `{ template }` | `200` |
| `POST` | `/templates/projects/:templateId/duplicate` | `space:create` + visibility + CSRF | — | `{ template }` | `201` |
| `POST` | `/templates/projects/:templateId/archive\|restore` | `space:update` + creator or `workspace:manage` + CSRF | — | `{ template }` | `200` |
| `DELETE` | `/templates/projects/:templateId` | `space:view` + owner/creator/delete ACL + CSRF | — | `null` | `200` |
| `POST` | `/templates/projects/:templateId/apply` | `space:create` (+ `folder:create`, `list:create`, `task:create`, `task:assign`, `space:update`) + CSRF | `{ name, isPrivate?, anchorDate?, include* toggles }` | `{ space, statuses, customFields, folders, lists, tasksCreatedCount, subtasksCreatedCount, dependenciesCreatedCount }` | `201` |

---

## 9. Time Tracking, Notifications, Activity Logs, Analytics & Search (`/api/v1/workspaces/:workspaceId/...`)

| Method | Path | Permission | Query / Body | Response `data` | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/time-entries` | `time:track` (+ role/team scope) | Query: `userId?, taskId?, from?, to?, billable?, page?, limit?` | `TimeEntryDto[]` (`meta`) | `200` |
| `GET` | `/time-entries/active` | `time:track` | — | `{ timeEntry }` (`TimeEntryDto \| null`) | `200` |
| `GET` | `/time-entries/workload` | `time:track` | — | `{ members, summary }` (read-only breakdown) | `200` |
| `POST` | `/time-entries/start` | `time:track` + CSRF | `{ taskId, description?, billable? }` | `{ timeEntry }` | `201` |
| `POST` | `/time-entries/:entryId/stop` | `time:track` (owner or `workspace:manage`) + CSRF | — | `{ timeEntry }` | `200` |
| `POST` | `/time-entries` | `time:track` + CSRF | `{ taskId, description?, startedAt?, endedAt?, durationMinutes?, billable? }` | `{ timeEntry }` | `201` |
| `PATCH` | `/time-entries/:entryId` | `time:track` (owner or `workspace:manage`) + CSRF | `{ description?, startedAt?, endedAt?, durationMinutes?, billable? }` | `{ timeEntry }` | `200` |
| `DELETE` | `/time-entries/:entryId` | `time:track` (owner or `workspace:manage`) + CSRF | — | `null` | `200` |
| `GET` | `/notifications` | `workspace:view` | Query: `page?, limit?, isRead?, isArchived?` | `NotificationDto[]` (`meta`) | `200` |
| `POST` | `/notifications/mark-all-read` | `workspace:view` + CSRF | — | `{ modifiedCount }` | `200` |
| `PATCH` | `/notifications/:notificationId/read` | `workspace:view` + CSRF | — | `{ notification }` | `200` |
| `GET` | `/activity-logs` | `workspace:view` | Query: `page?, limit?, entityType?, entityId?` | `ActivityLogDto[]` (`meta`) | `200` |
| `GET` | `/dashboards` | `dashboard:view` | — | `DashboardDto[]` | `200` |
| `GET` | `/dashboards/analytics` | `dashboard:view` | — | `{ kpi, statusBreakdown, priorityBreakdown, spaceBreakdown, workloadByMember, velocityLast7Days, recentActivity }` | `200` |
| `POST` | `/dashboards` | `dashboard:create` + CSRF | `{ name, description?, isShared?, isPinned?, widgets? }` | `DashboardDto` | `201` |
| `PATCH` | `/dashboards/:dashboardId` | `dashboard:view` + (creator or `dashboard:manage`) + CSRF | `{ name?, description?, isShared?, isPinned? }` | `DashboardDto` | `200` |
| `DELETE` | `/dashboards/:dashboardId` | `dashboard:view` + (creator or `dashboard:manage`) + CSRF | — | `{ id }` | `200` |
| `POST` | `/dashboards/:dashboardId/widgets` | `dashboard:view` + (creator or `dashboard:manage`) + CSRF | `{ title, type, layout?, config? }` | `DashboardDto` | `201` |
| `PATCH` | `/dashboards/:dashboardId/widgets/:widgetId` | `dashboard:view` + (creator or `dashboard:manage`) + CSRF | `{ title?, type?, layout?, config? }` | `DashboardDto` | `200` |
| `DELETE` | `/dashboards/:dashboardId/widgets/:widgetId` | `dashboard:view` + (creator or `dashboard:manage`) + CSRF | — | `DashboardDto` | `200` |
| `GET` | `/documents` | `doc:view` | Query: `spaceId?, parentDocId?, isPinned?, isPublished?, search?` | `DocumentDto[]` | `200` |
| `POST` | `/documents` | `doc:create` + CSRF | `{ spaceId?, parentDocId?, title, excerpt?, content?, icon?, tags?, collaboratorIds?, isPinned?, isPublished? }` | `DocumentDto` | `201` |
| `GET` | `/documents/:docId` | `doc:view` | — | `DocumentDto` | `200` |
| `PATCH` | `/documents/:docId` | `doc:edit` + CSRF | Partial document update | `DocumentDto` | `200` |
| `DELETE` | `/documents/:docId` | `doc:edit` + CSRF | — | `{ id }` | `200` |
| `GET` | `/documents/:docId/versions` | `doc:view` | — | `{ versions }` | `200` |
| `POST` | `/documents/:docId/versions/:versionId/restore` | `doc:edit` + CSRF | — | `DocumentDto` | `200` |
| `GET` / `POST` / `PATCH` / `DELETE` | `/documents/:docId/comments...` | `doc:view` / `comment:create` + CSRF | `{ body, quote?, mentions? }` / `{ body?, resolved? }` | `{ comments }` / `{ comment }` | `200`/`201` |
| `POST` / `GET` | `/documents/:docId/media...` | `doc:edit` / `doc:view` | Multipart `file` (`PNG`/`JPEG`/`WebP`) | `{ media }` / Binary inline stream | `201`/`200` |
| `GET` | `/goals` | `goal:view` | Query: `spaceId?, status?, visibility?, ownerId?, teamId?, isArchived?` | `GoalDto[]` | `200` |
| `GET` | `/goals/:goalId` | `goal:view` | — | `GoalDto` | `200` |
| `POST` | `/goals` | `goal:manage` + CSRF | `{ spaceId?, title, description?, status?, visibility?, progressPercent?, ownerId?, memberIds?, teamId?, startDate?, dueDate, keyResults?, linkedTaskIds? }` | `GoalDto` | `201` |
| `PATCH` | `/goals/:goalId` | `goal:manage` + CSRF | Partial goal update | `GoalDto` | `200` |
| `POST` | `/goals/:goalId/targets/:targetId/progress` | `goal:view` (+ owner/assignee/manager) + CSRF | `{ currentValue, note? }` | `GoalDto` | `200` |
| `GET` | `/goals/:goalId/history` | `goal:view` | — | `{ history }` | `200` |
| `DELETE` | `/goals/:goalId` | `goal:manage` + CSRF | — | `{ id }` | `200` |
| `GET` | `/forms` | `form:view` | Query: `spaceId?, isActive?, isArchived?` | `FormDto[]` | `200` |
| `POST` | `/forms` | `form:manage` + CSRF | `{ spaceId, targetListId, title, description?, publicSlug?, isActive?, isPublished?, autoCreateTask?, confirmationMessage?, accentColor?, fields? }` | `FormDto` | `201` |
| `PATCH` | `/forms/:formId` | `form:manage` + CSRF | Partial form update | `FormDto` | `200` |
| `DELETE` | `/forms/:formId` | `form:manage` + CSRF | — | `{ id }` | `200` |
| `GET` | `/forms/:formId/submissions` | `form:view` | Query: `page?, limit?, search?, hasTask?` | `FormSubmissionDto[]` (`meta`) | `200` |
| `GET` | `/forms/:formId/submissions/export` | `form:view` | — | CSV download stream | `200` |
| `POST` | `/forms/:formId/submissions/:submissionId/convert-task` | `form:manage` + CSRF | — | `{ submission, task }` | `201` |
| `POST` / `GET` | `/forms/:formId/uploads...` | `form:view \| task:create` / `form:view` | Multipart `file` | `{ upload }` / Binary download stream | `201`/`200` |
| `POST` | `/forms/:formId/submit` | `form:view \| task:create` + CSRF | `{ submitterName?, submitterEmail?, answers }` | `{ submission, task }` | `201` |
| `GET` | `/public/forms/:slugOrId` | Public (`publicFormRateLimiter`) | — | `{ form }` (`PublicFormDto`) | `200` |
| `POST` | `/public/forms/:slugOrId/uploads` | Public (`publicFormRateLimiter` + `uploadRateLimiter`, unauth CSRF-exempt) | Multipart `file` | `{ upload }` | `201` |
| `POST` | `/public/forms/:slugOrId/submit` | Public (`publicFormRateLimiter`, unauth CSRF-exempt) | `{ submitterName?, submitterEmail?, answers }` | `{ submissionId, confirmationMessage, taskKey? }` | `201` |
| `GET` / `POST` / `GET :id` / `PATCH` / `DELETE` | `/whiteboards...` | `doc:view` / `doc:create` / `doc:edit` + CSRF | Whiteboard CRUD + private ACL | `WhiteboardDto[]` / `{ whiteboard, objects, comments }` | `200`/`201` |
| `PUT` | `/whiteboards/:boardId/objects/batch` | `doc:edit` + CSRF | `{ upsertObjects, deleteClientIds }` | `{ whiteboard, objects }` | `200` |
| `GET` / `POST` / `POST restore` | `/whiteboards/:boardId/snapshots...` | `doc:view` / `doc:edit` + CSRF | Named snapshots & transactional restore | `{ snapshots }` / `{ snapshot }` / `{ whiteboard, objects }` | `200`/`201` |
| `GET` / `POST` / `PATCH` / `DELETE` | `/whiteboards/:boardId/comments...` | `doc:view` / `comment:create` + CSRF | Spatial canvas comments | `{ comments }` / `{ comment }` | `200`/`201` |
| `GET` | `/search` | `workspace:view` (+ per-entity ACLs & `doc:view`) | Query: `q?, types?` (`TASK\|SPACE\|FOLDER\|LIST\|DOC\|WHITEBOARD\|MEMBER`), `page?` (`1..100`), `limit?` (`1..50`) | `{ query, tasks, spaces, folders, lists, docs, whiteboards, members, items, counts, total }` (`meta`) | `200` |
| `GET` | `/chat/rooms` | `workspace:view` | — | `{ rooms }` | `200` |
| `POST` | `/chat/rooms/direct` | `workspace:view` + CSRF | `{ targetUserId }` | `{ room }` | `201` |
| `GET` | `/chat/rooms/:roomId/messages` | `workspace:view` | Query: `limit?` (1..200) | `{ messages }` | `200` |
| `POST` | `/chat/rooms/:roomId/messages` | `workspace:view` + CSRF | `{ content }` | `{ message, room }` | `201` |
| `GET` | `/automations/catalog` | `workspace:manage` | — | `{ rules }` (read-only list of code-defined backend rules) | `200` |
| `GET` | `/automations/executions` | `workspace:manage` | Query: `page?, limit?, status?, ruleId?` | `{ executions }` (`meta`, read-only audit log) | `200` |
