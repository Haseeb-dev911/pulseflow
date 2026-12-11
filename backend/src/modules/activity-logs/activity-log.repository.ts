import type { ClientSession } from "mongoose";
import type { ActivityEntityType } from "../workspaces/workspace-hooks.port.js";
import {
  ActivityLogModel,
  type ActivityLogDocument,
} from "./activity-log.model.js";

export interface CreateActivityLogInput {
  workspaceId: string;
  actorId: string;
  action: string;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

export interface ListActivityLogsFilter {
  entityType?: ActivityEntityType;
  entityId?: string;
}

export class ActivityLogRepository {
  async create(
    input: CreateActivityLogInput,
    session?: ClientSession
  ): Promise<ActivityLogDocument> {
    const [created] = await ActivityLogModel.create(
      [
        {
          workspaceId: input.workspaceId,
          actorId: input.actorId,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          summary: input.summary,
          metadata: input.metadata,
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async listPaginated(
    workspaceId: string,
    filter: ListActivityLogsFilter,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: ActivityLogDocument[]; total: number }> {
    const mongoFilter: Record<string, unknown> = { workspaceId };
    if (filter.entityType) {
      mongoFilter.entityType = filter.entityType;
    }
    if (filter.entityId) {
      mongoFilter.entityId = filter.entityId;
    }

    const [items, total] = await Promise.all([
      ActivityLogModel.find(mongoFilter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      ActivityLogModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }
}

export const activityLogRepository = new ActivityLogRepository();
