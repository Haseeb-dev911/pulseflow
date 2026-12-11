import type { ClientSession } from "mongoose";
import { SubtaskModel, type SubtaskDocument } from "./subtask.model.js";

export interface CreateSubtaskRepoInput {
  workspaceId: string;
  taskId: string;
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
