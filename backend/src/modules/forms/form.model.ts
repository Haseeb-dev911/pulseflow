import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const FORM_FIELD_TYPES = [
  "SHORT_TEXT",
  "LONG_TEXT",
  "EMAIL",
  "NUMBER",
  "PHONE",
  "URL",
  "SELECT",
  "DROPDOWN",
  "MULTI_SELECT",
  "RADIO",
  "PRIORITY",
  "DATE",
  "CHECKBOX",
  "YES_NO",
  "FILE_UPLOAD",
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

export interface IFormFieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface IFormField {
  id: string;
  label: string;
  description?: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  validation?: IFormFieldValidation;
  mapsToTaskProperty?: FormTaskPropertyMapping;
}

export interface IForm {
  workspaceId: mongoose.Types.ObjectId;
  spaceId: mongoose.Types.ObjectId;
  targetListId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  publicSlug: string;
  isActive: boolean;
  isPublished: boolean;
  isArchived: boolean;
  autoCreateTask: boolean;
  confirmationMessage: string;
  accentColor: string;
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
  publicSlug: string;
  isActive: boolean;
  isPublished: boolean;
  isArchived: boolean;
  autoCreateTask: boolean;
  confirmationMessage: string;
  accentColor: string;
  submissionCount: number;
  fields: IFormField[];
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Sanitized schema safe for unauthenticated public intake pages.
 * Deliberately strips workspaceId, spaceId, targetListId, createdById, and internal counts.
 */
export interface PublicFormDto {
  id: string;
  publicSlug: string;
  title: string;
  description: string;
  confirmationMessage: string;
  accentColor: string;
  fields: IFormField[];
}

const formFieldValidationSchema = new Schema<IFormFieldValidation>(
  {
    minLength: { type: Number, min: 0, max: 10000 },
    maxLength: { type: Number, min: 1, max: 20000 },
    min: { type: Number },
    max: { type: Number },
    pattern: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false }
);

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
    description: {
      type: String,
      trim: true,
      maxlength: 400,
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
    validation: {
      type: formFieldValidationSchema,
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
    publicSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    autoCreateTask: {
      type: Boolean,
      default: true,
    },
    confirmationMessage: {
      type: String,
      default: "Thank you! Your submission has been received.",
      trim: true,
      maxlength: 400,
    },
    accentColor: {
      type: String,
      default: "#6366f1",
      trim: true,
      maxlength: 24,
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
formSchema.index({ publicSlug: 1 }, { unique: true });

export const FormModel: Model<FormDocument> =
  (mongoose.models.Form as Model<FormDocument> | undefined) ??
  mongoose.model<FormDocument>("Form", formSchema);

export function toFormDto(doc: unknown): FormDto {
  const serialized = serializeDocument<FormDto>(doc);
  serialized.isPublished = Boolean(serialized.isPublished);
  serialized.isArchived = Boolean(serialized.isArchived);
  serialized.autoCreateTask = serialized.autoCreateTask ?? true;
  serialized.confirmationMessage =
    serialized.confirmationMessage ||
    "Thank you! Your submission has been received.";
  serialized.accentColor = serialized.accentColor || "#6366f1";
  serialized.publicSlug = serialized.publicSlug || serialized.id;
  return serialized;
}

export function toPublicFormDto(doc: FormDocument): PublicFormDto {
  const dto = toFormDto(doc);
  return {
    id: dto.id,
    publicSlug: dto.publicSlug,
    title: dto.title,
    description: dto.description,
    confirmationMessage: dto.confirmationMessage,
    accentColor: dto.accentColor,
    fields: dto.fields,
  };
}
