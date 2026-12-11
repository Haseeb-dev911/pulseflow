import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { WorkspaceContextData, WorkspacePlan } from "../../shared/types/common.js";
import { serializeDocument } from "../../shared/utils/serializer.js";
import { generateInitials } from "../../shared/utils/slug.js";

export interface IWorkspace {
  name: string;
  slug: string;
  description: string;
  logoColor: string;
  logoInitials: string;
  plan: WorkspacePlan;
  ownerId: mongoose.Types.ObjectId;
  defaultStatusIds: mongoose.Types.ObjectId[];
  memberCount: number;
  taskSeq: number;
  isArchived: boolean;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceDocument extends IWorkspace, Document {
  _id: mongoose.Types.ObjectId;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoColor: string;
  logoInitials: string;
  plan: WorkspacePlan;
  ownerId: string;
  defaultStatusIds: string[];
  memberCount: number;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

const workspaceSchema = new Schema<WorkspaceDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 64,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    logoColor: {
      type: String,
      default: "#6366F1",
      trim: true,
      maxlength: 20,
    },
    logoInitials: {
      type: String,
      trim: true,
      maxlength: 3,
      default: function (this: { name?: string }) {
        return generateInitials(this.name ?? "PF", 2);
      },
    },
    plan: {
      type: String,
      enum: ["FREE", "PRO", "BUSINESS", "ENTERPRISE"],
      default: "FREE",
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    defaultStatusIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "CustomStatus",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 25,
        message: "defaultStatusIds cannot exceed 25 items.",
      },
    },
    memberCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    taskSeq: {
      type: Number,
      default: 100,
      min: 0,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: "workspaces",
  }
);

workspaceSchema.index({ slug: 1 }, { unique: true });
workspaceSchema.index({ ownerId: 1 });
workspaceSchema.index({ isArchived: 1 });

export const WorkspaceModel: Model<WorkspaceDocument> =
  (mongoose.models.Workspace as Model<WorkspaceDocument> | undefined) ??
  mongoose.model<WorkspaceDocument>("Workspace", workspaceSchema);

export function toWorkspaceDto(doc: unknown): WorkspaceDto {
  return serializeDocument<WorkspaceDto>(doc, ["taskSeq"]);
}

export function toWorkspaceContextData(doc: WorkspaceDocument): WorkspaceContextData {
  return {
    id: doc._id.toString(),
    name: doc.name,
    slug: doc.slug,
    plan: doc.plan,
    ownerId: doc.ownerId.toString(),
    isArchived: doc.isArchived,
    taskSeq: doc.taskSeq,
    memberCount: doc.memberCount,
  };
}
