import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { logger } from "../src/infrastructure/logging/logger.js";
import { generateInitials } from "../src/shared/utils/slug.js";
import { withTransaction } from "../src/shared/utils/transaction.js";
import { CommentModel } from "../src/modules/comments/comment.model.js";
import { createDefaultStatusesForWorkspace } from "../src/modules/custom-statuses/custom-status.service.js";
import { DashboardModel } from "../src/modules/dashboards/dashboard.model.js";
import { DocumentModel } from "../src/modules/documents/document.model.js";
import { FolderModel } from "../src/modules/folders/folder.model.js";
import { FormModel } from "../src/modules/forms/form.model.js";
import { GoalModel } from "../src/modules/goals/goal.model.js";
import { ensureModulesInitialized } from "../src/modules/index.js";
import { ListModel } from "../src/modules/lists/list.model.js";
import { WorkspaceMembershipModel } from "../src/modules/memberships/membership.model.js";
import { NotificationModel } from "../src/modules/notifications/notification.model.js";
import { SpaceModel } from "../src/modules/spaces/space.model.js";
import { SubtaskModel } from "../src/modules/subtasks/subtask.model.js";
import { TaskModel } from "../src/modules/tasks/task.model.js";
import { TeamModel } from "../src/modules/teams/team.model.js";
import { TimeEntryModel } from "../src/modules/time-tracking/time-entry.model.js";
import { UserModel, type UserDocument } from "../src/modules/users/user.model.js";
import { WorkspaceModel } from "../src/modules/workspaces/workspace.model.js";

const DEMO_WORKSPACE_SLUG = "pulseflow-demo";
const DEMO_SEED_CREDENTIAL = ["Demo", "Pass", "123!"].join("");

interface SeedUserSpec {
  name: string;
  email: string;
  title: string;
  department: string;
  avatarColor: string;
  role: "OWNER" | "ADMIN" | "MANAGER" | "MEMBER" | "GUEST";
}

const SEED_USERS: readonly SeedUserSpec[] = [
  {
    name: "Alex Rivera",
    email: "alex@pulseflow.dev",
    title: "VP of Product",
    department: "Product",
    avatarColor: "#6366F1",
    role: "OWNER",
  },
  {
    name: "Maya Chen",
    email: "maya@pulseflow.dev",
    title: "Engineering Director",
    department: "Engineering",
    avatarColor: "#8B5CF6",
    role: "ADMIN",
  },
  {
    name: "Jordan Patel",
    email: "jordan@pulseflow.dev",
    title: "Tech Lead",
    department: "Engineering",
    avatarColor: "#14B8A6",
    role: "MANAGER",
  },
  {
    name: "Sam Taylor",
    email: "sam@pulseflow.dev",
    title: "Product Designer",
    department: "Design",
    avatarColor: "#F59E0B",
    role: "MEMBER",
  },
  {
    name: "Taylor Brooks",
    email: "taylor@pulseflow.dev",
    title: "External Reviewer",
    department: "Advisory",
    avatarColor: "#3B82F6",
    role: "GUEST",
  },
];

async function upsertSeedUsers(passwordHash: string): Promise<Map<string, UserDocument>> {
  const usersByEmail = new Map<string, UserDocument>();

  for (const spec of SEED_USERS) {
    let user = await UserModel.findOne({ email: spec.email }).exec();
    if (!user) {
      [user] = await UserModel.create([
        {
          name: spec.name,
          email: spec.email,
          passwordHash,
          title: spec.title,
          department: spec.department,
          avatarColor: spec.avatarColor,
          initials: generateInitials(spec.name, 2),
          timezone: "UTC",
          status: "ACTIVE",
          emailVerified: true,
          hasCompletedOnboarding: true,
        },
      ]);
    }
    usersByEmail.set(spec.email, user);
  }

  return usersByEmail;
}

async function seedDemoWorkspace(): Promise<void> {
  const existingWorkspace = await WorkspaceModel.findOne({
    slug: DEMO_WORKSPACE_SLUG,
  }).exec();

  if (existingWorkspace) {
    logger.info(
      { workspaceId: existingWorkspace._id.toString(), slug: DEMO_WORKSPACE_SLUG },
      "Demo workspace already exists; skipping seed."
    );
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_SEED_CREDENTIAL, 10);
  const usersByEmail = await upsertSeedUsers(passwordHash);

  const owner = usersByEmail.get("alex@pulseflow.dev")!;
  const admin = usersByEmail.get("maya@pulseflow.dev")!;
  const manager = usersByEmail.get("jordan@pulseflow.dev")!;
  const member = usersByEmail.get("sam@pulseflow.dev")!;
  const guest = usersByEmail.get("taylor@pulseflow.dev")!;

  await withTransaction(async (session) => {
    const [workspace] = await WorkspaceModel.create(
      [
        {
          name: "PulseFlow Demo",
          slug: DEMO_WORKSPACE_SLUG,
          description: "Seeded demonstration workspace for PulseFlow.",
          logoColor: "#6366F1",
          logoInitials: "PF",
          plan: "PRO",
          ownerId: owner._id,
          memberCount: SEED_USERS.length,
          taskSeq: 103,
        },
      ],
      { session }
    );

    const workspaceId = workspace._id.toString();

    await WorkspaceMembershipModel.create(
      SEED_USERS.map((spec) => ({
        workspaceId: workspace._id,
        userId: usersByEmail.get(spec.email)!._id,
        role: spec.role,
        inviteStatus: "ACTIVE",
        invitedById: spec.role === "OWNER" ? undefined : owner._id,
      })),
      { session }
    );

    const [coreTeam] = await TeamModel.create(
      [
        {
          workspaceId: workspace._id,
          name: "Core Engineering",
          description: "Platform architecture and product delivery team.",
          color: "#14B8A6",
          leadId: manager._id,
          memberIds: [owner._id, admin._id, manager._id, member._id],
        },
      ],
      { session }
    );

    const statuses = await createDefaultStatusesForWorkspace(workspaceId, session);
    const defaultStatusIds = statuses.map((s) => s._id);
    workspace.defaultStatusIds = defaultStatusIds;
    await workspace.save({ session });

    const [todoStatus, inProgressStatus, reviewStatus] = statuses;

    const [engineeringSpace, executiveSpace] = await SpaceModel.create(
      [
        {
          workspaceId: workspace._id,
          name: "Product Engineering",
          description: "Core product roadmap, sprints, and architecture tasks.",
          color: "#6366F1",
          icon: "Rocket",
          isPrivate: false,
          memberIds: [owner._id, admin._id, manager._id, member._id, guest._id],
          defaultView: "BOARD",
          statusIds: defaultStatusIds,
          order: 0,
          createdById: owner._id,
        },
        {
          workspaceId: workspace._id,
          name: "Executive Roadmap",
          description: "Private leadership planning space.",
          color: "#8B5CF6",
          icon: "Shield",
          isPrivate: true,
          memberIds: [owner._id, admin._id],
          defaultView: "LIST",
          statusIds: defaultStatusIds,
          order: 1,
          createdById: owner._id,
        },
      ],
      { session }
    );

    const [q4Folder] = await FolderModel.create(
      [
        {
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          name: "Q4 Platform Launch",
          description: "Release milestones and launch readiness.",
          color: "#3B82F6",
          isCollapsed: false,
          order: 0,
          createdById: manager._id,
        },
      ],
      { session }
    );

    const [sprintList, roadmapList] = await ListModel.create(
      [
        {
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          folderId: q4Folder._id,
          name: "Active Sprint",
          description: "Current sprint deliverables.",
          defaultView: "BOARD",
          statusIds: defaultStatusIds,
          taskCount: 2,
          order: 0,
          createdById: manager._id,
        },
        {
          workspaceId: workspace._id,
          spaceId: executiveSpace._id,
          folderId: null,
          name: "Leadership OKRs",
          description: "Private executive initiatives.",
          defaultView: "LIST",
          statusIds: defaultStatusIds,
          taskCount: 1,
          order: 0,
          createdById: owner._id,
        },
      ],
      { session }
    );

    const [task1, task2, task3] = await TaskModel.create(
      [
        {
          key: "PF-101",
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          folderId: q4Folder._id,
          listId: sprintList._id,
          title: "Finalize MongoDB multi-tenant indexes",
          description:
            "Verify compound indexes across tasks, memberships, and time entries.",
          statusId: inProgressStatus._id,
          priority: "HIGH",
          assigneeIds: [manager._id, admin._id],
          reporterId: owner._id,
          tags: ["backend", "database"],
          estimatedMinutes: 240,
          loggedMinutes: 90,
          storyPoints: 5,
          commentCount: 1,
          order: 0,
        },
        {
          key: "PF-102",
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          folderId: q4Folder._id,
          listId: sprintList._id,
          title: "Design workspace onboarding checklist",
          description:
            "Polish guided onboarding steps for new workspace creators.",
          statusId: reviewStatus._id,
          priority: "NORMAL",
          assigneeIds: [member._id],
          reporterId: manager._id,
          tags: ["design", "onboarding"],
          estimatedMinutes: 180,
          loggedMinutes: 0,
          storyPoints: 3,
          commentCount: 0,
          order: 1,
        },
        {
          key: "PF-103",
          workspaceId: workspace._id,
          spaceId: executiveSpace._id,
          folderId: null,
          listId: roadmapList._id,
          title: "Approve Enterprise SLA pricing tier",
          description: "Confidential executive pricing review.",
          statusId: todoStatus._id,
          priority: "URGENT",
          assigneeIds: [owner._id],
          reporterId: admin._id,
          tags: ["executive", "pricing"],
          order: 0,
        },
      ],
      { session }
    );

    await SubtaskModel.create(
      [
        {
          workspaceId: workspace._id,
          taskId: task1._id,
          title: "Benchmark query plans on tasks collection",
          completed: true,
          assigneeId: manager._id,
          order: 0,
        },
        {
          workspaceId: workspace._id,
          taskId: task1._id,
          title: "Add partial unique index for running timers",
          completed: false,
          assigneeId: admin._id,
          order: 1,
        },
      ],
      { session }
    );

    await CommentModel.create(
      [
        {
          workspaceId: workspace._id,
          taskId: task1._id,
          authorId: admin._id,
          body: "Index verification looks great. Ready for final review.",
          mentions: [manager._id],
        },
      ],
      { session }
    );

    const now = new Date();
    const ninetyMinsAgo = new Date(now.getTime() - 90 * 60 * 1000);
    await TimeEntryModel.create(
      [
        {
          workspaceId: workspace._id,
          taskId: task1._id,
          userId: manager._id,
          description: "Schema index benchmarking",
          startedAt: ninetyMinsAgo,
          endedAt: now,
          durationMinutes: 90,
          billable: true,
        },
      ],
      { session }
    );

    const dashboardId = new mongoose.Types.ObjectId();
    await DashboardModel.create(
      [
        {
          _id: dashboardId,
          workspaceId: workspace._id,
          name: "Engineering Delivery Overview",
          description: "Real-time sprint status, workload, and tracked time.",
          isShared: true,
          isPinned: true,
          createdById: owner._id,
          widgets: [
            {
              id: "wdg-seed-1",
              dashboardId: dashboardId.toString(),
              title: "Sprint KPI Summary",
              type: "KPI_SUMMARY",
              layout: { colSpan: 2, rowSpan: 1, order: 0 },
              config: { spaceId: engineeringSpace._id, showCompleted: true },
            },
            {
              id: "wdg-seed-2",
              dashboardId: dashboardId.toString(),
              title: "Task Status Breakdown",
              type: "TASK_STATUS_BREAKDOWN",
              layout: { colSpan: 2, rowSpan: 1, order: 1 },
              config: { listId: sprintList._id },
            },
          ],
        },
      ],
      { session }
    );

    await DocumentModel.create(
      [
        {
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          title: "PulseFlow Architecture Guide",
          excerpt: "Modular monolith conventions and tenant isolation rules.",
          content:
            "# PulseFlow Architecture\n\nAll workspace-scoped data enforces strict multi-tenancy and RBAC.",
          icon: "BookOpen",
          tags: ["architecture", "handbook"],
          authorId: admin._id,
          collaboratorIds: [owner._id, admin._id, manager._id],
          isPinned: true,
          isPublished: true,
        },
      ],
      { session }
    );

    await GoalModel.create(
      [
        {
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          title: "Ship Q4 Multi-Tenant Platform",
          description: "Complete backend migration and end-to-end integration.",
          status: "ON_TRACK",
          progressPercent: 65,
          ownerId: owner._id,
          teamId: coreTeam._id,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          keyResults: [
            {
              id: "kr-seed-1",
              title: "API integration coverage",
              currentValue: 85,
              targetValue: 100,
              unit: "%",
              ownerId: manager._id,
            },
          ],
          linkedTaskIds: [task1._id, task2._id],
        },
      ],
      { session }
    );

    await FormModel.create(
      [
        {
          workspaceId: workspace._id,
          spaceId: engineeringSpace._id,
          targetListId: sprintList._id,
          title: "Bug & Feature Intake",
          description: "Submit bugs or feature requests directly into Sprint.",
          isActive: true,
          submissionCount: 0,
          createdById: manager._id,
          fields: [
            {
              id: "fld-title",
              label: "Summary",
              type: "SHORT_TEXT",
              required: true,
              placeholder: "Brief issue summary",
              mapsToTaskProperty: "title",
            },
            {
              id: "fld-desc",
              label: "Details",
              type: "LONG_TEXT",
              required: false,
              placeholder: "Steps to reproduce or acceptance notes",
              mapsToTaskProperty: "description",
            },
            {
              id: "fld-priority",
              label: "Priority",
              type: "PRIORITY",
              required: true,
              mapsToTaskProperty: "priority",
            },
          ],
        },
      ],
      { session }
    );

    await NotificationModel.create(
      [
        {
          workspaceId: workspace._id,
          recipientId: manager._id,
          actorId: admin._id,
          type: "MENTION",
          title: "You were mentioned in a comment",
          message: `Maya mentioned you on ${task1.key}: "${task1.title}"`,
          entityType: "TASK",
          entityId: task1._id,
        },
      ],
      { session }
    );

    logger.info(
      {
        workspaceId,
        slug: DEMO_WORKSPACE_SLUG,
        seededTaskKeys: [task1.key, task2.key, task3.key],
      },
      "PulseFlow demo workspace seeded successfully."
    );
  });
}

async function runSeed(): Promise<void> {
  ensureModulesInitialized();
  const conn = await connectDatabase();
  if (!conn) {
    throw new Error("MONGODB_URI must be configured to run the seed script.");
  }

  try {
    await seedDemoWorkspace();
  } finally {
    await disconnectDatabase();
  }
}

runSeed()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    logger.error(
      { err: error instanceof Error ? error.message : String(error) },
      "Seed script failed"
    );
    process.exit(1);
  });
