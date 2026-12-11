import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IEmailVerificationToken {
  userId: mongoose.Types.ObjectId;
  email: string;
  tokenHash: string;
  otpHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
}

export interface EmailVerificationTokenDocument
  extends IEmailVerificationToken,
    Document {
  _id: mongoose.Types.ObjectId;
}

const emailVerificationTokenSchema = new Schema<EmailVerificationTokenDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    consumedAt: {
      type: Date,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "email_verification_tokens",
  }
);

emailVerificationTokenSchema.index({ tokenHash: 1 }, { unique: true });
emailVerificationTokenSchema.index({ userId: 1, createdAt: -1 });
emailVerificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

export const EmailVerificationTokenModel: Model<EmailVerificationTokenDocument> =
  (mongoose.models.EmailVerificationToken as
    | Model<EmailVerificationTokenDocument>
    | undefined) ??
  mongoose.model<EmailVerificationTokenDocument>(
    "EmailVerificationToken",
    emailVerificationTokenSchema
  );
