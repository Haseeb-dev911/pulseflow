import type { ClientSession } from "mongoose";
import {
  CustomFieldModel,
  type CustomFieldDocument,
  type CustomFieldType,
  type ICustomFieldOption,
} from "./custom-field.model.js";

export interface CreateCustomFieldRepoInput {
  workspaceId: string;
  spaceId?: string;
  name: string;
  type: CustomFieldType;
  description?: string;
  required: boolean;
  options: ICustomFieldOption[];
}

export class CustomFieldRepository {
  async findAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<CustomFieldDocument[]> {
    const query = CustomFieldModel.find({ workspaceId }).sort({ createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    fieldId: string,
    session?: ClientSession
  ): Promise<CustomFieldDocument | null> {
    const query = CustomFieldModel.findOne({ _id: fieldId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateCustomFieldRepoInput,
    session?: ClientSession
  ): Promise<CustomFieldDocument> {
    const [created] = await CustomFieldModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    fieldId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    },
    session?: ClientSession
  ): Promise<CustomFieldDocument | null> {
    const query = CustomFieldModel.findOneAndUpdate(
      { _id: fieldId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    fieldId: string,
    session?: ClientSession
  ): Promise<CustomFieldDocument | null> {
    const query = CustomFieldModel.findOneAndDelete({
      _id: fieldId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = CustomFieldModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const customFieldRepository = new CustomFieldRepository();
