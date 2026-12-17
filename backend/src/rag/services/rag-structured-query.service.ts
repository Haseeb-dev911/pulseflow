import mongoose from "mongoose";
import { CustomStatusModel } from "../../modules/custom-statuses/custom-status.model.js";
import { DocumentModel } from "../../modules/documents/document.model.js";
import { GoalModel } from "../../modules/goals/goal.model.js";
import { ListModel } from "../../modules/lists/list.model.js";
import { SpaceModel } from "../../modules/spaces/space.model.js";
import { getVisibleSpaceIds } from "../../modules/spaces/space.service.js";
import { TaskModel } from "../../modules/tasks/task.model.js";
import { TeamModel } from "../../modules/teams/team.model.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import type { RagAclContext, RagCitation } from "../types/rag.types.js";

export interface StructuredQueryOutput {
  summary: string;
  citations: RagCitation[];
  metrics: {
    myAssignedTotal?: number;
    myPendingCount?: number;
    myOverdueCount?: number;
    accessibleTaskTotal?: number;
    accessibleSpaceCount?: number;
    accessibleGoalCount?: number;
    accessibleDocCount?: number;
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
    const metrics: StructuredQueryOutput["metrics"] = {};

    const wantsTaskDetails =
      /\b(task|tasks|todo|to-do|pending|overdue|assigned|due|backlog|sprint|status|work|workload)\b/.test(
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

      const myOverdueFilter: Record<string, unknown> = {
        ...myPendingFilter,
        dueDate: { $lt: now, $ne: null },
      };

      const [
        accessibleTaskTotal,
        myAssignedTotal,
        myPendingTasks,
        myOverdueCount,
        accessiblePendingSample,
      ] = await Promise.all([
        TaskModel.countDocuments(baseTaskFilter).exec(),
        TaskModel.countDocuments(myAssignedFilter).exec(),
        TaskModel.find(myPendingFilter)
          .sort({ dueDate: 1, updatedAt: -1 })
          .limit(12)
          .select({ _id: 1, key: 1, title: 1, priority: 1, statusId: 1, dueDate: 1, spaceId: 1 })
          .lean()
          .exec(),
        TaskModel.countDocuments(myOverdueFilter).exec(),
        TaskModel.find({
          ...baseTaskFilter,
          ...(doneStatusIds.length > 0 ? { statusId: { $nin: doneStatusIds } } : {}),
        })
          .sort({ dueDate: 1, updatedAt: -1 })
          .limit(8)
          .select({ _id: 1, key: 1, title: 1, priority: 1, statusId: 1, dueDate: 1, spaceId: 1 })
          .lean()
          .exec(),
      ]);

      const myPendingCount = await TaskModel.countDocuments(myPendingFilter).exec();

      metrics.accessibleTaskTotal = accessibleTaskTotal;
      metrics.myAssignedTotal = myAssignedTotal;
      metrics.myPendingCount = myPendingCount;
      metrics.myOverdueCount = myOverdueCount;

      const taskLines: string[] = [
        `Accessible Tasks in Workspace: ${accessibleTaskTotal}`,
        `Tasks Assigned to Current User: ${myAssignedTotal} (Pending/Open: ${myPendingCount}, Overdue: ${myOverdueCount})`,
      ];

      if (myPendingTasks.length > 0) {
        taskLines.push("Current User Pending Tasks (top items):");
        for (const t of myPendingTasks) {
          const statusName = statusById.get(t.statusId.toString())?.name ?? "Unknown";
          const dueLabel = t.dueDate
            ? `Due ${new Date(t.dueDate).toISOString().slice(0, 10)}`
            : "No due date";
          const isOverdue = Boolean(t.dueDate && new Date(t.dueDate) < now);
          taskLines.push(
            `- ${t.key}: ${t.title} [Status: ${statusName}, Priority: ${t.priority}, ${dueLabel}${isOverdue ? " OVERDUE" : ""}]`
          );
          citations.push({
            index: citations.length + 1,
            sourceType: "TASK",
            sourceId: t._id.toString(),
            title: `${t.key} ${t.title}`,
            snippet: `Status: ${statusName}, Priority: ${t.priority}, ${dueLabel}`,
            score: 1,
            spaceId: t.spaceId.toString(),
            href: `/my-tasks?taskId=${t._id.toString()}`,
          });
        }
      } else if (accessiblePendingSample.length > 0 && !/\b(my|me|assigned to me)\b/.test(lower)) {
        taskLines.push("Open Accessible Workspace Tasks (sample):");
        for (const t of accessiblePendingSample) {
          const statusName = statusById.get(t.statusId.toString())?.name ?? "Unknown";
          taskLines.push(
            `- ${t.key}: ${t.title} [Status: ${statusName}, Priority: ${t.priority}]`
          );
          citations.push({
            index: citations.length + 1,
            sourceType: "TASK",
            sourceId: t._id.toString(),
            title: `${t.key} ${t.title}`,
            snippet: `Status: ${statusName}, Priority: ${t.priority}`,
            score: 1,
            spaceId: t.spaceId.toString(),
            href: `/my-tasks?taskId=${t._id.toString()}`,
          });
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
