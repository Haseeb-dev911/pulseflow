import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const DOC_VISIBILITIES = ["WORKSPACE", "PRIVATE"] as const;
export type DocVisibility = (typeof DOC_VISIBILITIES)[number];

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
  linkedTaskIds: mongoose.Types.ObjectId[];
  lastEditedById?: mongoose.Types.ObjectId | null;
  versionNumber: number;
  visibility: DocVisibility;
  isPinned: boolean;
  isPublished: boolean;
  isArchived: boolean;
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
  linkedTaskIds: string[];
  lastEditedById?: string;
  versionNumber: number;
  visibility: DocVisibility;
  isPinned: boolean;
  isPublished: boolean;
  isArchived: boolean;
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
      maxlength: 500000,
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
    linkedTaskIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "Task",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 100,
        message: "A document cannot link more than 100 tasks.",
      },
    },
    lastEditedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    versionNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    visibility: {
      type: String,
      enum: DOC_VISIBILITIES,
      default: "WORKSPACE",
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "documents",
  }
);

documentSchema.index({ workspaceId: 1, spaceId: 1, updatedAt: -1 });
documentSchema.index({ workspaceId: 1, isArchived: 1, updatedAt: -1 });
documentSchema.index({ workspaceId: 1, visibility: 1, authorId: 1 });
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
    DocumentDto & {
      spaceId?: string | null;
      parentDocId?: string | null;
      lastEditedById?: string | null;
    }
  >(doc);
  if (serialized.spaceId === null) delete serialized.spaceId;
  if (serialized.parentDocId === null) delete serialized.parentDocId;
  if (serialized.lastEditedById === null) delete serialized.lastEditedById;
  serialized.linkedTaskIds = serialized.linkedTaskIds ?? [];
  serialized.versionNumber = serialized.versionNumber ?? 1;
  serialized.visibility = serialized.visibility ?? "WORKSPACE";
  serialized.isArchived = Boolean(serialized.isArchived);
  return serialized as DocumentDto;
}
