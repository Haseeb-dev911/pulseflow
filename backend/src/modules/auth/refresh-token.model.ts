import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IRefreshToken {
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  familyId: string;
  replacedByTokenHash?: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt: Date;
}

export interface RefreshTokenDocument extends IRefreshToken, Document {
  _id: mongoose.Types.ObjectId;
}

const refreshTokenSchema = new Schema<RefreshTokenDocument>(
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
    familyId: {
      type: String,
      required: true,
    },
    replacedByTokenHash: {
      type: String,
    },
    userAgent: {
      type: String,
      maxlength: 512,
    },
    ipAddress: {
      type: String,
      maxlength: 128,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "refresh_tokens",
  }
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ userId: 1, revokedAt: 1 });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 2592000 });

export const RefreshTokenModel: Model<RefreshTokenDocument> =
  (mongoose.models.RefreshToken as Model<RefreshTokenDocument> | undefined) ??
  mongoose.model<RefreshTokenDocument>("RefreshToken", refreshTokenSchema);
