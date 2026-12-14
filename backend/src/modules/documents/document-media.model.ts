import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IDocumentMedia {
  workspaceId: mongoose.Types.ObjectId;
  docId: mongoose.Types.ObjectId;
  uploaderId: mongoose.Types.ObjectId;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentMediaRecord extends IDocumentMedia, Document {
  _id: mongoose.Types.ObjectId;
}

export interface DocumentMediaDto {
  id: string;
  workspaceId: string;
  docId: string;
  uploaderId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url: string;
  createdAt: string;
  updatedAt: string;
}

const documentMediaSchema = new Schema<DocumentMediaRecord>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    docId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    uploaderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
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
      maxlength: 100,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 512,
    },
    storageProvider: {
      type: String,
      enum: ["LOCAL", "CLOUDINARY"],
      required: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1024,
    },
  },
  {
    timestamps: true,
    collection: "document_media",
  }
);

documentMediaSchema.index({ workspaceId: 1, docId: 1, createdAt: -1 });

export const DocumentMediaModel: Model<DocumentMediaRecord> =
  (mongoose.models.DocumentMedia as Model<DocumentMediaRecord> | undefined) ??
  mongoose.model<DocumentMediaRecord>("DocumentMedia", documentMediaSchema);

export function toDocumentMediaDto(doc: unknown): DocumentMediaDto {
  const serialized = serializeDocument<
    DocumentMediaDto & { storageKey?: string }
  >(doc);
  delete serialized.storageKey;
  return serialized;
}
