import mongoose, { type ClientSession } from "mongoose";
import { TaskModel } from "../tasks/task.model.js";
import {
  TimeEntryModel,
  type TimeEntryDocument,
} from "./time-entry.model.js";

export interface CreateTimeEntryRepoInput {
  workspaceId: string;
  taskId: string;
  userId: string;
  description: string;
  startedAt: Date;
  endedAt: Date | null;
  durationMinutes: number;
  billable: boolean;
}

export interface ListTimeEntriesRepoFilter {
  userId?: string;
  allowedUserIds?: readonly string[];
  taskId?: string;
  from?: Date;
  to?: Date;
  billable?: boolean;
}

export class TimeEntryRepository {
  async findByIdInWorkspace(
    workspaceId: string,
    entryId: string,
    session?: ClientSession
  ): Promise<TimeEntryDocument | null> {
    const query = TimeEntryModel.findOne({ _id: entryId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findActiveByUser(
    workspaceId: string,
    userId: string,
    session?: ClientSession
  ): Promise<TimeEntryDocument | null> {
    const query = TimeEntryModel.findOne({
      workspaceId,
      userId,
      endedAt: null,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async listPaginated(
    workspaceId: string,
    filter: ListTimeEntriesRepoFilter,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: TimeEntryDocument[]; total: number }> {
    const mongoFilter: Record<string, unknown> = { workspaceId };

    if (filter.userId) {
      mongoFilter.userId = filter.userId;
    } else if (filter.allowedUserIds) {
      if (filter.allowedUserIds.length === 0) {
        return { items: [], total: 0 };
      }
      mongoFilter.userId = { $in: filter.allowedUserIds };
    }

    if (filter.taskId) {
      mongoFilter.taskId = filter.taskId;
    }

    if (filter.billable !== undefined) {
      mongoFilter.billable = filter.billable;
    }

    if (filter.from || filter.to) {
      const startedAtRange: Record<string, Date> = {};
      if (filter.from) startedAtRange.$gte = filter.from;
      if (filter.to) startedAtRange.$lte = filter.to;
      mongoFilter.startedAt = startedAtRange;
    }

    const [items, total] = await Promise.all([
      TimeEntryModel.find(mongoFilter)
        .sort({ startedAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      TimeEntryModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async create(
    input: CreateTimeEntryRepoInput,
    session?: ClientSession
  ): Promise<TimeEntryDocument> {
    const [created] = await TimeEntryModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    entryId: string,
    update: { $set: Record<string, unknown> },
    session?: ClientSession
  ): Promise<TimeEntryDocument | null> {
    const query = TimeEntryModel.findOneAndUpdate(
      { _id: entryId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    entryId: string,
    session?: ClientSession
  ): Promise<TimeEntryDocument | null> {
    const query = TimeEntryModel.findOneAndDelete({
      _id: entryId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async recomputeTaskLoggedMinutes(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<number> {
    const aggQuery = TimeEntryModel.aggregate<{ totalMinutes: number }>([
      {
        $match: {
          workspaceId: new mongoose.Types.ObjectId(workspaceId),
          taskId: new mongoose.Types.ObjectId(taskId),
          endedAt: { $ne: null },
        },
      },
      {
        $group: {
          _id: null,
          totalMinutes: { $sum: "$durationMinutes" },
        },
      },
    ]);

    if (session) {
      aggQuery.session(session);
    }

    const result = await aggQuery.exec();
    const totalMinutes = result[0]?.totalMinutes ?? 0;

    const updateQuery = TaskModel.updateOne(
      { _id: taskId, workspaceId },
      { $set: { loggedMinutes: totalMinutes } }
    );
    if (session) updateQuery.session(session);
    await updateQuery.exec();

    return totalMinutes;
  }
}

export const timeEntryRepository = new TimeEntryRepository();
