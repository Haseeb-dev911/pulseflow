import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IFormSubmissionAnswer {
  fieldId: string;
  label: string;
  value: unknown;
}

export interface IFormSubmission {
  workspaceId: mongoose.Types.ObjectId;
  formId: mongoose.Types.ObjectId;
  submittedById?: mongoose.Types.ObjectId | null;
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
  return serialized as FormSubmissionDto;
}
