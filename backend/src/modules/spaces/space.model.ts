import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const VIEW_TYPES = [
  "LIST",
  "BOARD",
  "CALENDAR",
  "TIMELINE",
  "TABLE",
] as const;

export type ViewType = (typeof VIEW_TYPES)[number];

export interface ISpace {
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  color: string;
  icon: string;
  isPrivate: boolean;
  memberIds: mongoose.Types.ObjectId[];
  defaultView: ViewType;
  enabledViews?: ViewType[];
  statusIds: mongoose.Types.ObjectId[];
  order: number;
  isArchived: boolean;
  archivedAt?: Date;
  createdById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface SpaceDocument extends ISpace, Document {
  _id: mongoose.Types.ObjectId;
}

export interface SpaceDto {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  isPrivate: boolean;
  memberIds: string[];
  defaultView: ViewType;
  enabledViews?: ViewType[];
  statusIds: string[];
  order: number;
  isArchived: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}

const spaceSchema = new Schema<SpaceDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 64,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    color: {
      type: String,
      default: "#6366F1",
      trim: true,
      maxlength: 20,
    },
    icon: {
      type: String,
      default: "Layers",
      trim: true,
      maxlength: 64,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    memberIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 500,
        message: "A space cannot exceed 500 members.",
      },
    },
    defaultView: {
      type: String,
      enum: VIEW_TYPES,
      default: "LIST",
    },
    enabledViews: {
      type: [
        {
          type: String,
          enum: VIEW_TYPES,
        },
      ],
      default: ["LIST", "BOARD", "CALENDAR", "TIMELINE"],
    },
    statusIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "CustomStatus",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 25,
        message: "A space cannot exceed 25 statuses.",
      },
    },
    order: {
      type: Number,
      default: 0,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
      type: Date,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "spaces",
  }
);

spaceSchema.index({ workspaceId: 1, isArchived: 1, order: 1 });
spaceSchema.index({ workspaceId: 1, memberIds: 1 });

export const SpaceModel: Model<SpaceDocument> =
  (mongoose.models.Space as Model<SpaceDocument> | undefined) ??
  mongoose.model<SpaceDocument>("Space", spaceSchema);

export function toSpaceDto(doc: unknown): SpaceDto {
  return serializeDocument<SpaceDto>(doc, ["updatedAt"]);
}
