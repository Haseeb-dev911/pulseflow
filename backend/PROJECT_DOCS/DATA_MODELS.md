# Data Models & DTO Reference — PulseFlow Backend

This document lists every field, type, constraint, and DTO transformation across all **26 Mongoose models** implemented in `backend/src/modules/`.

**Global Serializer Rules (`src/shared/utils/serializer.ts`):**
- Maps `_id` -> `id` (string).
- Strips `_id`, `__v`, `passwordHash`, `tokenHash`, `otpHash`, `storageKey` (plus per-DTO extra stripped fields noted below).
- Formats all `Date` values to ISO-8601 strings and converts all `ObjectId` fields to strings.

---

## A. Identity & Authentication (4 Models)

### 1. `User` (`users` — `modules/users/user.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `name` | `String`, required, trim, 2..100 | — | |
| `email` | `String`, required, lowercase, trim, unique | — | |
| `passwordHash` | `String`, required, `select: false` | — | Always stripped in DTO |
| `title` | `String`, trim, max 100 | `"Workspace Member"` | |
| `department` | `String`, trim, max 100 | optional | |
| `avatarUrl` | `String`, trim, max 500 | optional | |
| `avatarColor` | `String`, trim, max 20 | `"#6366F1"` | |
| `initials` | `String`, trim, max 3 | `generateInitials(name, 2)` | |
| `timezone` | `String`, trim, max 64 | `"UTC"` | |
| `status` | Enum `["ACTIVE", "INVITED", "SUSPENDED"]` | `"ACTIVE"` | |
| `emailVerified` | `Boolean` | `false` | |
| `hasCompletedOnboarding` | `Boolean` | `false` | |
| `lastActiveAt` | `Date` | `Date.now` | ISO string in DTO |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toUserDto` |

**DTOs:**
- `UserDto` (`toUserDto`): includes `role: "MEMBER"` as a display fallback only (never used for authorization).
- `AuthenticatedUser` (`toAuthenticatedUser`): attached to `req.user` (`id`, `name`, `email`, `title`, `department`, `avatarUrl`, `avatarColor`, `initials`, `timezone`, `status`, `emailVerified`, `hasCompletedOnboarding`).
- `UserSummaryDto` (`toUserSummary`): `{ id, name, email, title, avatarUrl?, avatarColor, initials, status }` embedded on `MemberWithUserDto`.

### 2. `RefreshToken` (`refresh_tokens` — `modules/auth/refresh-token.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `userId` | `ObjectId` ref `User`, required | — |
| `tokenHash` | `String`, required, unique (SHA-256) | — |
| `familyId` | `String`, required (UUIDv4) | — |
| `replacedByTokenHash` | `String` | optional |
| `userAgent` | `String`, max 512 | optional |
| `ipAddress` | `String`, max 128 | optional |
| `expiresAt` | `Date`, required (TTL +30d) | — |
| `revokedAt` | `Date` | optional |
| `createdAt` | `Date` (`timestamps: { createdAt: true, updatedAt: false }`) | auto |

*(Internal model; never serialized to API clients.)*

### 3. `EmailVerificationToken` (`email_verification_tokens` — `modules/auth/email-verification-token.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `userId` | `ObjectId` ref `User`, required | — |
| `email` | `String`, required, lowercase, trim | — |
| `tokenHash` | `String`, required, unique (SHA-256 of link token) | — |
| `otpHash` | `String`, required (SHA-256 of 6-digit OTP) | — |
| `attempts` | `Number`, min 0, max 5 | `0` |
| `expiresAt` | `Date`, required (24h; TTL +24h) | — |
| `consumedAt` | `Date` | optional |
| `createdAt` | `Date` | auto |

### 4. `PasswordResetToken` (`password_reset_tokens` — `modules/auth/password-reset-token.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `userId` | `ObjectId` ref `User`, required | — |
| `tokenHash` | `String`, required, unique (SHA-256) | — |
| `expiresAt` | `Date`, required (30m; TTL +24h) | — |
| `consumedAt` | `Date` | optional |
| `createdAt` | `Date` | auto |

---

## B. Workspace & Collaboration Structure (4 Models)

### 5. `Workspace` (`workspaces` — `modules/workspaces/workspace.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `name` | `String`, required, trim, 2..64 | — | |
| `slug` | `String`, required, lowercase, trim, unique | — | |
| `description` | `String`, trim, max 500 | `""` | |
| `logoColor` | `String`, trim, max 20 | `"#6366F1"` | |
| `logoInitials` | `String`, trim, max 3 | `generateInitials(name, 2)` | |
| `plan` | Enum `["FREE", "PRO", "BUSINESS", "ENTERPRISE"]` | `"FREE"` | |
| `ownerId` | `ObjectId` ref `User`, required | — | |
| `defaultStatusIds` | `[ObjectId]` ref `CustomStatus`, max 25 | `[]` | |
| `memberCount` | `Number`, min 0 | `1` | |
| `taskSeq` | `Number`, min 0 | `100` | Stripped in `toWorkspaceDto`; exposed internally on `WorkspaceContextData` |
| `isArchived` | `Boolean` | `false` | |
| `archivedAt` | `Date` | optional | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | |

### 6. `WorkspaceMembership` (`workspace_memberships` — `modules/memberships/membership.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `userId` | `ObjectId` ref `User`, required | — | |
| `role` | Enum `["OWNER", "ADMIN", "MANAGER", "MEMBER", "GUEST"]`, required | — | |
| `inviteStatus` | Enum `["ACTIVE", "PENDING", "DEACTIVATED"]` | `"ACTIVE"` | |
| `invitedById` | `ObjectId` ref `User` | optional | |
| `joinedAt` | `Date` | `Date.now` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | Both stripped in `toMembershipDto` |

**DTO (`WorkspaceMembershipDto`):** Adds derived `teamIds: string[]` computed from `Team` documents.

### 7. `WorkspaceInvitation` (`workspace_invitations` — `modules/invitations/invitation.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `email` | `String`, required, lowercase, trim | — | |
| `role` | Enum `["ADMIN", "MANAGER", "MEMBER", "GUEST"]`, required | — | `OWNER` forbidden |
| `teamIds` | `[ObjectId]` ref `Team`, max 20 | `[]` | |
| `tokenHash` | `String`, required, unique | — | Stripped in `toInvitationDto` |
| `invitedById` | `ObjectId` ref `User`, required | — | |
| `status` | Enum `["PENDING", "ACCEPTED", "DECLINED", "REVOKED", "EXPIRED"]` | `"PENDING"` | Service normalizes expired `PENDING` -> `"EXPIRED"` in DTO |
| `expiresAt` | `Date`, required | — | 7 days from issue |
| `respondedAt` | `Date` | optional | |
| `acceptedByUserId` | `ObjectId` ref `User` | optional | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | |

### 8. `Team` (`teams` — `modules/teams/team.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `name` | `String`, required, trim, 2..64 | — | Unique per workspace |
| `description` | `String`, trim, max 300 | `""` | |
| `color` | `String`, trim, max 20 | `"#6366F1"` | |
| `leadId` | `ObjectId` ref `User`, required | — | |
| `memberIds` | `[ObjectId]` ref `User`, max 200 | `[]` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toTeamDto` |

---

## C. Hierarchy & Configuration (5 Models)

### 9. `Space` (`spaces` — `modules/spaces/space.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `name` | `String`, required, trim, 2..64 | — | |
| `description` | `String`, trim, max 500 | `""` | |
| `color` | `String`, trim, max 20 | `"#6366F1"` | |
| `icon` | `String`, trim, max 64 | `"Layers"` | |
| `isPrivate` | `Boolean` | `false` | Enforces space-member ACL |
| `memberIds` | `[ObjectId]` ref `User`, max 500 | `[]` | |
| `defaultView` | Enum `["LIST", "BOARD", "CALENDAR", "TIMELINE", "TABLE"]` | `"LIST"` | |
| `statusIds` | `[ObjectId]` ref `CustomStatus`, max 25 | `[]` | |
| `order` | `Number` | `0` | |
| `isArchived` | `Boolean` | `false` | |
| `archivedAt` | `Date` | optional | |
| `createdById` | `ObjectId` ref `User`, required | — | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toSpaceDto` |

### 10. `Folder` (`folders` — `modules/folders/folder.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space`, required | — | |
| `name` | `String`, required, trim, 2..64 | — | |
| `description` | `String`, trim, max 500 | optional | |
| `color` | `String`, trim, max 20 | `"#6366F1"` | |
| `isCollapsed` | `Boolean` | `false` | |
| `order` | `Number` | `0` | |
| `isArchived` | `Boolean` | `false` | |
| `archivedAt` | `Date` | optional | |
| `createdById` | `ObjectId` ref `User`, required | — | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toFolderDto` |

### 11. `List` (`lists` — `modules/lists/list.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space`, required | — | |
| `folderId` | `ObjectId` ref `Folder` | `null` | `null` omitted in `toListDto` |
| `name` | `String`, required, trim, 2..64 | — | |
| `description` | `String`, trim, max 500 | optional | |
| `color` | `String`, trim, max 20 | optional | |
| `defaultView` | Enum `["LIST", "BOARD", "CALENDAR", "TIMELINE", "TABLE"]` | `"LIST"` | |
| `statusIds` | `[ObjectId]` ref `CustomStatus`, max 25 | `[]` | |
| `taskCount` | `Number`, min 0 | `0` | Maintained atomically |
| `order` | `Number` | `0` | |
| `isArchived` | `Boolean` | `false` | |
| `archivedAt` | `Date` | optional | |
| `createdById` | `ObjectId` ref `User`, required | — | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toListDto` |

### 12. `CustomStatus` (`custom_statuses` — `modules/custom-statuses/custom-status.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space` | optional | Undefined = workspace-level |
| `name` | `String`, required, trim, 1..40 | — | |
| `color` | `String`, required, trim, max 20 | — | |
| `category` | Enum `["NOT_STARTED", "ACTIVE", "REVIEW", "DONE", "CLOSED"]`, required | — | |
| `order` | `Number` | `0` | |
| `isDefault` | `Boolean` | `false` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | Both stripped in `toCustomStatusDto` |

### 13. `CustomField` (`custom_fields` — `modules/custom-fields/custom-field.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space` | optional | |
| `name` | `String`, required, trim, 1..64 | — | |
| `type` | Enum `["TEXT", "NUMBER", "DROPDOWN", "DATE", "CHECKBOX", "URL", "CURRENCY"]`, required | — | |
| `description` | `String`, trim, max 500 | optional | |
| `required` | `Boolean` | `false` | |
| `options` | `[{ id, label, color }]` (`_id: false`), max 50 | `[]` | Omitted in DTO when non-`DROPDOWN` & empty |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toCustomFieldDto` |

---

## D. Task Execution & Time Tracking (6 Models)

### 14. `Task` (`tasks` — `modules/tasks/task.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `key` | `String`, required, trim, max 32 | — | e.g., `PF-101` (unique per workspace) |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space`, required | — | |
| `folderId` | `ObjectId` ref `Folder` | `null` | `null` omitted in `toTaskDto` |
| `listId` | `ObjectId` ref `List`, required | — | |
| `title` | `String`, required, trim, 1..200 | — | |
| `description` | `String`, max 20000 | `""` | |
| `statusId` | `ObjectId` ref `CustomStatus`, required | — | |
| `priority` | Enum `["URGENT", "HIGH", "NORMAL", "LOW"]` | `"NORMAL"` | |
| `assigneeIds` | `[ObjectId]` ref `User`, max 25 | `[]` | |
| `reporterId` | `ObjectId` ref `User`, required | — | |
| `tags` | `[String]` (trim, max 50), max 25 | `[]` | |
| `dueDate` | `Date` | `null` | `null` omitted in DTO |
| `startDate` | `Date` | `null` | `null` omitted in DTO |
| `estimatedMinutes` | `Number`, min 0 | `null` | `null` omitted in DTO |
| `loggedMinutes` | `Number`, min 0 | `0` | Server-recomputed from `TimeEntry` |
| `storyPoints` | `Number`, min 0 | `null` | `null` omitted in DTO |
| `commentCount` | `Number`, min 0 | `0` | |
| `attachmentCount` | `Number`, min 0 | `0` | |
| `customFieldValues` | `[{ fieldId: ObjectId, value: Mixed }]` (`_id: false`), max 50 | `[]` | |
| `order` | `Number` | `0` | |
| `isArchived` | `Boolean` | `false` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | |

**DTO Hydration (`toTaskDto`):** Adds `subtasks: SubtaskDto[]` and `dependencyTaskIds: string[]` hydrated from standalone collections.

### 15. `Subtask` (`subtasks` — `modules/subtasks/subtask.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `taskId` | `ObjectId` ref `Task`, required | — | |
| `title` | `String`, required, trim, 1..200 | — | |
| `completed` | `Boolean` | `false` | |
| `assigneeId` | `ObjectId` ref `User` | `null` | `null` omitted in DTO |
| `dueDate` | `Date` | `null` | `null` omitted in DTO |
| `order` | `Number` | `0` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toSubtaskDto` |

### 16. `TaskDependency` (`task_dependencies` — `modules/tasks/task-dependency.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — |
| `taskId` | `ObjectId` ref `Task`, required (blocked task) | — |
| `dependsOnTaskId` | `ObjectId` ref `Task`, required (blocking task) | — |
| `type` | Enum `["BLOCKS"]` | `"BLOCKS"` |
| `createdById` | `ObjectId` ref `User`, required | — |
| `createdAt` | `Date` (`createdAt` only) | auto |

### 17. `Comment` (`comments` — `modules/comments/comment.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `taskId` | `ObjectId` ref `Task`, required | — | |
| `authorId` | `ObjectId` ref `User`, required | — | |
| `body` | `String`, required, trim, 1..10000 | — | |
| `mentions` | `[ObjectId]` ref `User`, max 25 | `[]` | |
| `isEdited` | `Boolean` | `false` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | |

**Hydrated DTO (`HydratedCommentDto`):** Adds `author?: { id, name, initials, avatarColor, avatarUrl? }`, `taskKey?`, `taskTitle?`.

### 18. `Attachment` (`attachments` — `modules/attachments/attachment.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `taskId` | `ObjectId` ref `Task`, required | — | |
| `name` | `String`, required, trim, max 255 | — | Sanitized filename |
| `mimeType` | `String`, required, trim, max 150 | — | |
| `sizeBytes` | `Number`, required, min 1 | — | |
| `storageKey` | `String`, required, `select: false` | — | Always stripped in DTO |
| `storageProvider` | Enum `["LOCAL", "CLOUDINARY"]` | `"LOCAL"` | |
| `url` | `String`, required, trim, max 500 | — | `/api/v1/workspaces/:wsId/attachments/:id/download` |
| `uploadedById` | `ObjectId` ref `User`, required | — | |
| `uploadedAt` | `Date` | `Date.now` | |

### 19. `TimeEntry` (`time_entries` — `modules/time-tracking/time-entry.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `taskId` | `ObjectId` ref `Task`, required | — | |
| `userId` | `ObjectId` ref `User`, required | — | |
| `description` | `String`, trim, max 500 | `""` | |
| `startedAt` | `Date`, required | — | |
| `endedAt` | `Date` | `null` | `null` while timer runs; omitted in DTO if `null` |
| `durationMinutes` | `Number`, min 0 | `0` | Server-computed (`Math.max(1, Math.round(diffMs / 60000))`) |
| `billable` | `Boolean` | `true` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toTimeEntryDto` |

---

## E. Engagement, Audit & Analytics (7 Models)

### 20. `ActivityLog` (`activity_logs` — `modules/activity-logs/activity-log.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — |
| `actorId` | `ObjectId` ref `User`, required | — |
| `action` | `String`, required, trim, max 100 | — |
| `entityType` | Enum (18 entity types: `WORKSPACE`, `MEMBER`, `INVITATION`, `TEAM`, `SPACE`, `FOLDER`, `LIST`, `TASK`, `SUBTASK`, `COMMENT`, `ATTACHMENT`, `TIME_ENTRY`, `STATUS`, `CUSTOM_FIELD`, `DASHBOARD`, `DOC`, `GOAL`, `FORM`), required | — |
| `entityId` | `ObjectId`, required | — |
| `summary` | `String`, required, trim, max 300 | — |
| `metadata` | `Mixed` | optional |
| `createdAt` | `Date`, `immutable: true` | `Date.now` |

### 21. `Notification` (`notifications` — `modules/notifications/notification.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `recipientId` | `ObjectId` ref `User`, required | — | |
| `actorId` | `ObjectId` ref `User`, required | — | |
| `type` | Enum `["TASK_ASSIGNED", "TASK_COMMENT", "TASK_STATUS_CHANGED", "MENTION", "DUE_SOON", "WORKSPACE_INVITE", "GOAL_UPDATE"]`, required | — | |
| `title` | `String`, required, trim, max 200 | — | |
| `message` | `String`, required, trim, max 1000 | — | |
| `entityType` | Enum `["TASK", "DOC", "GOAL", "WORKSPACE"]`, required | — | |
| `entityId` | `ObjectId`, required | — | |
| `metadata` | `Mixed` | optional | |
| `isRead` | `Boolean` | `false` | |
| `isArchived` | `Boolean` | `false` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | `updatedAt` stripped in `toNotificationDto` |

### 22. `Document` (`documents` — `modules/documents/document.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space` | `null` | `null` omitted in DTO |
| `parentDocId` | `ObjectId` ref `Document` | `null` | `null` omitted in DTO |
| `title` | `String`, required, trim, 1..150 | — | |
| `excerpt` | `String`, trim, max 400 | `""` | |
| `content` | `String`, max 100000 | `""` | |
| `icon` | `String`, trim, max 64 | `"FileText"` | |
| `tags` | `[String]` (trim, max 50), max 20 | `[]` | |
| `authorId` | `ObjectId` ref `User`, required | — | |
| `collaboratorIds` | `[ObjectId]` ref `User`, max 100 | `[]` | |
| `isPinned` | `Boolean` | `false` | |
| `isPublished` | `Boolean` | `true` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | |

### 23. `Goal` (`goals` — `modules/goals/goal.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `spaceId` | `ObjectId` ref `Space` | `null` | `null` omitted in DTO |
| `title` | `String`, required, trim, 2..150 | — | |
| `description` | `String`, trim, max 1000 | `""` | |
| `status` | Enum `["ON_TRACK", "AT_RISK", "OFF_TRACK", "COMPLETED"]` | `"ON_TRACK"` | |
| `progressPercent` | `Number`, min 0, max 100 | `0` | |
| `ownerId` | `ObjectId` ref `User`, required | — | |
| `teamId` | `ObjectId` ref `Team` | `null` | `null` omitted in DTO |
| `dueDate` | `Date`, required | — | |
| `keyResults` | `[{ id, title, currentValue, targetValue, unit, ownerId }]` (`_id: false`), max 20 | `[]` | |
| `linkedTaskIds` | `[ObjectId]` ref `Task`, max 50 | `[]` | |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto | |

### 24. `Form` (`forms` — `modules/forms/form.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — |
| `spaceId` | `ObjectId` ref `Space`, required | — |
| `targetListId` | `ObjectId` ref `List`, required | — |
| `title` | `String`, required, trim, 2..150 | — |
| `description` | `String`, trim, max 1000 | `""` |
| `isActive` | `Boolean` | `true` |
| `submissionCount` | `Number`, min 0 | `0` |
| `fields` | `[{ id, label, type, required, placeholder?, options?, mapsToTaskProperty? }]` (`_id: false`), max 50 | `[]` |
| `createdById` | `ObjectId` ref `User`, required | — |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto |

### 25. `FormSubmission` (`form_submissions` — `modules/forms/form-submission.model.ts`)
| Field | Schema Type / Constraints | Default | Notes / DTO |
| :--- | :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — | |
| `formId` | `ObjectId` ref `Form`, required | — | |
| `submittedById` | `ObjectId` ref `User` | `null` | `null` omitted in DTO |
| `answers` | `[{ fieldId, label, value: Mixed }]` (`_id: false`), max 50 | `[]` | |
| `createdTaskId` | `ObjectId` ref `Task` | `null` | `null` omitted in DTO |
| `createdAt` | `Date` (`createdAt` only) | auto | |

### 26. `Dashboard` (`dashboards` — `modules/dashboards/dashboard.model.ts`)
| Field | Schema Type / Constraints | Default |
| :--- | :--- | :--- |
| `workspaceId` | `ObjectId` ref `Workspace`, required | — |
| `name` | `String`, required, trim, 2..100 | — |
| `description` | `String`, trim, max 500 | `""` |
| `isShared` | `Boolean` | `true` |
| `isPinned` | `Boolean` | `false` |
| `createdById` | `ObjectId` ref `User`, required | — |
| `widgets` | `[{ id, dashboardId, title, type, layout: { colSpan, rowSpan, order }, config: { spaceId?, listId?, dateRangeDays?, showCompleted?, metricLabel? } }]` (`_id: false`), max 30 | `[]` |
| `createdAt`, `updatedAt` | `Date` (timestamps) | auto |
