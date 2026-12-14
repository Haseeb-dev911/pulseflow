import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IDocumentComment {
  workspaceId: mongoose.Types.ObjectId;
  docId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  body: string;
  quote?: string;
  resolved: boolean;
  resolvedById?: mongoose.Types.ObjectId | null;
  mentions: mongoose.Types.ObjectId[];
  isEdited: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentCommentRecord extends IDocumentComment, Document {
  _id: mongoose.Types.ObjectId;
}

export interface DocumentCommentDto {
  id: string;
  workspaceId: string;
  docId: string;
  authorId: string;
  body: string;
  quote?: string;
  resolved: boolean;
  resolvedById?: string;
  mentions: string[];
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

const documentCommentSchema = new Schema<DocumentCommentRecord>(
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
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 10000,
    },
    quote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    resolved: {
      type: Boolean,
      default: false,
    },
    resolvedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    mentions: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 25,
        message: "A document comment cannot exceed 25 mentions.",
      },
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "document_comments",
  }
);

documentCommentSchema.index({ workspaceId: 1, docId: 1, createdAt: 1 });

export const DocumentCommentModel: Model<DocumentCommentRecord> =
  (mongoose.models.DocumentComment as Model<DocumentCommentRecord> | undefined) ??
  mongoose.model<DocumentCommentRecord>("DocumentComment", documentCommentSchema);

export function toDocumentCommentDto(doc: unknown): DocumentCommentDto {
  const serialized = serializeDocument<
    DocumentCommentDto & { resolvedById?: string | null }
  >(doc);
  if (serialized.resolvedById === null) delete serialized.resolvedById;
  return serialized as DocumentCommentDto;
}
