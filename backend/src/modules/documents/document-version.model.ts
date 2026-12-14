import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IDocumentVersion {
  workspaceId: mongoose.Types.ObjectId;
  docId: mongoose.Types.ObjectId;
  versionNumber: number;
  title: string;
  content: string;
  excerpt: string;
  editorId: mongoose.Types.ObjectId;
  changeSummary: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentVersionRecord extends IDocumentVersion, Document {
  _id: mongoose.Types.ObjectId;
}

export interface DocumentVersionDto {
  id: string;
  workspaceId: string;
  docId: string;
  versionNumber: number;
  title: string;
  content: string;
  excerpt: string;
  editorId: string;
  changeSummary: string;
  createdAt: string;
  updatedAt: string;
}

const documentVersionSchema = new Schema<DocumentVersionRecord>(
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
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    content: {
      type: String,
      default: "",
      maxlength: 500000,
    },
    excerpt: {
      type: String,
      default: "",
      maxlength: 400,
    },
    editorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    changeSummary: {
      type: String,
      default: "Document updated",
      trim: true,
      maxlength: 200,
    },
  },
  {
    timestamps: true,
    collection: "document_versions",
  }
);

documentVersionSchema.index({ workspaceId: 1, docId: 1, versionNumber: -1 });

export const DocumentVersionModel: Model<DocumentVersionRecord> =
  (mongoose.models.DocumentVersion as Model<DocumentVersionRecord> | undefined) ??
  mongoose.model<DocumentVersionRecord>("DocumentVersion", documentVersionSchema);

export function toDocumentVersionDto(doc: unknown): DocumentVersionDto {
  return serializeDocument<DocumentVersionDto>(doc);
}
