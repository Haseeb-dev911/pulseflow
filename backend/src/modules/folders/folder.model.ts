import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IFolder {
  workspaceId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  color: string;
  isCollapsed: boolean;
  order: number;
  isArchived: boolean;
  archivedAt?: Date;
  createdById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface FolderDocument extends IFolder, Document {
  _id: mongoose.Types.ObjectId;
}

export interface FolderDto {
  id: string;
  workspaceId: string;
  spaceId: string;
  name: string;
  description?: string;
  color: string;
  isCollapsed: boolean;
  order: number;
  isArchived: boolean;
  archivedAt?: string;
  createdById: string;
  createdAt: string;
}

const folderSchema = new Schema<FolderDocument>(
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
      default: "#6366F1",
      trim: true,
      maxlength: 20,
    },
    isCollapsed: {
      type: Boolean,
      default: false,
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
    collection: "folders",
  }
);

folderSchema.index({ workspaceId: 1, spaceId: 1, isArchived: 1, order: 1 });

export const FolderModel: Model<FolderDocument> =
  (mongoose.models.Folder as Model<FolderDocument> | undefined) ??
  mongoose.model<FolderDocument>("Folder", folderSchema);

export function toFolderDto(doc: unknown): FolderDto {
  return serializeDocument<FolderDto>(doc, ["updatedAt"]);
}
