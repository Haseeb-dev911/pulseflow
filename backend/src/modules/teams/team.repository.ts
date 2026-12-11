import type { ClientSession } from "mongoose";
import { TeamModel, type TeamDocument } from "./team.model.js";

export interface CreateTeamInput {
  workspaceId: string;
  name: string;
  description?: string;
  color?: string;
  leadId: string;
  memberIds: string[];
}

export interface UpdateTeamInput {
  name?: string;
  description?: string;
  color?: string;
  leadId?: string;
  memberIds?: string[];
}

export class TeamRepository {
  async findByIdInWorkspace(
    workspaceId: string,
    teamId: string,
    session?: ClientSession
  ): Promise<TeamDocument | null> {
    const query = TeamModel.findOne({ _id: teamId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findByNameInWorkspace(
    workspaceId: string,
    name: string,
    session?: ClientSession
  ): Promise<TeamDocument | null> {
    const query = TeamModel.findOne({ workspaceId, name: name.trim() });
    if (session) query.session(session);
    return query.exec();
  }

  async findAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<TeamDocument[]> {
    const query = TeamModel.find({ workspaceId }).sort({ createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async countByIdsInWorkspace(
    workspaceId: string,
    teamIds: readonly string[],
    session?: ClientSession
  ): Promise<number> {
    if (teamIds.length === 0) return 0;
    const query = TeamModel.countDocuments({
      _id: { $in: teamIds },
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateTeamInput,
    session?: ClientSession
  ): Promise<TeamDocument> {
    const [created] = await TeamModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    teamId: string,
    input: UpdateTeamInput,
    session?: ClientSession
  ): Promise<TeamDocument | null> {
    const query = TeamModel.findOneAndUpdate(
      { _id: teamId, workspaceId },
      { $set: input },
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    teamId: string,
    session?: ClientSession
  ): Promise<TeamDocument | null> {
    const query = TeamModel.findOneAndDelete({ _id: teamId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async addUserToTeams(
    workspaceId: string,
    teamIds: readonly string[],
    userId: string,
    session?: ClientSession
  ): Promise<void> {
    if (teamIds.length === 0) return;
    await TeamModel.updateMany(
      { _id: { $in: teamIds }, workspaceId },
      { $addToSet: { memberIds: userId } },
      session ? { session } : undefined
    ).exec();
  }

  async removeUserFromWorkspaceTeams(
    workspaceId: string,
    userId: string,
    fallbackLeadId: string,
    session?: ClientSession
  ): Promise<void> {
    await TeamModel.updateMany(
      { workspaceId },
      { $pull: { memberIds: userId } },
      session ? { session } : undefined
    ).exec();

    // Ensure no team is left with an inactive/removed leadId
    const ledTeams = await TeamModel.find({ workspaceId, leadId: userId })
      .session(session ?? null)
      .exec();

    for (const team of ledTeams) {
      const nextLead =
        team.memberIds.find((id) => id.toString() !== userId)?.toString() ??
        fallbackLeadId;
      team.leadId = nextLead as unknown as typeof team.leadId;
      if (!team.memberIds.some((id) => id.toString() === nextLead)) {
        team.memberIds.push(nextLead as unknown as typeof team.leadId);
      }
      await team.save(session ? { session } : undefined);
    }
  }
}

export const teamRepository = new TeamRepository();
