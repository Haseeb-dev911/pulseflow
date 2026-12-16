import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";
import { VIEW_TYPES, type ViewType } from "../spaces/space.model.js";

export interface IList {
  workspaceId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  folderId?: mongoose.Types.ObjectId | null;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  enabledViews?: ViewType[];
  statusIds: mongoose.Types.ObjectId[];
  taskCount: number;
  order: number;
  isArchived: boolean;
  archivedAt?: Date;
  createdById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListDocument extends IList, Document {
  _id: mongoose.Types.ObjectId;
}

export interface ListDto {
  id: string;
  workspaceId: string;
  spaceId: string;
  folderId?: string;
  name: string;
  description?: string;
  color?: string;
  defaultView: ViewType;
  enabledViews?: ViewType[];
  statusIds: string[];
  taskCount: number;
  order: number;
  isArchived: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}

const listSchema = new Schema<ListDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      required: true,
    },
    folderId: {
      type: Schema.Types.ObjectId,
      ref: "Folder",
      default: null,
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
      trim: true,
      maxlength: 500,
    },
    color: {
      type: String,
      trim: true,
      maxlength: 20,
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
        message: "A list cannot exceed 25 statuses.",
      },
    },
    taskCount: {
      type: Number,
      default: 0,
      min: 0,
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
    collection: "lists",
  }
);

listSchema.index({
  workspaceId: 1,
  spaceId: 1,
  folderId: 1,
  isArchived: 1,
  order: 1,
});

export const ListModel: Model<ListDocument> =
  (mongoose.models.List as Model<ListDocument> | undefined) ??
  mongoose.model<ListDocument>("List", listSchema);

export function toListDto(doc: unknown): ListDto {
  const serialized = serializeDocument<ListDto & { folderId?: string | null }>(
    doc,
    ["updatedAt"]
  );
  if (serialized.folderId === null) {
    delete serialized.folderId;
  }
  return serialized as ListDto;
}
