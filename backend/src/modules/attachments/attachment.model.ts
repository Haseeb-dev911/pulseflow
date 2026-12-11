import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { StorageProviderType } from "../../infrastructure/storage/index.js";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IAttachment {
  workspaceId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: StorageProviderType;
  url: string;
  uploadedById: mongoose.Types.ObjectId;
  uploadedAt: Date;
}

export interface AttachmentDocument extends IAttachment, Document {
  _id: mongoose.Types.ObjectId;
}

export interface AttachmentDto {
  id: string;
  workspaceId: string;
  taskId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: StorageProviderType;
  url: string;
  uploadedById: string;
  uploadedAt: string;
}

const attachmentSchema = new Schema<AttachmentDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    storageKey: {
      type: String,
      required: true,
      select: false,
    },
    storageProvider: {
      type: String,
      enum: ["LOCAL", "CLOUDINARY"],
      default: "LOCAL",
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    uploadedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    collection: "attachments",
  }
);

attachmentSchema.index({ workspaceId: 1, taskId: 1, uploadedAt: -1 });

export const AttachmentModel: Model<AttachmentDocument> =
  (mongoose.models.Attachment as Model<AttachmentDocument> | undefined) ??
  mongoose.model<AttachmentDocument>("Attachment", attachmentSchema);

export function toAttachmentDto(doc: unknown): AttachmentDto {
  return serializeDocument<AttachmentDto>(doc);
}
