import type { ClientSession } from "mongoose";
import { MemberTagModel, type MemberTagDocument } from "./member-tag.model.js";

export interface CreateMemberTagRecordInput {
  workspaceId: string;
  name: string;
  slug: string;
  color: string;
  description: string;
  createdById: string;
}

export class MemberTagRepository {
  async findAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<MemberTagDocument[]> {
    const query = MemberTagModel.find({ workspaceId }).sort({ name: 1, _id: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    tagId: string,
    session?: ClientSession
  ): Promise<MemberTagDocument | null> {
    const query = MemberTagModel.findOne({ _id: tagId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdsInWorkspace(
    workspaceId: string,
    tagIds: readonly string[],
    session?: ClientSession
  ): Promise<MemberTagDocument[]> {
    if (tagIds.length === 0) return [];
    const query = MemberTagModel.find({
      workspaceId,
      _id: { $in: tagIds },
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findBySlugInWorkspace(
    workspaceId: string,
    slug: string,
    session?: ClientSession
  ): Promise<MemberTagDocument | null> {
    const query = MemberTagModel.findOne({ workspaceId, slug });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateMemberTagRecordInput,
    session?: ClientSession
  ): Promise<MemberTagDocument> {
    const [created] = await MemberTagModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    tagId: string,
    update: Partial<Pick<CreateMemberTagRecordInput, "name" | "slug" | "color" | "description">>,
    session?: ClientSession
  ): Promise<MemberTagDocument | null> {
    const query = MemberTagModel.findOneAndUpdate(
      { _id: tagId, workspaceId },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    tagId: string,
    session?: ClientSession
  ): Promise<MemberTagDocument | null> {
    const query = MemberTagModel.findOneAndDelete({ _id: tagId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await MemberTagModel.deleteMany({ workspaceId }, opts).exec();
  }
}

export const memberTagRepository = new MemberTagRepository();
