import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IWhiteboardSnapshot {
  workspaceId: mongoose.Types.ObjectId;
  whiteboardId: mongoose.Types.ObjectId;
  title: string;
  createdById: mongoose.Types.ObjectId;
  objectCount: number;
  objectsPayload: Record<string, unknown>[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WhiteboardSnapshotDocument
  extends IWhiteboardSnapshot,
    Document {
  _id: mongoose.Types.ObjectId;
}

export interface WhiteboardSnapshotDto {
  id: string;
  workspaceId: string;
  whiteboardId: string;
  title: string;
  createdById: string;
  objectCount: number;
  createdAt: string;
  updatedAt: string;
}

const whiteboardSnapshotSchema = new Schema<WhiteboardSnapshotDocument>(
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
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    objectCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    objectsPayload: {
      type: Schema.Types.Mixed,
      default: [],
    },
  },
  {
    timestamps: true,
    collection: "whiteboard_snapshots",
  }
);

whiteboardSnapshotSchema.index({ workspaceId: 1, whiteboardId: 1, createdAt: -1 });

export const WhiteboardSnapshotModel: Model<WhiteboardSnapshotDocument> =
  (mongoose.models
    .WhiteboardSnapshot as Model<WhiteboardSnapshotDocument> | undefined) ??
  mongoose.model<WhiteboardSnapshotDocument>(
    "WhiteboardSnapshot",
    whiteboardSnapshotSchema
  );

export function toWhiteboardSnapshotDto(doc: unknown): WhiteboardSnapshotDto {
  const serialized = serializeDocument<
    WhiteboardSnapshotDto & { objectsPayload?: unknown }
  >(doc);
  delete serialized.objectsPayload;
  return serialized;
}
