import type { ClientSession } from "mongoose";
import { FolderModel, type FolderDocument } from "./folder.model.js";

export interface CreateFolderRepoInput {
  workspaceId: string;
  spaceId: string;
  name: string;
  description?: string;
  color: string;
  isCollapsed: boolean;
  order: number;
  createdById: string;
}

export class FolderRepository {
  async findBySpaceIds(
    workspaceId: string,
    spaceIds: readonly string[],
    filter?: { isArchived?: boolean },
    session?: ClientSession
  ): Promise<FolderDocument[]> {
    if (spaceIds.length === 0) return [];
    const mongoFilter: Record<string, unknown> = {
      workspaceId,
      spaceId: { $in: spaceIds },
    };
    if (filter?.isArchived !== undefined) {
      mongoFilter.isArchived = filter.isArchived;
    }
    const query = FolderModel.find(mongoFilter).sort({ order: 1, createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    folderId: string,
    session?: ClientSession
  ): Promise<FolderDocument | null> {
    const query = FolderModel.findOne({ _id: folderId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async countInSpace(
    workspaceId: string,
    spaceId: string,
    session?: ClientSession
  ): Promise<number> {
    const query = FolderModel.countDocuments({ workspaceId, spaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateFolderRepoInput,
    session?: ClientSession
  ): Promise<FolderDocument> {
    const [created] = await FolderModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    folderId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    },
    session?: ClientSession
  ): Promise<FolderDocument | null> {
    const query = FolderModel.findOneAndUpdate(
      { _id: folderId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    folderId: string,
    session?: ClientSession
  ): Promise<FolderDocument | null> {
    const query = FolderModel.findOneAndDelete({ _id: folderId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = FolderModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const folderRepository = new FolderRepository();
