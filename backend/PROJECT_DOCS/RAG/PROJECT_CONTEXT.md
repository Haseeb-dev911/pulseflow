# PulseFlow Project Context for AI & RAG

## 1. What PulseFlow Is

PulseFlow is a multi-tenant, ClickUp-inspired project and work management SaaS platform built with a **Next.js (App Router) + React + TypeScript + Tailwind/shadcn** frontend (`frontend/`) and a **modular-monolith Node.js + Express 5 + MongoDB (Mongoose) + Socket.IO** backend (`backend/`).

Every workspace acts as an isolated tenant containing a structured hierarchy (`Workspace -> Space -> Folder -> List -> Task -> Subtask`), knowledge/collaboration modules (`Docs`, `Goals`, `Forms`, `Whiteboards`, `Chat`, `Comments`), and operational workflows (`Custom Statuses`, `Custom Fields`, `Time Tracking`, `Dashboards`, `Recurring Tasks`, `Templates`, `Backend-Driven Automations`, and `Global Search`).

---

## 2. Implemented PulseFlow Modules (`backend/src/modules/`)

The backend already implements 29 domain modules mounted under `/api/v1` in `backend/src/modules/index.ts`:

| Domain Area | Implemented Modules | Purpose in PulseFlow |
|---|---|---|
| **Identity & Access** | `auth`, `users`, `workspaces`, `memberships`, `member-tags`, `invitations`, `teams` | Cookie-based JWT auth, email verification, workspace tenancy, 5 RBAC roles (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) with 37 granular permissions, custom tags, per-member grant/deny overrides, and teams |
| **Work Hierarchy** | `spaces`, `folders`, `lists`, `custom-statuses`, `custom-fields` | Public and private Spaces (`isPrivate`, `memberIds`), Folders, Lists, workflow statuses, and workspace custom fields |
| **Task Execution** | `tasks`, `subtasks`, `comments`, `attachments`, `time-tracking`, `recurring-tasks`, `templates` | Tasks (`key`, `title`, `description`, `priority`, `tags`, `assignees`, `checklists`, dependencies), nested subtasks, task comments with `@mentions`, file uploads (local/Cloudinary), live timers & worklogs, recurring series, and task/project templates |
| **Knowledge & Planning** | `documents`, `goals`, `forms`, `whiteboards`, `dashboards` | Rich-text Docs with version history & threaded comments, OKR Goals with Key Results & linked tasks, public/internal Forms & submissions, collaborative Whiteboards, and KPI Dashboards |
| **Collaboration & Events** | `chat`, `notifications`, `activity-logs`, `automations`, `search` | 1:1 workspace direct messaging, real-time notifications, workspace audit logs, backend-driven workflow automations via `domainEventBus`, and multi-entity workspace search |

---

## 3. How the AI Chatbot Will Assist Users

Within a workspace (`/workspaces/:workspaceId/...`), authorized members will use the AI assistant to:

1. **Synthesize Workspace Knowledge (RAG / Semantic Search):**
   - Ask natural-language questions over Docs, Task descriptions, Subtasks, Task comments, Doc comments, Goals, and Whiteboards (e.g., *"What decisions did we record in onboarding docs about API timeouts?"*).
   - Summarize context around a specific Space, Goal, or Task with clickable source citations (`docId`, `taskKey`, `goalId`).
2. **Answer Operational Questions Safely (Structured Service Routing — Planned):**
   - Answer counts, filters, deadlines, and workload lookups (e.g., *"Which urgent tasks are assigned to me this week?"* or *"What is the current progress on Q4 Goals?"*) via **authorized PulseFlow services**, not vector similarity guesses.
3. **Explain Workspace Conventions & Processes:**
   - Surface team workflows, templates, form purposes, and project briefs documented inside the user's permitted Spaces and Docs.

---

## 4. What Context the Assistant Must Understand

To answer accurately and safely, the assistant's context layer must understand:

- **Workspace Hierarchy:** A `Task` belongs to a `List`, optional `Folder`, `Space`, and `Workspace`. Private `Space` visibility constrains descendant resources (`Folder`, `List`, and non-assigned `Task`s) as well as optional `spaceId`-scoped `Document` and `Whiteboard` records.
- **Visibility Semantics:**
  - `Space.isPrivate`: restricts access to `Space.memberIds` (or `workspace:manage`).
  - `Document.visibility` (`WORKSPACE` | `PRIVATE`) & `Whiteboard.visibility` (`WORKSPACE` | `PRIVATE`): restricts private items to `authorId`, `collaboratorIds`, or `workspace:manage`.
  - `Goal.visibility` (`WORKSPACE` | `TEAM` | `PRIVATE`): restricts visibility by team membership, `ownerId`/`memberIds`, or workspace rules.
- **Archival Lifecycle:** `Workspace`, `Space`, `Folder`, `List`, `Task`, `Document`, `Goal`, `Form`, and `Whiteboard` carry `isArchived`. Archived entities must be excluded from standard RAG retrieval unless an authorized archive search is explicitly added later.
- **Tenant Identity:** The assistant operates strictly inside the active workspace context (`req.workspace.id`) for the authenticated user (`req.user.id`) and their `req.membership`.
