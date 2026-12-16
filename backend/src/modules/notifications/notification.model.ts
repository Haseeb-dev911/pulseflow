import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import type {
  NotificationEntityType,
  NotificationType,
} from "../workspaces/workspace-hooks.port.js";

export const NOTIFICATION_TYPES: readonly NotificationType[] = [
  "TASK_ASSIGNED",
  "TASK_COMMENT",
  "TASK_STATUS_CHANGED",
  "MENTION",
  "DUE_SOON",
  "WORKSPACE_INVITE",
  "GOAL_UPDATE",
  "TASK_RECURRING_GENERATED",
  "TASK_RECURRING_UPCOMING",
  "TASK_RECURRING_ENDED",
  "TASK_RECURRING_UPDATED",
] as const;

export const NOTIFICATION_ENTITY_TYPES: readonly NotificationEntityType[] = [
  "TASK",
  "DOC",
  "GOAL",
  "WORKSPACE",
  "RECURRING_TASK",
] as const;

export interface INotification {
  workspaceId: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
  isRead: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationDocument extends INotification, Document {
  _id: mongoose.Types.ObjectId;
}

export interface NotificationDto {
  id: string;
  workspaceId: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  metadata?: Record<string, unknown>;
  isRead: boolean;
  isArchived: boolean;
  createdAt: string;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    entityType: {
      type: String,
      enum: NOTIFICATION_ENTITY_TYPES,
      required: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "notifications",
  }
);

notificationSchema.index({
  recipientId: 1,
  workspaceId: 1,
  isArchived: 1,
  isRead: 1,
  createdAt: -1,
});
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const NotificationModel: Model<NotificationDocument> =
  (mongoose.models.Notification as Model<NotificationDocument> | undefined) ??
  mongoose.model<NotificationDocument>("Notification", notificationSchema);

export function toNotificationDto(doc: unknown): NotificationDto {
  return serializeDocument<NotificationDto>(doc, ["updatedAt"]);
}
