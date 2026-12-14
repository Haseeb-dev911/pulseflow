import type { ClientSession } from "mongoose";
import {
  GoalProgressHistoryModel,
  type GoalProgressHistoryDocument,
} from "./goal-history.model.js";
import {
  GoalModel,
  type GoalDocument,
  type GoalStatus,
  type GoalVisibility,
  type IGoalKeyResult,
} from "./goal.model.js";

export interface CreateGoalRepoInput {
  workspaceId: string;
  spaceId: string | null;
  title: string;
  description: string;
  status: GoalStatus;
  progressPercent: number;
  visibility: GoalVisibility;
  ownerId: string;
  memberIds: string[];
  teamId: string | null;
  startDate: Date | null;
  dueDate: Date;
  isArchived: boolean;
  keyResults: IGoalKeyResult[];
  linkedTaskIds: string[];
}

export interface ListGoalsFilter {
  spaceId?: string;
  status?: GoalStatus;
  visibility?: GoalVisibility;
  ownerId?: string;
  teamId?: string;
  isArchived?: boolean;
}

export class GoalRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    visibleSpaceIds: readonly string[],
    userTeamIds: readonly string[],
    filter?: ListGoalsFilter,
    session?: ClientSession
  ): Promise<GoalDocument[]> {
    const spaceConstraint = filter?.spaceId
      ? filter.spaceId
      : { $in: [...visibleSpaceIds, null] };

    const andClauses: Record<string, unknown>[] = [
      { workspaceId },
      { spaceId: spaceConstraint },
    ];

    if (filter?.isArchived !== undefined) {
      andClauses.push({ isArchived: filter.isArchived });
    } else {
      andClauses.push({ isArchived: { $ne: true } });
    }

    if (!canManageWorkspace) {
      const teamScope =
        userTeamIds.length > 0
          ? [{ visibility: "TEAM", teamId: { $in: userTeamIds } }]
          : [];
      andClauses.push({
        $or: [
          { visibility: { $in: ["WORKSPACE", null] } },
          { visibility: { $exists: false } },
          { ownerId: userId },
          { memberIds: userId },
          ...teamScope,
        ],
      });
    }

    if (filter?.status) {
      andClauses.push({ status: filter.status });
    }
    if (filter?.visibility) {
      andClauses.push({ visibility: filter.visibility });
    }
    if (filter?.ownerId) {
      andClauses.push({ ownerId: filter.ownerId });
    }
    if (filter?.teamId) {
      andClauses.push({ teamId: filter.teamId });
    }

    const query = GoalModel.find({ $and: andClauses }).sort({
      dueDate: 1,
      createdAt: -1,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    goalId: string,
    session?: ClientSession
  ): Promise<GoalDocument | null> {
    const query = GoalModel.findOne({ _id: goalId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findByLinkedTaskId(
    workspaceId: string,
    taskId: string
  ): Promise<GoalDocument[]> {
    return GoalModel.find({
      workspaceId,
      isArchived: { $ne: true },
      $or: [
        { linkedTaskIds: taskId },
        { "keyResults.linkedTaskIds": taskId },
      ],
    }).exec();
  }

  async create(
    input: CreateGoalRepoInput,
    session?: ClientSession
  ): Promise<GoalDocument> {
    const [created] = await GoalModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    goalId: string,
    update: { $set?: Record<string, unknown> },
    session?: ClientSession
  ): Promise<GoalDocument | null> {
    const query = GoalModel.findOneAndUpdate(
      { _id: goalId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    goalId: string,
    session?: ClientSession
  ): Promise<GoalDocument | null> {
    const query = GoalModel.findOneAndDelete({ _id: goalId, workspaceId });
    if (session) query.session(session);
    const deleted = await query.exec();
    if (deleted) {
      await GoalProgressHistoryModel.deleteMany(
        { workspaceId, goalId },
        session ? { session } : undefined
      ).exec();
    }
    return deleted;
  }

  async listHistory(
    workspaceId: string,
    goalId: string
  ): Promise<GoalProgressHistoryDocument[]> {
    return GoalProgressHistoryModel.find({ workspaceId, goalId })
      .sort({ createdAt: 1 })
      .limit(100)
      .exec();
  }

  async createHistory(
    input: {
      workspaceId: string;
      goalId: string;
      actorId: string;
      progressPercent: number;
      status: GoalStatus;
      note: string;
    },
    session?: ClientSession
  ): Promise<GoalProgressHistoryDocument> {
    const [created] = await GoalProgressHistoryModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      GoalModel.deleteMany({ workspaceId }, opts).exec(),
      GoalProgressHistoryModel.deleteMany({ workspaceId }, opts).exec(),
    ]);
  }
}

export const goalRepository = new GoalRepository();
