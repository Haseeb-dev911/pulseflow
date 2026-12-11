import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const STATUS_CATEGORIES = [
  "NOT_STARTED",
  "ACTIVE",
  "REVIEW",
  "DONE",
  "CLOSED",
] as const;

export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export interface ICustomStatus {
  workspaceId: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId;
  name: string;
  color: string;
  category: StatusCategory;
  order: number;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomStatusDocument extends ICustomStatus, Document {
  _id: mongoose.Types.ObjectId;
}

export interface CustomStatusDto {
  id: string;
  workspaceId: string;
  spaceId?: string;
  name: string;
  color: string;
  category: StatusCategory;
  order: number;
  isDefault: boolean;
}

const customStatusSchema = new Schema<CustomStatusDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 40,
    },
    color: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    category: {
      type: String,
      enum: STATUS_CATEGORIES,
      required: true,
    },
    order: {
      type: Number,
      default: 0,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "custom_statuses",
  }
);

customStatusSchema.index({ workspaceId: 1, spaceId: 1, order: 1 });

export const CustomStatusModel: Model<CustomStatusDocument> =
  (mongoose.models.CustomStatus as Model<CustomStatusDocument> | undefined) ??
  mongoose.model<CustomStatusDocument>("CustomStatus", customStatusSchema);

export function toCustomStatusDto(doc: unknown): CustomStatusDto {
  return serializeDocument<CustomStatusDto>(doc, ["createdAt", "updatedAt"]);
}
