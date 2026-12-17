import mongoose from "mongoose";
import { CustomStatusModel } from "../../modules/custom-statuses/custom-status.model.js";
import { DocumentModel } from "../../modules/documents/document.model.js";
import { GoalModel } from "../../modules/goals/goal.model.js";
import { ListModel } from "../../modules/lists/list.model.js";
import { SpaceModel } from "../../modules/spaces/space.model.js";
import { getVisibleSpaceIds } from "../../modules/spaces/space.service.js";
import { TaskDependencyModel } from "../../modules/tasks/task-dependency.model.js";
import { TaskModel } from "../../modules/tasks/task.model.js";
import { TeamModel } from "../../modules/teams/team.model.js";
import { UserModel } from "../../modules/users/user.model.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import type {
  RagAclContext,
  RagCitation,
  WorkspaceWorkloadSummary,
} from "../types/rag.types.js";

export type TaskDueClassification =
  | "DONE"
  | "OVERDUE"
  | "DUE_TODAY"
  | "DUE_THIS_WEEK"
  | "UPCOMING"
  | "NO_DUE_DATE";

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  NORMAL: 2,
  MEDIUM: 2,
  LOW: 1,
};

export function resolveSafeTimezone(timeZone?: string | null): string {
  const candidate = timeZone?.trim();
  if (!candidate) return "UTC";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: candidate });
    return candidate;
  } catch {
    return "UTC";
  }
}

export function formatCalendarDayInTimezone(
  date: Date,
  timeZone: string
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: resolveSafeTimezone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getTaskDueCalendarDay(dueDate: Date, timeZone: string): string {
  const isUtcMidnightDateOnly =
    dueDate.getUTCHours() === 0 &&
    dueDate.getUTCMinutes() === 0 &&
    dueDate.getUTCSeconds() === 0 &&
    dueDate.getUTCMilliseconds() === 0;

  if (isUtcMidnightDateOnly) {
    return dueDate.toISOString().slice(0, 10);
  }
  return formatCalendarDayInTimezone(dueDate, timeZone);
}

export function classifyTaskDueState(
  dueDate: Date | null | undefined,
  isDone: boolean,
  timeZone: string,
  now = new Date()
): TaskDueClassification {
  if (!dueDate) return "NO_DUE_DATE";
  if (isDone) return "DONE";

  const todayDay = formatCalendarDayInTimezone(now, timeZone);
  const dueDay = getTaskDueCalendarDay(new Date(dueDate), timeZone);

  if (dueDay < todayDay) return "OVERDUE";
  if (dueDay === todayDay) return "DUE_TODAY";

  const weekCursor = new Date(`${todayDay}T00:00:00.000Z`);
  weekCursor.setUTCDate(weekCursor.getUTCDate() + 7);
  const weekEndDay = weekCursor.toISOString().slice(0, 10);

  if (dueDay <= weekEndDay) return "DUE_THIS_WEEK";
  return "UPCOMING";
}

export interface StructuredQueryOutput {
  summary: string;
  citations: RagCitation[];
  metrics: {
    myAssignedTotal?: number;
    myPendingCount?: number;
    myInProgressCount?: number;
    myDueTodayCount?: number;
    myOverdueCount?: number;
    myDueThisWeekCount?: number;
    myUrgentCount?: number;
    myBlockedCount?: number;
    accessibleTaskTotal?: number;
    accessibleSpaceCount?: number;
    accessibleGoalCount?: number;
    accessibleDocCount?: number;
    timezone?: string;
  };
}

/**
 * Deterministic, read-only MongoDB query executor for exact operational questions
 * ("how many tasks are assigned to me", "what tasks are overdue", "my pending tasks", etc.).
 *
 * Strictly enforces RBAC (`task:view`, `space:view`, `goal:view`, `doc:view`),
 * workspace isolation, private Space visibility, Goal TEAM/PRIVATE rules, and
 * Document PRIVATE visibility. Gemini never authors or executes Mongo queries directly.
 */
export class RagStructuredQueryService {
  private async resolveUserTimezone(userId: string): Promise<string> {
    const user = await UserModel.findById(userId)
      .select({ timezone: 1 })
      .lean()
      .exec();
    return resolveSafeTimezone(user?.timezone);
  }

  private async getWorkspaceStatusCatalog(
    workspaceObjId: mongoose.Types.ObjectId
  ): Promise<{
    statusById: Map<string, { name: string; category: string }>;
    doneStatusIds: mongoose.Types.ObjectId[];
  }> {
    const statuses = await CustomStatusModel.find({ workspaceId: workspaceObjId })
      .select({ _id: 1, name: 1, category: 1 })
      .lean()
      .exec();

    const statusById = new Map<string, { name: string; category: string }>();
    const doneStatusIds: mongoose.Types.ObjectId[] = [];
    for (const st of statuses) {
      statusById.set(st._id.toString(), {
        name: st.name,
        category: st.category,
      });
      if (st.category === "DONE" || st.category === "CLOSED") {
        doneStatusIds.push(st._id);
      }
    }

    return { statusById, doneStatusIds };
  }

  private async getActiveBlockersMap(
    workspaceObjId: mongoose.Types.ObjectId,
    taskIds: readonly mongoose.Types.ObjectId[],
    doneStatusIdSet: Set<string>
  ): Promise<Map<string, Array<{ id: string; key: string; title: string }>>> {
    const blockerMap = new Map<
      string,
      Array<{ id: string; key: string; title: string }>
    >();
    if (taskIds.length === 0) return blockerMap;

    const deps = await TaskDependencyModel.find({
      workspaceId: workspaceObjId,
      taskId: { $in: [...taskIds] },
      type: "BLOCKS",
    })
      .select({ taskId: 1, dependsOnTaskId: 1 })
      .lean()
      .exec();

    if (deps.length === 0) return blockerMap;

    const blockerIds = Array.from(
      new Set(deps.map((d) => d.dependsOnTaskId.toString()))
    ).map((id) => new mongoose.Types.ObjectId(id));

    const blockers = await TaskModel.find({
      _id: { $in: blockerIds },
      workspaceId: workspaceObjId,
      isArchived: { $ne: true },
    })
      .select({ _id: 1, key: 1, title: 1, statusId: 1 })
      .lean()
      .exec();

    const activeBlockerById = new Map<
      string,
      { id: string; key: string; title: string }
    >();
    for (const b of blockers) {
      if (!doneStatusIdSet.has(b.statusId.toString())) {
        activeBlockerById.set(b._id.toString(), {
          id: b._id.toString(),
          key: b.key,
          title: b.title,
        });
      }
    }

    for (const dep of deps) {
      const blocker = activeBlockerById.get(dep.dependsOnTaskId.toString());
      if (!blocker) continue;
      const targetId = dep.taskId.toString();
      const existing = blockerMap.get(targetId) ?? [];
      existing.push(blocker);
      blockerMap.set(targetId, existing);
    }

    return blockerMap;
  }

  async getUserWorkloadSummary(
    acl: RagAclContext,
    now = new Date()
  ): Promise<WorkspaceWorkloadSummary> {
    const timezone = await this.resolveUserTimezone(acl.userId);
    const canViewTasks = hasPermission(acl, "task:view");
    if (!canViewTasks) {
      return {
        workspaceId: acl.workspaceId,
        timezone,
        dueTodayCount: 0,
        overdueCount: 0,
        pendingCount: 0,
        inProgressCount: 0,
        urgentCount: 0,
        blockedCount: 0,
        canViewTasks: false,
      };
    }

    const workspaceObjId = new mongoose.Types.ObjectId(acl.workspaceId);
    const userObjId = new mongoose.Types.ObjectId(acl.userId);
    const { statusById, doneStatusIds } =
      await this.getWorkspaceStatusCatalog(workspaceObjId);
    const doneStatusIdSet = new Set(doneStatusIds.map((id) => id.toString()));

    const myPendingTasks = await TaskModel.find({
      workspaceId: workspaceObjId,
      isArchived: { $ne: true },
      assigneeIds: userObjId,
      ...(doneStatusIds.length > 0 ? { statusId: { $nin: doneStatusIds } } : {}),
    })
      .select({ _id: 1, statusId: 1, priority: 1, dueDate: 1 })
      .lean()
      .exec();

    const blockersByTask = await this.getActiveBlockersMap(
      workspaceObjId,
      myPendingTasks.map((t) => t._id),
      doneStatusIdSet
    );

    let dueTodayCount = 0;
    let overdueCount = 0;
    let inProgressCount = 0;
    let urgentCount = 0;
    let blockedCount = 0;

    for (const task of myPendingTasks) {
      const dueState = classifyTaskDueState(task.dueDate, false, timezone, now);
      if (dueState === "DUE_TODAY") dueTodayCount += 1;
      if (dueState === "OVERDUE") overdueCount += 1;

      const cat = statusById.get(task.statusId.toString())?.category;
      if (cat === "ACTIVE" || cat === "REVIEW") {
        inProgressCount += 1;
      }
      if (task.priority === "URGENT" || task.priority === "HIGH") {
        urgentCount += 1;
      }
      if ((blockersByTask.get(task._id.toString())?.length ?? 0) > 0) {
        blockedCount += 1;
      }
    }

    return {
      workspaceId: acl.workspaceId,
      timezone,
      dueTodayCount,
      overdueCount,
      pendingCount: myPendingTasks.length,
      inProgressCount,
      urgentCount,
      blockedCount,
      canViewTasks: true,
    };
  }

  async runAuthorizedQueries(
    acl: RagAclContext,
    message: string,
    spaceId?: string
  ): Promise<StructuredQueryOutput> {
    const lower = message.toLowerCase();
    const canManageWorkspace = hasPermission(acl, "workspace:manage");
    const canViewTasks = hasPermission(acl, "task:view");
    const canViewSpaces = hasPermission(acl, "space:view");
    const canViewGoals = hasPermission(acl, "goal:view");
    const canViewDocs = hasPermission(acl, "doc:view");

    const timezone = await this.resolveUserTimezone(acl.userId);
    const visibleSpaceIds = await getVisibleSpaceIds(
      acl.workspaceId,
      acl.userId,
      canManageWorkspace,
      { isArchived: false }
    );

    const workspaceObjId = new mongoose.Types.ObjectId(acl.workspaceId);
    const userObjId = new mongoose.Types.ObjectId(acl.userId);
    const scopedSpaceIds =
      spaceId && visibleSpaceIds.includes(spaceId)
        ? [spaceId]
        : spaceId
          ? []
          : visibleSpaceIds;

    const now = new Date();
    const sections: string[] = [];
    const citations: RagCitation[] = [];
    const metrics: StructuredQueryOutput["metrics"] = { timezone };

    const wantsTaskDetails =
      /\b(task|tasks|todo|to-do|pending|overdue|assigned|due|backlog|sprint|status|work|workload|in progress|working on|blocked|blocker|dependency|dependencies|priority|urgent|prioritize|focus|personal)\b/.test(
        lower
      );
    const wantsProjectDetails =
      /\b(project|projects|space|spaces|list|lists|folder|folders)\b/.test(lower);
    const wantsGoalDetails = /\b(goal|goals|okr|okrs|target|key result)\b/.test(
      lower
    );
    const wantsDocDetails = /\b(doc|docs|document|documents|wiki|note|notes)\b/.test(
      lower
    );

    if (canViewTasks && (wantsTaskDetails || (!wantsProjectDetails && !wantsGoalDetails && !wantsDocDetails))) {
      const { statusById, doneStatusIds } =
        await this.getWorkspaceStatusCatalog(workspaceObjId);
      const doneStatusIdSet = new Set(doneStatusIds.map((id) => id.toString()));

      const activeSpacesFilter =
        scopedSpaceIds.length > 0
          ? {
              $or: [
                { spaceId: { $in: scopedSpaceIds.map((id) => new mongoose.Types.ObjectId(id)) } },
                ...(!spaceId
                  ? [{ assigneeIds: userObjId }, { reporterId: userObjId }]
                  : []),
              ],
            }
          : spaceId
            ? { _id: { $exists: false } }
            : {
                $or: [{ assigneeIds: userObjId }, { reporterId: userObjId }],
              };

      const baseTaskFilter: Record<string, unknown> = {
        workspaceId: workspaceObjId,
        isArchived: { $ne: true },
        ...activeSpacesFilter,
      };

      const myAssignedFilter: Record<string, unknown> = {
        workspaceId: workspaceObjId,
        isArchived: { $ne: true },
        assigneeIds: userObjId,
        ...(spaceId ? { spaceId: new mongoose.Types.ObjectId(spaceId) } : {}),
      };

      const myPendingFilter: Record<string, unknown> = {
        ...myAssignedFilter,
        ...(doneStatusIds.length > 0 ? { statusId: { $nin: doneStatusIds } } : {}),
      };

      const [
        accessibleTaskTotal,
        myAssignedTotal,
        allMyPendingTasks,
        accessiblePendingSample,
      ] = await Promise.all([
        TaskModel.countDocuments(baseTaskFilter).exec(),
        TaskModel.countDocuments(myAssignedFilter).exec(),
        TaskModel.find(myPendingFilter)
          .sort({ dueDate: 1, updatedAt: -1 })
          .select({ _id: 1, key: 1, title: 1, priority: 1, statusId: 1, dueDate: 1, spaceId: 1 })
          .lean()
          .exec(),
        TaskModel.find({
          ...baseTaskFilter,
          ...(doneStatusIds.length > 0 ? { statusId: { $nin: doneStatusIds } } : {}),
        })
          .sort({ dueDate: 1, updatedAt: -1 })
          .limit(12)
          .select({ _id: 1, key: 1, title: 1, priority: 1, statusId: 1, dueDate: 1, spaceId: 1 })
          .lean()
          .exec(),
      ]);

      const sampleTaskIds = Array.from(
        new Set([
          ...allMyPendingTasks.map((t) => t._id.toString()),
          ...accessiblePendingSample.map((t) => t._id.toString()),
        ])
      ).map((id) => new mongoose.Types.ObjectId(id));

      const blockersByTask = await this.getActiveBlockersMap(
        workspaceObjId,
        sampleTaskIds,
        doneStatusIdSet
      );

      let myInProgressCount = 0;
      let myDueTodayCount = 0;
      let myOverdueCount = 0;
      let myDueThisWeekCount = 0;
      let myUrgentCount = 0;
      let myBlockedCount = 0;

      for (const task of allMyPendingTasks) {
        const dueState = classifyTaskDueState(task.dueDate, false, timezone, now);
        if (dueState === "DUE_TODAY") myDueTodayCount += 1;
        if (dueState === "OVERDUE") myOverdueCount += 1;
        if (dueState === "DUE_THIS_WEEK" || dueState === "DUE_TODAY") {
          myDueThisWeekCount += 1;
        }
        const cat = statusById.get(task.statusId.toString())?.category;
        if (cat === "ACTIVE" || cat === "REVIEW") myInProgressCount += 1;
        if (task.priority === "URGENT" || task.priority === "HIGH") {
          myUrgentCount += 1;
        }
        if ((blockersByTask.get(task._id.toString())?.length ?? 0) > 0) {
          myBlockedCount += 1;
        }
      }

      metrics.accessibleTaskTotal = accessibleTaskTotal;
      metrics.myAssignedTotal = myAssignedTotal;
      metrics.myPendingCount = allMyPendingTasks.length;
      metrics.myInProgressCount = myInProgressCount;
      metrics.myDueTodayCount = myDueTodayCount;
      metrics.myOverdueCount = myOverdueCount;
      metrics.myDueThisWeekCount = myDueThisWeekCount;
      metrics.myUrgentCount = myUrgentCount;
      metrics.myBlockedCount = myBlockedCount;

      const wantsHighestPriority = /\b(highest priority|urgent|priority|prioritize|focus|most important)\b/.test(
        lower
      );
      const wantsBlocked = /\b(blocked|blocker|blockers|dependency|dependencies)\b/.test(
        lower
      );

      const prioritizedPersonalTasks = [...allMyPendingTasks].sort((a, b) => {
        if (wantsBlocked) {
          const aBlk = blockersByTask.get(a._id.toString())?.length ?? 0;
          const bBlk = blockersByTask.get(b._id.toString())?.length ?? 0;
          if (bBlk !== aBlk) return bBlk - aBlk;
        }
        if (wantsHighestPriority) {
          const rankDiff =
            (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0);
          if (rankDiff !== 0) return rankDiff;
        }
        const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return aDue - bDue;
      });

      const taskLines: string[] = [
        `User Timezone: ${timezone} (Today: ${formatCalendarDayInTimezone(now, timezone)})`,
        `Accessible Workspace Tasks (total): ${accessibleTaskTotal}`,
        `Personal Assigned Tasks: ${myAssignedTotal} (Pending/Open: ${allMyPendingTasks.length}, Overdue: ${myOverdueCount}, Due Today: ${myDueTodayCount}, In Progress: ${myInProgressCount}, Due This Week: ${myDueThisWeekCount}, High/Urgent: ${myUrgentCount}, Blocked: ${myBlockedCount})`,
      ];

      if (prioritizedPersonalTasks.length > 0) {
        taskLines.push("Personal Pending Tasks (assigned to current user):");
        for (const t of prioritizedPersonalTasks.slice(0, 12)) {
          const statusName = statusById.get(t.statusId.toString())?.name ?? "Unknown";
          const dueState = classifyTaskDueState(t.dueDate, false, timezone, now);
          const dueDay = t.dueDate
            ? getTaskDueCalendarDay(new Date(t.dueDate), timezone)
            : "No due date";
          const stateBadge =
            dueState === "OVERDUE"
              ? " [OVERDUE]"
              : dueState === "DUE_TODAY"
                ? " [DUE TODAY]"
                : dueState === "DUE_THIS_WEEK"
                  ? " [DUE THIS WEEK]"
                  : "";
          const blockers = blockersByTask.get(t._id.toString()) ?? [];
          const blockedText =
            blockers.length > 0
              ? `, Blocked by: ${blockers.map((b) => `${b.key} (${b.title})`).join(", ")}`
              : "";
          taskLines.push(
            `- ${t.key}: ${t.title} [Status: ${statusName}, Priority: ${t.priority}, Due: ${dueDay}${stateBadge}${blockedText}]`
          );
          citations.push({
            index: citations.length + 1,
            sourceType: "TASK",
            sourceId: t._id.toString(),
            title: `${t.key} ${t.title}`,
            snippet: `Status: ${statusName}, Priority: ${t.priority}, Due: ${dueDay}${stateBadge}${blockedText}`,
            score: 1,
            spaceId: t.spaceId.toString(),
            href: `/my-tasks?taskId=${t._id.toString()}`,
          });
        }
      }

      const personalOnly = /\b(my|me|assigned to me|personal)\b/.test(lower) &&
        !/\b(workspace|team|all tasks|everyone)\b/.test(lower);
      if (accessiblePendingSample.length > 0 && (!personalOnly || prioritizedPersonalTasks.length === 0)) {
        const wsSorted = [...accessiblePendingSample].sort((a, b) => {
          if (wantsBlocked) {
            const aBlk = blockersByTask.get(a._id.toString())?.length ?? 0;
            const bBlk = blockersByTask.get(b._id.toString())?.length ?? 0;
            if (bBlk !== aBlk) return bBlk - aBlk;
          }
          if (wantsHighestPriority) {
            const rankDiff =
              (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0);
            if (rankDiff !== 0) return rankDiff;
          }
          return 0;
        });

        taskLines.push("Accessible Workspace Open Tasks (across permitted spaces):");
        for (const t of wsSorted.slice(0, 8)) {
          const statusName = statusById.get(t.statusId.toString())?.name ?? "Unknown";
          const dueState = classifyTaskDueState(t.dueDate, false, timezone, now);
          const dueDay = t.dueDate
            ? getTaskDueCalendarDay(new Date(t.dueDate), timezone)
            : "No due date";
          const blockers = blockersByTask.get(t._id.toString()) ?? [];
          const blockedText =
            blockers.length > 0
              ? `, Blocked by: ${blockers.map((b) => `${b.key} (${b.title})`).join(", ")}`
              : "";
          taskLines.push(
            `- ${t.key}: ${t.title} [Status: ${statusName}, Priority: ${t.priority}, Due: ${dueDay} (${dueState})${blockedText}]`
          );
          if (!citations.some((c) => c.sourceId === t._id.toString())) {
            citations.push({
              index: citations.length + 1,
              sourceType: "TASK",
              sourceId: t._id.toString(),
              title: `${t.key} ${t.title}`,
              snippet: `Status: ${statusName}, Priority: ${t.priority}, Due: ${dueDay}`,
              score: 1,
              spaceId: t.spaceId.toString(),
              href: `/my-tasks?taskId=${t._id.toString()}`,
            });
          }
        }
      }

      sections.push(taskLines.join("\n"));
    } else if (!canViewTasks && wantsTaskDetails) {
      sections.push("Task Access: Caller lacks 'task:view' permission.");
    }

    if (canViewSpaces && wantsProjectDetails) {
      const spaceObjIds = scopedSpaceIds.map((id) => new mongoose.Types.ObjectId(id));
      const [spaces, listCount] = await Promise.all([
        spaceObjIds.length > 0
          ? SpaceModel.find({
              _id: { $in: spaceObjIds },
              workspaceId: workspaceObjId,
              isArchived: { $ne: true },
            })
              .sort({ order: 1 })
              .select({ _id: 1, name: 1, isPrivate: 1 })
              .lean()
              .exec()
          : Promise.resolve([]),
        spaceObjIds.length > 0
          ? ListModel.countDocuments({
              workspaceId: workspaceObjId,
              spaceId: { $in: spaceObjIds },
              isArchived: { $ne: true },
            }).exec()
          : Promise.resolve(0),
      ]);

      metrics.accessibleSpaceCount = spaces.length;
      const spaceLines = [
        `Accessible Active Spaces (Projects): ${spaces.length} (Active Lists across visible spaces: ${listCount})`,
        ...spaces.map(
          (s) => `- ${s.name}${s.isPrivate ? " (Private Space)" : ""}`
        ),
      ];
      for (const s of spaces.slice(0, 6)) {
        citations.push({
          index: citations.length + 1,
          sourceType: "SPACE",
          sourceId: s._id.toString(),
          title: s.name,
          snippet: s.isPrivate ? "Private Space" : "Workspace Space",
          score: 1,
          spaceId: s._id.toString(),
          href: `/spaces`,
        });
      }
      sections.push(spaceLines.join("\n"));
    }

    if (canViewGoals && wantsGoalDetails) {
      const userTeams = await TeamModel.find({
        workspaceId: workspaceObjId,
        $or: [{ leadId: userObjId }, { memberIds: userObjId }],
      })
        .select({ _id: 1 })
        .lean()
        .exec();
      const userTeamIds = userTeams.map((t) => t._id);

      const spaceScopeClause =
        scopedSpaceIds.length > 0
          ? {
              $or: [
                { spaceId: null },
                { spaceId: { $in: scopedSpaceIds.map((id) => new mongoose.Types.ObjectId(id)) } },
              ],
            }
          : { spaceId: null };

      const goalFilter: Record<string, unknown> = {
        workspaceId: workspaceObjId,
        isArchived: { $ne: true },
        ...spaceScopeClause,
      };

      if (!canManageWorkspace) {
        goalFilter.$and = [
          {
            $or: [
              { visibility: "WORKSPACE" },
              {
                visibility: "TEAM",
                $or: [
                  ...(userTeamIds.length > 0
                    ? [{ teamId: { $in: userTeamIds } }]
                    : []),
                  { ownerId: userObjId },
                  { memberIds: userObjId },
                ],
              },
              {
                visibility: "PRIVATE",
                $or: [{ ownerId: userObjId }, { memberIds: userObjId }],
              },
            ],
          },
        ];
      }

      const goals = await GoalModel.find(goalFilter)
        .sort({ dueDate: 1 })
        .limit(10)
        .select({ _id: 1, title: 1, status: 1, progressPercent: 1, dueDate: 1, spaceId: 1 })
        .lean()
        .exec();

      metrics.accessibleGoalCount = goals.length;
      const goalLines = [
        `Accessible Goals Count: ${goals.length}`,
        ...goals.map(
          (g) =>
            `- ${g.title} [${g.status}, ${g.progressPercent}% complete, Due ${new Date(g.dueDate).toISOString().slice(0, 10)}]`
        ),
      ];
      for (const g of goals.slice(0, 5)) {
        citations.push({
          index: citations.length + 1,
          sourceType: "GOAL",
          sourceId: g._id.toString(),
          title: g.title,
          snippet: `${g.status} • ${g.progressPercent}%`,
          score: 1,
          spaceId: g.spaceId?.toString(),
          href: `/goals`,
        });
      }
      sections.push(goalLines.join("\n"));
    }

    if (canViewDocs && wantsDocDetails) {
      const spaceOrNullClause = {
        $or: [
          ...(scopedSpaceIds.length > 0
            ? [{ spaceId: { $in: scopedSpaceIds.map((id) => new mongoose.Types.ObjectId(id)) } }]
            : []),
          ...(!spaceId ? [{ spaceId: null }] : []),
        ],
      };

      const docAndClauses: Record<string, unknown>[] = [
        { workspaceId: workspaceObjId },
        { isArchived: { $ne: true } },
        spaceOrNullClause,
      ];

      if (!canManageWorkspace) {
        docAndClauses.push({
          $or: [
            { visibility: { $ne: "PRIVATE" } },
            { authorId: userObjId },
            { collaboratorIds: userObjId },
          ],
        });
      }

      const docs = await DocumentModel.find({ $and: docAndClauses })
        .sort({ updatedAt: -1 })
        .limit(8)
        .select({ _id: 1, title: 1, excerpt: 1, visibility: 1, spaceId: 1 })
        .lean()
        .exec();

      metrics.accessibleDocCount = docs.length;
      const docLines = [
        `Accessible Recent Documents: ${docs.length}`,
        ...docs.map(
          (d) =>
            `- ${d.title}${d.visibility === "PRIVATE" ? " (Private)" : ""}`
        ),
      ];
      for (const d of docs.slice(0, 5)) {
        citations.push({
          index: citations.length + 1,
          sourceType: "DOCUMENT",
          sourceId: d._id.toString(),
          title: d.title,
          snippet: d.excerpt || "Workspace document",
          score: 1,
          spaceId: d.spaceId?.toString(),
          href: `/docs?docId=${d._id.toString()}`,
        });
      }
      sections.push(docLines.join("\n"));
    }

    return {
      summary: sections.join("\n\n"),
      citations,
      metrics,
    };
  }
}

export const ragStructuredQueryService = new RagStructuredQueryService();
