import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IWhiteboardComment {
  workspaceId: mongoose.Types.ObjectId;
  whiteboardId: mongoose.Types.ObjectId;
  objectId?: string;
  x?: number;
  y?: number;
  authorId: mongoose.Types.ObjectId;
  body: string;
  resolved: boolean;
  resolvedById?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WhiteboardCommentDocument
  extends IWhiteboardComment,
    Document {
  _id: mongoose.Types.ObjectId;
}

export interface WhiteboardCommentDto {
  id: string;
  workspaceId: string;
  whiteboardId: string;
  objectId?: string;
  x?: number;
  y?: number;
  authorId: string;
  body: string;
  resolved: boolean;
  resolvedById?: string;
  createdAt: string;
  updatedAt: string;
}

const whiteboardCommentSchema = new Schema<WhiteboardCommentDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    whiteboardId: {
      type: Schema.Types.ObjectId,
      ref: "Whiteboard",
      required: true,
    },
    objectId: { type: String, trim: true, maxlength: 80 },
    x: { type: Number },
    y: { type: Number },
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
      maxlength: 4000,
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
  },
  {
    timestamps: true,
    collection: "whiteboard_comments",
  }
);

whiteboardCommentSchema.index({ workspaceId: 1, whiteboardId: 1, createdAt: 1 });

export const WhiteboardCommentModel: Model<WhiteboardCommentDocument> =
  (mongoose.models
    .WhiteboardComment as Model<WhiteboardCommentDocument> | undefined) ??
  mongoose.model<WhiteboardCommentDocument>(
    "WhiteboardComment",
    whiteboardCommentSchema
  );

export function toWhiteboardCommentDto(doc: unknown): WhiteboardCommentDto {
  const serialized = serializeDocument<
    WhiteboardCommentDto & { resolvedById?: string | null }
  >(doc);
  if (serialized.resolvedById === null) delete serialized.resolvedById;
  return serialized as WhiteboardCommentDto;
}
