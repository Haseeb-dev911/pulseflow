import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const WHITEBOARD_VISIBILITIES = ["WORKSPACE", "PRIVATE"] as const;
export type WhiteboardVisibility = (typeof WHITEBOARD_VISIBILITIES)[number];

export const WHITEBOARD_BACKGROUNDS = ["GRID", "DOTS", "BLANK"] as const;
export type WhiteboardBackground = (typeof WHITEBOARD_BACKGROUNDS)[number];

export interface IWhiteboard {
  workspaceId: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId | null;
  title: string;
  description: string;
  visibility: WhiteboardVisibility;
  background: WhiteboardBackground;
  authorId: mongoose.Types.ObjectId;
  collaboratorIds: mongoose.Types.ObjectId[];
  isArchived: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WhiteboardDocument extends IWhiteboard, Document {
  _id: mongoose.Types.ObjectId;
}

export interface WhiteboardDto {
  id: string;
  workspaceId: string;
  spaceId?: string;
  title: string;
  description: string;
  visibility: WhiteboardVisibility;
  background: WhiteboardBackground;
  authorId: string;
  collaboratorIds: string[];
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const whiteboardSchema = new Schema<WhiteboardDocument>(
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
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 600,
    },
    visibility: {
      type: String,
      enum: WHITEBOARD_VISIBILITIES,
      default: "WORKSPACE",
    },
    background: {
      type: String,
      enum: WHITEBOARD_BACKGROUNDS,
      default: "DOTS",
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
        message: "A whiteboard cannot exceed 100 collaborators.",
      },
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
    collection: "whiteboards",
  }
);

whiteboardSchema.index({ workspaceId: 1, spaceId: 1, isArchived: 1, updatedAt: -1 });
whiteboardSchema.index({ workspaceId: 1, visibility: 1, authorId: 1 });

export const WhiteboardModel: Model<WhiteboardDocument> =
  (mongoose.models.Whiteboard as Model<WhiteboardDocument> | undefined) ??
  mongoose.model<WhiteboardDocument>("Whiteboard", whiteboardSchema);

export function toWhiteboardDto(doc: unknown): WhiteboardDto {
  const serialized = serializeDocument<
    WhiteboardDto & { spaceId?: string | null }
  >(doc);
  if (serialized.spaceId === null) delete serialized.spaceId;
  serialized.visibility = serialized.visibility ?? "WORKSPACE";
  serialized.background = serialized.background ?? "DOTS";
  serialized.isArchived = Boolean(serialized.isArchived);
  serialized.version = serialized.version ?? 1;
  return serialized as WhiteboardDto;
}
