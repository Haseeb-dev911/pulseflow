import type { ClientSession } from "mongoose";
import { SpaceModel, type SpaceDocument, type ViewType } from "./space.model.js";

export interface CreateSpaceRepoInput {
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  isPrivate: boolean;
  memberIds: string[];
  defaultView: ViewType;
  enabledViews?: ViewType[];
  statusIds: string[];
  order: number;
  createdById: string;
}

export class SpaceRepository {
  async findAllInWorkspace(
    workspaceId: string,
    filter?: { isArchived?: boolean },
    session?: ClientSession
  ): Promise<SpaceDocument[]> {
    const mongoFilter: Record<string, unknown> = { workspaceId };
    if (filter?.isArchived !== undefined) {
      mongoFilter.isArchived = filter.isArchived;
    }
    const query = SpaceModel.find(mongoFilter).sort({ order: 1, createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    spaceId: string,
    session?: ClientSession
  ): Promise<SpaceDocument | null> {
    const query = SpaceModel.findOne({ _id: spaceId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async countInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<number> {
    const query = SpaceModel.countDocuments({ workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateSpaceRepoInput,
    session?: ClientSession
  ): Promise<SpaceDocument> {
    const [created] = await SpaceModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    spaceId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
      $addToSet?: Record<string, unknown>;
      $pull?: Record<string, unknown>;
    },
    session?: ClientSession
  ): Promise<SpaceDocument | null> {
    const query = SpaceModel.findOneAndUpdate(
      { _id: spaceId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    spaceId: string,
    session?: ClientSession
  ): Promise<SpaceDocument | null> {
    const query = SpaceModel.findOneAndDelete({ _id: spaceId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async removeMemberFromAllInWorkspace(
    workspaceId: string,
    userId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = SpaceModel.updateMany(
      { workspaceId, memberIds: userId },
      { $pull: { memberIds: userId } }
    );
    if (session) query.session(session);
    await query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = SpaceModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const spaceRepository = new SpaceRepository();
