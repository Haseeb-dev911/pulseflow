import type { ClientSession } from "mongoose";
import { TaskModel } from "../tasks/task.model.js";
import { CommentModel, type CommentDocument } from "./comment.model.js";

export interface CreateCommentRepoInput {
  workspaceId: string;
  taskId: string;
  authorId: string;
  body: string;
  mentions: string[];
}

export class CommentRepository {
  async findByIdInWorkspace(
    workspaceId: string,
    commentId: string,
    session?: ClientSession
  ): Promise<CommentDocument | null> {
    const query = CommentModel.findOne({ _id: commentId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findByTaskId(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<CommentDocument[]> {
    const query = CommentModel.find({ workspaceId, taskId }).sort({
      createdAt: 1,
      _id: 1,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findRecentByTaskIds(
    workspaceId: string,
    taskIds: readonly string[],
    limit: number
  ): Promise<CommentDocument[]> {
    if (taskIds.length === 0) return [];
    return CommentModel.find({
      workspaceId,
      taskId: { $in: taskIds },
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .exec();
  }

  async create(
    input: CreateCommentRepoInput,
    session?: ClientSession
  ): Promise<CommentDocument> {
    const [created] = await CommentModel.create(
      [
        {
          ...input,
          isEdited: false,
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    commentId: string,
    update: { $set: Record<string, unknown> },
    session?: ClientSession
  ): Promise<CommentDocument | null> {
    const query = CommentModel.findOneAndUpdate(
      { _id: commentId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    commentId: string,
    session?: ClientSession
  ): Promise<CommentDocument | null> {
    const query = CommentModel.findOneAndDelete({
      _id: commentId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async incrementTaskCommentCount(
    workspaceId: string,
    taskId: string,
    delta: number,
    session?: ClientSession
  ): Promise<void> {
    const filter: Record<string, unknown> = { _id: taskId, workspaceId };
    if (delta < 0) {
      filter.commentCount = { $gte: Math.abs(delta) };
    }
    const query = TaskModel.updateOne(filter, { $inc: { commentCount: delta } });
    if (session) query.session(session);
    await query.exec();
  }
}

export const commentRepository = new CommentRepository();
