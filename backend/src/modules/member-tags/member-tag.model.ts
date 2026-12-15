import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IMemberTag {
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  color: string;
  description: string;
  createdById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemberTagDocument extends IMemberTag, Document {
  _id: mongoose.Types.ObjectId;
}

export interface MemberTagDto {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  color: string;
  description: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

const memberTagSchema = new Schema<MemberTagDocument>(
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
      maxlength: 40,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    color: {
      type: String,
      default: "#6366F1",
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 160,
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "member_tags",
  }
);

memberTagSchema.index({ workspaceId: 1, slug: 1 }, { unique: true });
memberTagSchema.index({ workspaceId: 1, name: 1 });

export const MemberTagModel: Model<MemberTagDocument> =
  (mongoose.models.MemberTag as Model<MemberTagDocument> | undefined) ??
  mongoose.model<MemberTagDocument>("MemberTag", memberTagSchema);

export function toMemberTagDto(doc: unknown): MemberTagDto {
  return serializeDocument<MemberTagDto>(doc);
}
