import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IFormUpload {
  workspaceId: mongoose.Types.ObjectId;
  formId: mongoose.Types.ObjectId;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url: string;
  uploadedById?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FormUploadDocument extends IFormUpload, Document {
  _id: mongoose.Types.ObjectId;
}

export interface FormUploadDto {
  id: string;
  formId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: "LOCAL" | "CLOUDINARY";
  url: string;
  createdAt: string;
}

const formUploadSchema = new Schema<FormUploadDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    formId: {
      type: Schema.Types.ObjectId,
      ref: "Form",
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
      maxlength: 120,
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
    uploadedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "form_uploads",
  }
);

formUploadSchema.index({ workspaceId: 1, formId: 1, createdAt: -1 });

export const FormUploadModel: Model<FormUploadDocument> =
  (mongoose.models.FormUpload as Model<FormUploadDocument> | undefined) ??
  mongoose.model<FormUploadDocument>("FormUpload", formUploadSchema);

export function toFormUploadDto(doc: unknown): FormUploadDto {
  const serialized = serializeDocument<
    FormUploadDto & {
      storageKey?: string;
      workspaceId?: string;
      uploadedById?: string | null;
    }
  >(doc);
  delete serialized.storageKey;
  delete serialized.workspaceId;
  delete serialized.uploadedById;
  return serialized;
}
