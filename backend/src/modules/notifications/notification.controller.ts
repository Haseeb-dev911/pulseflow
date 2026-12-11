import type { NextFunction, Request, Response } from "express";
import { getValidatedParams, getValidatedQuery } from "../../middleware/validate.js";
import { sendPaginated, sendSuccess } from "../../shared/utils/response.js";
import { notificationService } from "./notification.service.js";
import type { ListNotificationsQueryDto } from "./notification.validation.js";

export async function listNotificationsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = getValidatedQuery<ListNotificationsQueryDto>(req);
    const { items, meta } = await notificationService.listNotifications(
      req.workspace!.id,
      req.user!.id,
      query
    );
    sendPaginated(res, items, meta, "Notifications retrieved successfully.");
  } catch (err) {
    next(err);
  }
}

export async function markNotificationReadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { notificationId } = getValidatedParams<{
      workspaceId: string;
      notificationId: string;
    }>(req);
    const notification = await notificationService.markAsRead(
      req.workspace!.id,
      req.user!.id,
      notificationId
    );
    sendSuccess(res, { notification }, "Notification marked as read.");
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsReadController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await notificationService.markAllAsRead(
      req.workspace!.id,
      req.user!.id
    );
    sendSuccess(res, result, "All notifications marked as read.");
  } catch (err) {
    next(err);
  }
}
