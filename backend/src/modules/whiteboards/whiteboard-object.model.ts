import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const WHITEBOARD_OBJECT_TYPES = [
  "STICKY",
  "RECTANGLE",
  "CIRCLE",
  "TEXT",
  "LINE",
  "ARROW",
  "CONNECTOR",
  "FREEHAND",
  "ENTITY_CARD",
] as const;

export type WhiteboardObjectType = (typeof WHITEBOARD_OBJECT_TYPES)[number];

export const WHITEBOARD_ENTITY_KINDS = ["TASK", "GOAL", "DOC", "USER"] as const;
export type WhiteboardEntityKind = (typeof WHITEBOARD_ENTITY_KINDS)[number];

export interface IWhiteboardPoint {
  x: number;
  y: number;
}

export interface IWhiteboardEntityRef {
  kind: WhiteboardEntityKind;
  entityId: string;
}

export interface IWhiteboardObject {
  workspaceId: mongoose.Types.ObjectId;
  whiteboardId: mongoose.Types.ObjectId;
  clientId: string;
  type: WhiteboardObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  x2?: number;
  y2?: number;
  fromObjectId?: string;
  toObjectId?: string;
  points?: IWhiteboardPoint[];
  text?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  fontSize?: number;
  groupId?: string;
  zIndex: number;
  entityRef?: IWhiteboardEntityRef;
  createdById: mongoose.Types.ObjectId;
  updatedById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface WhiteboardObjectDocument extends IWhiteboardObject, Document {
  _id: mongoose.Types.ObjectId;
}

export interface WhiteboardObjectDto {
  id: string;
  workspaceId: string;
  whiteboardId: string;
  clientId: string;
  type: WhiteboardObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  x2?: number;
  y2?: number;
  fromObjectId?: string;
  toObjectId?: string;
  points?: IWhiteboardPoint[];
  text?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  fontSize?: number;
  groupId?: string;
  zIndex: number;
  entityRef?: IWhiteboardEntityRef;
  createdById: string;
  updatedById: string;
  createdAt: string;
  updatedAt: string;
}

const pointSchema = new Schema<IWhiteboardPoint>(
  {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
  },
  { _id: false }
);

const entityRefSchema = new Schema<IWhiteboardEntityRef>(
  {
    kind: { type: String, enum: WHITEBOARD_ENTITY_KINDS, required: true },
    entityId: { type: String, required: true, trim: true, maxlength: 64 },
  },
  { _id: false }
);

const whiteboardObjectSchema = new Schema<WhiteboardObjectDocument>(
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
    clientId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    type: {
      type: String,
      enum: WHITEBOARD_OBJECT_TYPES,
      required: true,
    },
    x: { type: Number, required: true, default: 0 },
    y: { type: Number, required: true, default: 0 },
    width: { type: Number, required: true, default: 160 },
    height: { type: Number, required: true, default: 120 },
    x2: { type: Number },
    y2: { type: Number },
    fromObjectId: { type: String, trim: true, maxlength: 80 },
    toObjectId: { type: String, trim: true, maxlength: 80 },
    points: {
      type: [pointSchema],
      default: undefined,
      validate: {
        validator: (arr: unknown[] | undefined) => !arr || arr.length <= 2000,
        message: "A freehand path cannot exceed 2000 points.",
      },
    },
    text: { type: String, maxlength: 4000 },
    fillColor: { type: String, trim: true, maxlength: 32 },
    strokeColor: { type: String, trim: true, maxlength: 32 },
    strokeWidth: { type: Number, min: 1, max: 24, default: 2 },
    fontSize: { type: Number, min: 10, max: 72, default: 14 },
    groupId: { type: String, trim: true, maxlength: 80 },
    zIndex: { type: Number, default: 0 },
    entityRef: { type: entityRefSchema, default: undefined },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "whiteboard_objects",
  }
);

whiteboardObjectSchema.index(
  { workspaceId: 1, whiteboardId: 1, clientId: 1 },
  { unique: true }
);
whiteboardObjectSchema.index({ workspaceId: 1, whiteboardId: 1, zIndex: 1 });

export const WhiteboardObjectModel: Model<WhiteboardObjectDocument> =
  (mongoose.models
    .WhiteboardObject as Model<WhiteboardObjectDocument> | undefined) ??
  mongoose.model<WhiteboardObjectDocument>(
    "WhiteboardObject",
    whiteboardObjectSchema
  );

export function toWhiteboardObjectDto(doc: unknown): WhiteboardObjectDto {
  return serializeDocument<WhiteboardObjectDto>(doc);
}
