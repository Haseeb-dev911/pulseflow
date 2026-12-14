import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IFormSubmissionAnswer {
  fieldId: string;
  label: string;
  value: unknown;
}

export const FORM_SUBMISSION_SOURCES = ["WORKSPACE", "PUBLIC"] as const;
export type FormSubmissionSource = (typeof FORM_SUBMISSION_SOURCES)[number];

export interface IFormSubmission {
  workspaceId: mongoose.Types.ObjectId;
  formId: mongoose.Types.ObjectId;
  submittedById?: mongoose.Types.ObjectId | null;
  submitterName?: string;
  submitterEmail?: string;
  source: FormSubmissionSource;
  answers: IFormSubmissionAnswer[];
  createdTaskId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
}

export interface FormSubmissionDocument extends IFormSubmission, Document {
  _id: mongoose.Types.ObjectId;
}

export interface FormSubmissionDto {
  id: string;
  workspaceId: string;
  formId: string;
  submittedById?: string;
  submitterName?: string;
  submitterEmail?: string;
  source: FormSubmissionSource;
  answers: IFormSubmissionAnswer[];
  createdTaskId?: string;
  createdAt: string;
}

const formSubmissionAnswerSchema = new Schema<IFormSubmissionAnswer>(
  {
    fieldId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    value: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  { _id: false }
);

const formSubmissionSchema = new Schema<FormSubmissionDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    formId: {
      type: Schema.Types.ObjectId,
      ref: "Form",
      required: true,
    },
    submittedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    submitterName: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    submitterEmail: {
      type: String,
      trim: true,
      maxlength: 160,
    },
    source: {
      type: String,
      enum: FORM_SUBMISSION_SOURCES,
      default: "WORKSPACE",
    },
    answers: {
      type: [formSubmissionAnswerSchema],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 50,
        message: "A form submission cannot exceed 50 answers.",
      },
    },
    createdTaskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "form_submissions",
  }
);

formSubmissionSchema.index({ workspaceId: 1, formId: 1, createdAt: -1 });

export const FormSubmissionModel: Model<FormSubmissionDocument> =
  (mongoose.models.FormSubmission as Model<FormSubmissionDocument> | undefined) ??
  mongoose.model<FormSubmissionDocument>(
    "FormSubmission",
    formSubmissionSchema
  );

export function toFormSubmissionDto(doc: unknown): FormSubmissionDto {
  const serialized = serializeDocument<
    FormSubmissionDto & {
      submittedById?: string | null;
      createdTaskId?: string | null;
    }
  >(doc);
  if (serialized.submittedById === null) delete serialized.submittedById;
  if (serialized.createdTaskId === null) delete serialized.createdTaskId;
  serialized.source = serialized.source ?? "WORKSPACE";
  return serialized as FormSubmissionDto;
}
