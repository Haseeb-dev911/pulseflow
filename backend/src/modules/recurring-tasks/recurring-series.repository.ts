import type { ClientSession } from "mongoose";
import {
  RecurringTaskSeriesModel,
  type IRecurringTaskSeries,
  type RecurrenceSeriesStatus,
  type RecurringTaskSeriesDocument,
} from "./recurring-series.model.js";

export interface ListSeriesFilter {
  spaceId?: string;
  listId?: string;
  status?: RecurrenceSeriesStatus;
  includeArchived?: boolean;
}

export class RecurringSeriesRepository {
  async create(
    input: Omit<IRecurringTaskSeries, "createdAt" | "updatedAt">,
    session?: ClientSession
  ): Promise<RecurringTaskSeriesDocument> {
    const [created] = await RecurringTaskSeriesModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async findByIdInWorkspace(
    workspaceId: string,
    seriesId: string,
    session?: ClientSession
  ): Promise<RecurringTaskSeriesDocument | null> {
    const q = RecurringTaskSeriesModel.findOne({ _id: seriesId, workspaceId });
    if (session) q.session(session);
    return q.exec();
  }

  async listVisibleInWorkspace(
    workspaceId: string,
    visibleSpaceIds: readonly string[],
    userId: string,
    canManageWorkspace: boolean,
    filter: ListSeriesFilter = {}
  ): Promise<RecurringTaskSeriesDocument[]> {
    const andClauses: Record<string, unknown>[] = [{ workspaceId }];

    if (!filter.includeArchived) {
      andClauses.push({ isArchived: { $ne: true } });
    }
    if (filter.status) {
      andClauses.push({ status: filter.status });
    }
    if (filter.listId) {
      andClauses.push({ listId: filter.listId });
    }
    if (filter.spaceId) {
      andClauses.push({ spaceId: filter.spaceId });
    } else if (!canManageWorkspace) {
      if (visibleSpaceIds.length > 0) {
        andClauses.push({
          $or: [
            { spaceId: { $in: visibleSpaceIds } },
            { "template.assigneeIds": userId },
            { createdById: userId },
          ],
        });
      } else {
        andClauses.push({
          $or: [
            { "template.assigneeIds": userId },
            { createdById: userId },
          ],
        });
      }
    }

    return RecurringTaskSeriesModel.find({ $and: andClauses })
      .sort({ updatedAt: -1, _id: -1 })
      .exec();
  }

  async listDueForGeneration(now: Date, limit = 100): Promise<RecurringTaskSeriesDocument[]> {
    return RecurringTaskSeriesModel.find({
      status: "ACTIVE",
      isArchived: { $ne: true },
      "generation.strategy": { $in: ["ON_SCHEDULE", "BEFORE_DUE_DATE"] },
      nextTriggerAt: { $ne: null, $lte: now },
      $or: [
        { processingLockUntil: null },
        { processingLockUntil: { $lte: now } },
      ],
    })
      .sort({ nextTriggerAt: 1, _id: 1 })
      .limit(limit)
      .exec();
  }

  async listUpcomingNotificationCandidates(
    now: Date,
    windowEnd: Date,
    limit = 100
  ): Promise<RecurringTaskSeriesDocument[]> {
    return RecurringTaskSeriesModel.find({
      status: "ACTIVE",
      isArchived: { $ne: true },
      nextDueDate: { $gt: now, $lte: windowEnd },
      $expr: {
        $lt: ["$upcomingNotifiedOccurrence", { $add: ["$generatedCount", 1] }],
      },
    })
      .sort({ nextDueDate: 1 })
      .limit(limit)
      .exec();
  }

  async claimProcessingLease(
    seriesId: string,
    lockId: string,
    now: Date,
    leaseMs = 30_000
  ): Promise<RecurringTaskSeriesDocument | null> {
    const leaseUntil = new Date(now.getTime() + leaseMs);
    return RecurringTaskSeriesModel.findOneAndUpdate(
      {
        _id: seriesId,
        status: "ACTIVE",
        isArchived: { $ne: true },
        $or: [
          { processingLockUntil: null },
          { processingLockUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          processingLockId: lockId,
          processingLockUntil: leaseUntil,
        },
      },
      { returnDocument: "after" }
    ).exec();
  }

  async releaseProcessingLease(seriesId: string, lockId: string): Promise<void> {
    await RecurringTaskSeriesModel.updateOne(
      { _id: seriesId, processingLockId: lockId },
      { $set: { processingLockId: null, processingLockUntil: null } }
    ).exec();
  }

  async markUpcomingNotified(
    seriesId: string,
    occurrenceNumber: number
  ): Promise<boolean> {
    const updated = await RecurringTaskSeriesModel.findOneAndUpdate(
      {
        _id: seriesId,
        upcomingNotifiedOccurrence: { $lt: occurrenceNumber },
      },
      { $set: { upcomingNotifiedOccurrence: occurrenceNumber } },
      { returnDocument: "after" }
    ).exec();
    return Boolean(updated);
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    seriesId: string,
    update: {
      $set?: Record<string, unknown>;
      $inc?: Record<string, number>;
    },
    session?: ClientSession
  ): Promise<RecurringTaskSeriesDocument | null> {
    const q = RecurringTaskSeriesModel.findOneAndUpdate(
      { _id: seriesId, workspaceId },
      update,
      { returnDocument: "after", runValidators: true }
    );
    if (session) q.session(session);
    return q.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    seriesId: string,
    session?: ClientSession
  ): Promise<RecurringTaskSeriesDocument | null> {
    const q = RecurringTaskSeriesModel.findOneAndDelete({
      _id: seriesId,
      workspaceId,
    });
    if (session) q.session(session);
    return q.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const q = RecurringTaskSeriesModel.deleteMany({ workspaceId });
    if (session) q.session(session);
    await q.exec();
  }
}

export const recurringSeriesRepository = new RecurringSeriesRepository();
