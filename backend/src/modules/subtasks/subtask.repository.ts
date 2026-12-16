import type { ClientSession } from "mongoose";
import { SubtaskModel, type SubtaskDocument } from "./subtask.model.js";

export interface CreateSubtaskRepoInput {
  workspaceId: string;
  taskId: string;
  parentSubtaskId?: string | null;
  title: string;
  completed: boolean;
  assigneeId?: string | null;
  dueDate?: Date | null;
  order: number;
}

export class SubtaskRepository {
  async findByIdInTask(
    workspaceId: string,
    taskId: string,
    subtaskId: string,
    session?: ClientSession
  ): Promise<SubtaskDocument | null> {
    const query = SubtaskModel.findOne({ _id: subtaskId, workspaceId, taskId });
    if (session) query.session(session);
    return query.exec();
  }

  async countInTask(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<number> {
    const query = SubtaskModel.countDocuments({ workspaceId, taskId });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: CreateSubtaskRepoInput,
    session?: ClientSession
  ): Promise<SubtaskDocument> {
    const [created] = await SubtaskModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInTask(
    workspaceId: string,
    taskId: string,
    subtaskId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    },
    session?: ClientSession
  ): Promise<SubtaskDocument | null> {
    const query = SubtaskModel.findOneAndUpdate(
      { _id: subtaskId, workspaceId, taskId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async findAllInTask(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<SubtaskDocument[]> {
    const query = SubtaskModel.find({ workspaceId, taskId }).sort({ order: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteManyByIdsInTask(
    workspaceId: string,
    taskId: string,
    subtaskIds: readonly string[],
    session?: ClientSession
  ): Promise<void> {
    if (subtaskIds.length === 0) return;
    const opts = session ? { session } : undefined;
    await SubtaskModel.deleteMany(
      { workspaceId, taskId, _id: { $in: subtaskIds } },
      opts
    ).exec();
  }

  async deleteByIdInTask(
    workspaceId: string,
    taskId: string,
    subtaskId: string,
    session?: ClientSession
  ): Promise<SubtaskDocument | null> {
    const query = SubtaskModel.findOneAndDelete({
      _id: subtaskId,
      workspaceId,
      taskId,
    });
    if (session) query.session(session);
    return query.exec();
  }
}

export const subtaskRepository = new SubtaskRepository();
