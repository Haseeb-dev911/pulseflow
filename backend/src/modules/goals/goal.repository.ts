import type { ClientSession } from "mongoose";
import {
  GoalModel,
  type GoalDocument,
  type GoalStatus,
  type IGoalKeyResult,
} from "./goal.model.js";

export interface CreateGoalRepoInput {
  workspaceId: string;
  spaceId: string | null;
  title: string;
  description: string;
  status: GoalStatus;
  progressPercent: number;
  ownerId: string;
  teamId: string | null;
  dueDate: Date;
  keyResults: IGoalKeyResult[];
  linkedTaskIds: string[];
}

export interface ListGoalsFilter {
  spaceId?: string;
  status?: GoalStatus;
  ownerId?: string;
  teamId?: string;
}

export class GoalRepository {
  async findVisibleInWorkspace(
    workspaceId: string,
    visibleSpaceIds: readonly string[],
    filter?: ListGoalsFilter,
    session?: ClientSession
  ): Promise<GoalDocument[]> {
    const spaceConstraint = filter?.spaceId
      ? filter.spaceId
      : { $in: [...visibleSpaceIds, null] };

    const mongoFilter: Record<string, unknown> = {
      workspaceId,
      spaceId: spaceConstraint,
    };

    if (filter?.status) {
      mongoFilter.status = filter.status;
    }
    if (filter?.ownerId) {
      mongoFilter.ownerId = filter.ownerId;
    }
    if (filter?.teamId) {
      mongoFilter.teamId = filter.teamId;
    }

    const query = GoalModel.find(mongoFilter).sort({ dueDate: 1, createdAt: -1 });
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
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = GoalModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const goalRepository = new GoalRepository();
