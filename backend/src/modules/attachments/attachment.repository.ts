import type mongoose from "mongoose";
import type { ClientSession } from "mongoose";
import type { StorageProviderType } from "../../infrastructure/storage/index.js";
import { TaskModel } from "../tasks/task.model.js";
import { AttachmentModel, type AttachmentDocument } from "./attachment.model.js";

export interface CreateAttachmentRepoInput {
  _id: mongoose.Types.ObjectId;
  workspaceId: string;
  taskId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: StorageProviderType;
  url: string;
  uploadedById: string;
}

export class AttachmentRepository {
  async findByTaskId(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<AttachmentDocument[]> {
    const query = AttachmentModel.find({ workspaceId, taskId }).sort({
      uploadedAt: -1,
      _id: -1,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdWithStorageKey(
    workspaceId: string,
    attachmentId: string,
    session?: ClientSession
  ): Promise<AttachmentDocument | null> {
    const query = AttachmentModel.findOne({
      _id: attachmentId,
      workspaceId,
    }).select("+storageKey");
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateAttachmentRepoInput,
    session?: ClientSession
  ): Promise<AttachmentDocument> {
    const [created] = await AttachmentModel.create(
      [
        {
          ...input,
          uploadedAt: new Date(),
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    attachmentId: string,
    session?: ClientSession
  ): Promise<AttachmentDocument | null> {
    const query = AttachmentModel.findOneAndDelete({
      _id: attachmentId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async incrementTaskAttachmentCount(
    workspaceId: string,
    taskId: string,
    delta: number,
    session?: ClientSession
  ): Promise<void> {
    const filter: Record<string, unknown> = { _id: taskId, workspaceId };
    if (delta < 0) {
      filter.attachmentCount = { $gte: Math.abs(delta) };
    }
    const query = TaskModel.updateOne(filter, {
      $inc: { attachmentCount: delta },
    });
    if (session) query.session(session);
    await query.exec();
  }
}

export const attachmentRepository = new AttachmentRepository();
