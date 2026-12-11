import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IComment {
  workspaceId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  body: string;
  mentions: mongoose.Types.ObjectId[];
  isEdited: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CommentDocument extends IComment, Document {
  _id: mongoose.Types.ObjectId;
}

export interface CommentAuthorSummary {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  avatarUrl?: string;
}

export interface CommentDto {
  id: string;
  workspaceId: string;
  taskId: string;
  authorId: string;
  body: string;
  mentions: string[];
  isEdited: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HydratedCommentDto extends CommentDto {
  author?: CommentAuthorSummary;
  taskKey?: string;
  taskTitle?: string;
}

const commentSchema = new Schema<CommentDocument>(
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
        message: "A comment cannot exceed 25 mentions.",
      },
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "comments",
  }
);

commentSchema.index({ workspaceId: 1, taskId: 1, createdAt: 1 });
commentSchema.index({ workspaceId: 1, createdAt: -1 });

export const CommentModel: Model<CommentDocument> =
  (mongoose.models.Comment as Model<CommentDocument> | undefined) ??
  mongoose.model<CommentDocument>("Comment", commentSchema);

export function toCommentDto(doc: unknown): CommentDto {
  return serializeDocument<CommentDto>(doc);
}
