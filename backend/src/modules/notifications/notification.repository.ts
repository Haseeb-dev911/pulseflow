import type { ClientSession } from "mongoose";
import type {
  NotificationEntityType,
  NotificationType,
} from "../workspaces/workspace-hooks.port.js";
import {
  NotificationModel,
  type NotificationDocument,
} from "./notification.model.js";

export interface CreateNotificationRepoInput {
  workspaceId: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
}

export interface ListNotificationsFilter {
  isRead?: boolean;
  isArchived?: boolean;
}

export class NotificationRepository {
  async create(
    input: CreateNotificationRepoInput,
    session?: ClientSession
  ): Promise<NotificationDocument> {
    const [created] = await NotificationModel.create(
      [
        {
          workspaceId: input.workspaceId,
          recipientId: input.recipientId,
          actorId: input.actorId,
          type: input.type,
          title: input.title,
          message: input.message,
          entityType: input.entityType,
          entityId: input.entityId,
          metadata: input.metadata,
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async findByIdInWorkspace(
    workspaceId: string,
    notificationId: string
  ): Promise<NotificationDocument | null> {
    return NotificationModel.findOne({
      _id: notificationId,
      workspaceId,
    }).exec();
  }

  async listForRecipientPaginated(
    workspaceId: string,
    recipientId: string,
    filter: ListNotificationsFilter,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: NotificationDocument[]; total: number }> {
    const mongoFilter: Record<string, unknown> = {
      workspaceId,
      recipientId,
      isArchived: filter.isArchived ?? false,
    };

    if (filter.isRead !== undefined) {
      mongoFilter.isRead = filter.isRead;
    }

    const [items, total] = await Promise.all([
      NotificationModel.find(mongoFilter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      NotificationModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async listRecentForRecipient(
    workspaceId: string,
    recipientId: string,
    limit = 50
  ): Promise<NotificationDocument[]> {
    return NotificationModel.find({
      workspaceId,
      recipientId,
      isArchived: false,
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .exec();
  }

  async markReadById(
    notificationId: string,
    recipientId: string,
    workspaceId: string
  ): Promise<NotificationDocument | null> {
    return NotificationModel.findOneAndUpdate(
      { _id: notificationId, workspaceId, recipientId },
      { $set: { isRead: true } },
      { new: true }
    ).exec();
  }

  async markAllReadInWorkspace(
    workspaceId: string,
    recipientId: string
  ): Promise<number> {
    const result = await NotificationModel.updateMany(
      { workspaceId, recipientId, isRead: false, isArchived: false },
      { $set: { isRead: true } }
    ).exec();
    return result.modifiedCount;
  }

  async markInvitationNotificationsRead(
    userId: string,
    invitationId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = NotificationModel.updateMany(
      {
        recipientId: userId,
        type: "WORKSPACE_INVITE",
        "metadata.invitationId": invitationId,
        isRead: false,
      },
      { $set: { isRead: true } }
    );
    if (session) query.session(session);
    await query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = NotificationModel.deleteMany({ workspaceId });
    if (session) query.session(session);
    await query.exec();
  }
}

export const notificationRepository = new NotificationRepository();
