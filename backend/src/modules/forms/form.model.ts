import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const FORM_FIELD_TYPES = [
  "SHORT_TEXT",
  "LONG_TEXT",
  "EMAIL",
  "SELECT",
  "PRIORITY",
  "DATE",
  "CHECKBOX",
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export const FORM_TASK_PROPERTY_MAPPINGS = [
  "title",
  "description",
  "priority",
  "dueDate",
  "tags",
] as const;

export type FormTaskPropertyMapping =
  (typeof FORM_TASK_PROPERTY_MAPPINGS)[number];

export interface IFormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  mapsToTaskProperty?: FormTaskPropertyMapping;
}

export interface IForm {
  workspaceId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  targetListId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  isActive: boolean;
  submissionCount: number;
  fields: IFormField[];
  createdById: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface FormDocument extends IForm, Document {
  _id: mongoose.Types.ObjectId;
}

export interface FormDto {
  id: string;
  workspaceId: string;
  spaceId: string;
  targetListId: string;
  title: string;
  description: string;
  isActive: boolean;
  submissionCount: number;
  fields: IFormField[];
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

const formFieldSchema = new Schema<IFormField>(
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
      minlength: 1,
      maxlength: 150,
    },
    type: {
      type: String,
      enum: FORM_FIELD_TYPES,
      required: true,
    },
    required: {
      type: Boolean,
      default: false,
    },
    placeholder: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    options: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 100,
        },
      ],
      default: undefined,
    },
    mapsToTaskProperty: {
      type: String,
      enum: FORM_TASK_PROPERTY_MAPPINGS,
    },
  },
  { _id: false }
);

const formSchema = new Schema<FormDocument>(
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
    targetListId: {
      type: Schema.Types.ObjectId,
      ref: "List",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    submissionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fields: {
      type: [formFieldSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A form cannot exceed 50 fields.",
      },
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "forms",
  }
);

formSchema.index({ workspaceId: 1, spaceId: 1, isActive: 1 });

export const FormModel: Model<FormDocument> =
  (mongoose.models.Form as Model<FormDocument> | undefined) ??
  mongoose.model<FormDocument>("Form", formSchema);

export function toFormDto(doc: unknown): FormDto {
  return serializeDocument<FormDto>(doc);
}
