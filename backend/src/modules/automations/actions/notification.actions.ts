import { env } from "../../../config/env.js";
import { emailService } from "../../../infrastructure/email/email.service.js";
import { logger } from "../../../infrastructure/logging/logger.js";
import { membershipRepository } from "../../memberships/membership.repository.js";
import { createNotification } from "../../notifications/notification.service.js";
import { userRepository } from "../../users/user.repository.js";
import type {
  NotificationEntityType,
  NotificationType,
} from "../../workspaces/workspace-hooks.port.js";

export async function notifyRecipientsAction(params: {
  workspaceId: string;
  actorId: string;
  recipientIds: readonly string[];
  excludeActor?: boolean;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
  sendEmail?: boolean;
}): Promise<number> {
  const uniqueIds = Array.from(new Set(params.recipientIds)).filter(
    (id) => Boolean(id) && (!params.excludeActor || id !== params.actorId)
  );
  if (uniqueIds.length === 0) return 0;

  await Promise.all(
    uniqueIds.map((recipientId) =>
      createNotification({
        workspaceId: params.workspaceId,
        recipientId,
        actorId: params.actorId,
        type: params.type,
        title: params.title,
        message: params.message,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: {
          automation: true,
          ...(params.metadata ?? {}),
        },
      })
    )
  );

  if (params.sendEmail) {
    try {
      const users = await userRepository.findByIds(uniqueIds);
      await Promise.allSettled(
        users.map((u) =>
          emailService.sendMail({
            to: u.email,
            subject: `[PulseFlow] ${params.title}`,
            text: `${params.title}\n\n${params.message}\n\nOpen workspace: ${env.CLIENT_URL}`,
            html: `<p><strong>${params.title}</strong></p><p>${params.message}</p><p><a href="${env.CLIENT_URL}">Open PulseFlow</a></p>`,
          })
        )
      );
    } catch (err) {
      logger.warn(
        {
          workspaceId: params.workspaceId,
          err: err instanceof Error ? err.message : String(err),
        },
        "Automation email delivery skipped due to error"
      );
    }
  }

  return uniqueIds.length;
}

export async function notifyWorkspaceManagersAction(params: {
  workspaceId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
  sendEmail?: boolean;
}): Promise<number> {
  const memberships = await membershipRepository.findAllActiveInWorkspace(
    params.workspaceId
  );
  const managerIds = memberships
    .filter(
      (m) => m.role === "OWNER" || m.role === "ADMIN" || m.role === "MANAGER"
    )
    .map((m) => m.userId.toString());

  return notifyRecipientsAction({
    ...params,
    recipientIds: managerIds,
    excludeActor: false,
  });
}
