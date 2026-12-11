import { emitToUser } from "../../infrastructure/socket/socket.server.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import type {
  CreateNotificationInput,
  MarkInvitationNotificationsReadInput,
} from "../workspaces/workspace-hooks.port.js";
import {
  toNotificationDto,
  type NotificationDto,
} from "./notification.model.js";
import { notificationRepository } from "./notification.repository.js";
import type { ListNotificationsQueryDto } from "./notification.validation.js";

export async function createNotification(
  input: CreateNotificationInput
): Promise<void> {
  const created = await notificationRepository.create(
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
    input.session
  );

  emitToUser(input.recipientId, "notification:new", {
    notification: toNotificationDto(created),
  });
}

export async function markInvitationNotificationsRead(
  input: MarkInvitationNotificationsReadInput
): Promise<void> {
  await notificationRepository.markInvitationNotificationsRead(
    input.userId,
    input.invitationId,
    input.session
  );
}

export class NotificationService {
  async listNotifications(
    workspaceId: string,
    recipientId: string,
    query: ListNotificationsQueryDto
  ): Promise<{ items: NotificationDto[]; meta: PaginationMeta }> {
    const pagination = parsePagination({ page: query.page, limit: query.limit }, 20, 100);

    const { items, total } = await notificationRepository.listForRecipientPaginated(
      workspaceId,
      recipientId,
      {
        isRead: query.isRead,
        isArchived: query.isArchived,
      },
      { skip: pagination.skip, limit: pagination.limit }
    );

    return {
      items: items.map((doc) => toNotificationDto(doc)),
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async markAsRead(
    workspaceId: string,
    recipientId: string,
    notificationId: string
  ): Promise<NotificationDto> {
    const existing = await notificationRepository.findByIdInWorkspace(
      workspaceId,
      notificationId
    );
    if (!existing) {
      throw AppError.notFound("Notification not found.");
    }

    if (existing.recipientId.toString() !== recipientId) {
      throw AppError.forbidden("You can only mark your own notifications as read.");
    }

    const updated = await notificationRepository.markReadById(
      notificationId,
      recipientId,
      workspaceId
    );
    if (!updated) {
      throw AppError.notFound("Notification not found.");
    }

    return toNotificationDto(updated);
  }

  async markAllAsRead(
    workspaceId: string,
    recipientId: string
  ): Promise<{ updatedCount: number }> {
    const updatedCount = await notificationRepository.markAllReadInWorkspace(
      workspaceId,
      recipientId
    );
    return { updatedCount };
  }
}

export const notificationService = new NotificationService();
