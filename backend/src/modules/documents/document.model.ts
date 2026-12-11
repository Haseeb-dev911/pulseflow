import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IDocumentRecord {
  workspaceId: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId | null;
  parentDocId?: mongoose.Types.ObjectId | null;
  title: string;
  excerpt: string;
  content: string;
  icon: string;
  tags: string[];
  authorId: mongoose.Types.ObjectId;
  collaboratorIds: mongoose.Types.ObjectId[];
  isPinned: boolean;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentRecord extends IDocumentRecord, Document {
  _id: mongoose.Types.ObjectId;
}

export interface DocumentDto {
  id: string;
  workspaceId: string;
  spaceId?: string;
  parentDocId?: string;
  title: string;
  excerpt: string;
  content: string;
  icon: string;
  tags: string[];
  authorId: string;
  collaboratorIds: string[];
  isPinned: boolean;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

const documentSchema = new Schema<DocumentRecord>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      default: null,
    },
    parentDocId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150,
    },
    excerpt: {
      type: String,
      default: "",
      trim: true,
      maxlength: 400,
    },
    content: {
      type: String,
      default: "",
      maxlength: 100000,
    },
    icon: {
      type: String,
      default: "FileText",
      trim: true,
      maxlength: 64,
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 50,
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 20,
        message: "A document cannot exceed 20 tags.",
      },
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    collaboratorIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 100,
        message: "A document cannot exceed 100 collaborators.",
      },
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: "documents",
  }
);

documentSchema.index({ workspaceId: 1, spaceId: 1, updatedAt: -1 });
documentSchema.index({
  workspaceId: 1,
  title: "text",
  excerpt: "text",
  tags: "text",
});

export const DocumentModel: Model<DocumentRecord> =
  (mongoose.models.Document as Model<DocumentRecord> | undefined) ??
  mongoose.model<DocumentRecord>("Document", documentSchema);

export function toDocumentDto(doc: unknown): DocumentDto {
  const serialized = serializeDocument<
    DocumentDto & { spaceId?: string | null; parentDocId?: string | null }
  >(doc);
  if (serialized.spaceId === null) delete serialized.spaceId;
  if (serialized.parentDocId === null) delete serialized.parentDocId;
  return serialized as DocumentDto;
}
