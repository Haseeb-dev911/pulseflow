import type { ClientSession } from "mongoose";
import {
  CustomStatusModel,
  type CustomStatusDocument,
  type StatusCategory,
} from "./custom-status.model.js";

export interface CreateCustomStatusRepoInput {
  workspaceId: string;
  spaceId?: string;
  name: string;
  color: string;
  category: StatusCategory;
  order: number;
  isDefault: boolean;
}

export class CustomStatusRepository {
  async findAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<CustomStatusDocument[]> {
    const query = CustomStatusModel.find({ workspaceId }).sort({
      order: 1,
      createdAt: 1,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    statusId: string,
    session?: ClientSession
  ): Promise<CustomStatusDocument | null> {
    const query = CustomStatusModel.findOne({ _id: statusId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async countInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<number> {
    const query = CustomStatusModel.countDocuments({ workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateCustomStatusRepoInput,
    session?: ClientSession
  ): Promise<CustomStatusDocument> {
    const [created] = await CustomStatusModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async createMany(
    inputs: CreateCustomStatusRepoInput[],
    session?: ClientSession
  ): Promise<CustomStatusDocument[]> {
    if (inputs.length === 0) return [];
    return CustomStatusModel.create(
      inputs,
      session ? { session, ordered: true } : undefined
    );
  }

  async clearDefaultInWorkspace(
    workspaceId: string,
    spaceId?: string,
    session?: ClientSession
  ): Promise<void> {
    const filter: Record<string, unknown> = {
      workspaceId,
      isDefault: true,
    };
    if (spaceId) {
      filter.spaceId = spaceId;
    } else {
      filter.spaceId = null;
    }
    const query = CustomStatusModel.updateMany(filter, {
      $set: { isDefault: false },
    });
    if (session) query.session(session);
    await query.exec();
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    statusId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    },
    session?: ClientSession
  ): Promise<CustomStatusDocument | null> {
    const query = CustomStatusModel.findOneAndUpdate(
      { _id: statusId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    statusId: string,
    session?: ClientSession
  ): Promise<CustomStatusDocument | null> {
    const query = CustomStatusModel.findOneAndDelete({
      _id: statusId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = CustomStatusModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const customStatusRepository = new CustomStatusRepository();
