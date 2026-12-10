# Project Overview — PulseFlow

## 1. Vision & Product Goal

**PulseFlow** is a hierarchical project, sprint, task, and time-management SaaS platform modeled after ClickUp's workspace hierarchy and multi-view productivity engine, paired with strict **Role-Based Access Control (RBAC)**.

It enables organizations to structure departments, client projects, and sprints cleanly while giving each role—from **Workspace Owner** to **Developer/Member** and **Guest**—focused dashboards, permissions, and execution workflows.

---

## 2. Relationship to Legacy Prototype

The parent repository (`e:\Arzen\Clickup\`) contains the Phase 1 static HTML/CSS/Tailwind UI prototype (`index.html`, `app.html`, `login.html`, `about.html`, `contact.html`, `404.html`) and the initial functional specification ([`PROJECT_PROPOSAL.md`](../PROJECT_PROPOSAL.md)).

- **Legacy static files** in the root directory remain untouched as visual/functional reference.
- **`pulseflow-web/`** is the active, production-structured **Next.js App Router + TypeScript** application being built in incremental milestones.

---

## 3. Core 6-Level Platform Hierarchy

Every work item in PulseFlow belongs to a structured hierarchy:

```text
Workspace (Organization / Tenant)
 └── Space (Department or Product Line, e.g., Engineering, Design)
      └── Folder (Optional Project / Client / Release grouping)
           └── List (Sprint, Module, or Backlog — Lists can also sit directly under a Space)
                └── Task (Deliverable, Ticket, or Issue)
                     ├── Subtask (Granular assignable child work)
                     └── Checklist (Lightweight binary Definition-of-Done items)
```

---

## 4. Operational Roles & RBAC Model

PulseFlow maps the four operational tiers defined in the proposal (`Owner`, `Admin`, `Team Lead`, `Developer/Employee`) into a unified 5-role TypeScript RBAC system:

| Role Key | Display Title | Primary Scope |
| :--- | :--- | :--- |
| `OWNER` | Project / Workspace Owner | Full workspace, billing, role assignment, cross-space strategy, executive analytics |
| `ADMIN` | Workspace Admin | User invitations/deactivation, custom statuses/fields, operational governance & SLA alerts |
| `MANAGER` | Team Lead (TL) | Sprint planning, task breakdown into subtasks, review queue approvals (`In Review` -> `Done`), team capacity |
| `MEMBER` | Developer / Employee | Assigned task execution, live time tracking, checklists, comments, submitting work for review |
| `GUEST` | External Guest | Scoped read/comment/limited task collaboration on explicitly shared items |

---

## 5. Delivery Roadmap

### Milestone 1: Foundation, Core Data, Auth & App Shell (Current)
- Next.js 16 App Router + Tailwind CSS v4 + `shadcn/ui` foundation (`pulseflow-web/`).
- Typed domain models (20 entities), centralized RBAC permission matrix, mock dataset, and Zustand stores with service abstraction.
- Authentication flows (Login, Signup, Forgot/Reset Password, Verify Email, Invite Acceptance) + dev-only role switcher.
- Workspace onboarding flow & persistent App Shell (Left Navigation Rail, Workspace/Space Sidebar Tree, Top Bar, Theme Toggle, Placeholder Views).

### Phases 2–6: Core Execution & Collaboration (Planned)
- **Workspace Hierarchy CRUD:** Create/edit/archive Spaces, Folders, and Lists.
- **Task Management & Detail Drawer:** Full task editor, subtasks, checklists, dependencies, attachments, comments, `@mentions`, and activity audit log.
- **Core Task Views:** List View (collapsible status groups, inline editing, bulk actions) and Board View (Kanban columns, WIP indicators).
- **My Tasks & Inbox:** Personal command center (*Today*, *Overdue*, *Upcoming*, *LineUp*) and centralized notification feed.
- **Team & RBAC UI:** Member directory, role assignment, team groups, and visual permission controls.

### Phases 7–11: Advanced Views, Knowledge, Analytics & Backend (Planned)
- **Phase 7–8:** Calendar, Timeline/Gantt, Workload capacity views, and Dashboards & Analytics (`Recharts`, `dnd-kit`, `date-fns`).
- **Phase 9–10:** Docs/Wiki (`Tiptap`), Goals (OKRs linked to Lists/Tasks), Forms (intake-to-task), Whiteboards, Live Time Tracking, Global Search (`Ctrl+K`), Quick Create, and Workspace/Profile Settings.
- **Phase 11 (Full-Stack API Integration):** Replace mock services with Node.js REST API + JWT/RBAC middleware + MongoDB (Mongoose ODM) persistence.

---

## 6. Current Scope Boundaries

- **Frontend-first Milestone:** No backend database or real JWT authentication is active yet. Auth state uses a clearly marked dev-only `localStorage` mock session so all UI states and roles can be tested immediately.
- **Service Abstraction:** All data reads/writes go through `src/features/*/services/*` so API integration requires swapping service implementations rather than rewriting UI components.
