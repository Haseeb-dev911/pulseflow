import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IPasswordResetToken {
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
}

export interface PasswordResetTokenDocument
  extends IPasswordResetToken,
    Document {
  _id: mongoose.Types.ObjectId;
}

const passwordResetTokenSchema = new Schema<PasswordResetTokenDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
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
    collection: "password_reset_tokens",
  }
);

passwordResetTokenSchema.index({ tokenHash: 1 }, { unique: true });
passwordResetTokenSchema.index({ userId: 1, createdAt: -1 });
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

export const PasswordResetTokenModel: Model<PasswordResetTokenDocument> =
  (mongoose.models.PasswordResetToken as
    | Model<PasswordResetTokenDocument>
    | undefined) ??
  mongoose.model<PasswordResetTokenDocument>(
    "PasswordResetToken",
    passwordResetTokenSchema
  );
