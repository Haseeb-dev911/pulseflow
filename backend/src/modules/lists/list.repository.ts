import type { ClientSession } from "mongoose";
import type { ViewType } from "../spaces/space.model.js";
import { ListModel, type ListDocument } from "./list.model.js";

export interface CreateListRepoInput {
  workspaceId: string;
  spaceId: string;
  folderId: string | null;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  enabledViews?: ViewType[];
  statusIds: string[];
  order: number;
  createdById: string;
}

export class ListRepository {
  async findBySpaceIds(
    workspaceId: string,
    spaceIds: readonly string[],
    filter?: {
      folderId?: string | null;
      isArchived?: boolean;
    },
    session?: ClientSession
  ): Promise<ListDocument[]> {
    if (spaceIds.length === 0) return [];
    const mongoFilter: Record<string, unknown> = {
      workspaceId,
      spaceId: { $in: spaceIds },
    };
    if (filter?.folderId !== undefined) {
      mongoFilter.folderId =
        filter.folderId === null ? null : filter.folderId;
    }
    if (filter?.isArchived !== undefined) {
      mongoFilter.isArchived = filter.isArchived;
    }

    const query = ListModel.find(mongoFilter).sort({ order: 1, createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    listId: string,
    session?: ClientSession
  ): Promise<ListDocument | null> {
    const query = ListModel.findOne({ _id: listId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async countSiblings(
    workspaceId: string,
    spaceId: string,
    folderId: string | null,
    session?: ClientSession
  ): Promise<number> {
    const query = ListModel.countDocuments({
      workspaceId,
      spaceId,
      folderId: folderId === null ? null : folderId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateListRepoInput,
    session?: ClientSession
  ): Promise<ListDocument> {
    const [created] = await ListModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    listId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    },
    session?: ClientSession
  ): Promise<ListDocument | null> {
    const query = ListModel.findOneAndUpdate(
      { _id: listId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    listId: string,
    session?: ClientSession
  ): Promise<ListDocument | null> {
    const query = ListModel.findOneAndDelete({ _id: listId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = ListModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const listRepository = new ListRepository();
