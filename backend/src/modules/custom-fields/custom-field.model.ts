import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const CUSTOM_FIELD_TYPES = [
  "TEXT",
  "NUMBER",
  "DROPDOWN",
  "DATE",
  "CHECKBOX",
  "URL",
  "CURRENCY",
] as const;

export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export interface ICustomFieldOption {
  id: string;
  label: string;
  color: string;
}

export interface ICustomField {
  workspaceId: mongoose.Types.ObjectId;
  spaceId?: mongoose.Types.ObjectId;
  name: string;
  type: CustomFieldType;
  description?: string;
  required: boolean;
  options: ICustomFieldOption[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomFieldDocument extends ICustomField, Document {
  _id: mongoose.Types.ObjectId;
}

export interface CustomFieldDto {
  id: string;
  workspaceId: string;
  spaceId?: string;
  name: string;
  type: CustomFieldType;
  description?: string;
  required: boolean;
  options?: ICustomFieldOption[];
  createdAt: string;
}

const customFieldOptionSchema = new Schema<ICustomFieldOption>(
  {
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    color: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
  },
  { _id: false }
);

const customFieldSchema = new Schema<CustomFieldDocument>(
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
      maxlength: 64,
    },
    type: {
      type: String,
      enum: CUSTOM_FIELD_TYPES,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    required: {
      type: Boolean,
      default: false,
    },
    options: {
      type: [customFieldOptionSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A custom field cannot exceed 50 options.",
      },
    },
  },
  {
    timestamps: true,
    collection: "custom_fields",
  }
);

customFieldSchema.index({ workspaceId: 1, spaceId: 1 });

export const CustomFieldModel: Model<CustomFieldDocument> =
  (mongoose.models.CustomField as Model<CustomFieldDocument> | undefined) ??
  mongoose.model<CustomFieldDocument>("CustomField", customFieldSchema);

export function toCustomFieldDto(doc: unknown): CustomFieldDto {
  const serialized = serializeDocument<CustomFieldDto>(doc, ["updatedAt"]);
  if (serialized.type !== "DROPDOWN" && (!serialized.options || serialized.options.length === 0)) {
    delete serialized.options;
  }
  return serialized;
}
