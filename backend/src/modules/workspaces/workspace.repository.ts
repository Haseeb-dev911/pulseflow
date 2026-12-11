import type { ClientSession } from "mongoose";
import type { WorkspacePlan } from "../../shared/types/common.js";
import { WorkspaceModel, type WorkspaceDocument } from "./workspace.model.js";

export interface CreateWorkspaceInput {
  name: string;
  slug: string;
  description?: string;
  logoColor?: string;
  logoInitials: string;
  plan?: WorkspacePlan;
  ownerId: string;
}

export interface UpdateWorkspaceInput {
  name?: string;
  description?: string;
  logoColor?: string;
  logoInitials?: string;
  plan?: WorkspacePlan;
}

export class WorkspaceRepository {
  async findById(
    workspaceId: string,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findById(workspaceId);
    if (session) query.session(session);
    return query.exec();
  }

  async findActiveById(
    workspaceId: string,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findOne({ _id: workspaceId, isArchived: false });
    if (session) query.session(session);
    return query.exec();
  }

  async findBySlug(
    slug: string,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findOne({ slug: slug.toLowerCase().trim() });
    if (session) query.session(session);
    return query.exec();
  }

  async findActiveByIds(
    workspaceIds: readonly string[],
    session?: ClientSession
  ): Promise<WorkspaceDocument[]> {
    if (workspaceIds.length === 0) return [];
    const query = WorkspaceModel.find({
      _id: { $in: workspaceIds },
      isArchived: false,
    }).sort({ createdAt: -1 });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateWorkspaceInput,
    session?: ClientSession
  ): Promise<WorkspaceDocument> {
    const [created] = await WorkspaceModel.create(
      [
        {
          ...input,
          memberCount: 1,
          taskSeq: 100,
          isArchived: false,
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async updateDefaultStatusIds(
    workspaceId: string,
    defaultStatusIds: readonly string[],
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findByIdAndUpdate(
      workspaceId,
      { $set: { defaultStatusIds } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async updateById(
    workspaceId: string,
    input: UpdateWorkspaceInput,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findOneAndUpdate(
      { _id: workspaceId, isArchived: false },
      { $set: input },
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async updateOwnerId(
    workspaceId: string,
    newOwnerId: string,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findOneAndUpdate(
      { _id: workspaceId, isArchived: false },
      { $set: { ownerId: newOwnerId } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async incrementMemberCount(
    workspaceId: string,
    delta: number,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findByIdAndUpdate(
      workspaceId,
      { $inc: { memberCount: delta } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async archiveWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findOneAndUpdate(
      { _id: workspaceId, isArchived: false },
      { $set: { isArchived: true, archivedAt: new Date() } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }
}

export const workspaceRepository = new WorkspaceRepository();
