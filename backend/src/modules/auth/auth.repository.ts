import type { ClientSession } from "mongoose";
import {
  EmailVerificationTokenModel,
  type EmailVerificationTokenDocument,
} from "./email-verification-token.model.js";
import {
  PasswordResetTokenModel,
  type PasswordResetTokenDocument,
} from "./password-reset-token.model.js";
import {
  RefreshTokenModel,
  type RefreshTokenDocument,
} from "./refresh-token.model.js";

export interface CreateRefreshTokenInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
}

export interface CreateEmailVerificationInput {
  userId: string;
  email: string;
  tokenHash: string;
  otpHash: string;
  expiresAt: Date;
}

export interface CreatePasswordResetInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export class AuthRepository {
  async createRefreshToken(
    input: CreateRefreshTokenInput,
    session?: ClientSession
  ): Promise<RefreshTokenDocument> {
    const [created] = await RefreshTokenModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async findRefreshTokenByHash(
    tokenHash: string
  ): Promise<RefreshTokenDocument | null> {
    return RefreshTokenModel.findOne({ tokenHash }).exec();
  }

  async rotateRefreshTokenAtomically(
    tokenId: string,
    replacedByTokenHash: string
  ): Promise<RefreshTokenDocument | null> {
    return RefreshTokenModel.findOneAndUpdate(
      { _id: tokenId, revokedAt: null },
      { $set: { revokedAt: new Date(), replacedByTokenHash } },
      { new: true }
    ).exec();
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await RefreshTokenModel.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    ).exec();
  }

  async revokeAllUserRefreshTokens(
    userId: string,
    exceptTokenHash?: string,
    session?: ClientSession
  ): Promise<void> {
    const filter: Record<string, unknown> = { userId, revokedAt: null };
    if (exceptTokenHash) {
      filter.tokenHash = { $ne: exceptTokenHash };
    }
    await RefreshTokenModel.updateMany(
      filter,
      { $set: { revokedAt: new Date() } },
      session ? { session } : undefined
    ).exec();
  }

  async invalidatePendingEmailVerifications(
    userId: string,
    session?: ClientSession
  ): Promise<void> {
    await EmailVerificationTokenModel.updateMany(
      { userId, consumedAt: null },
      { $set: { consumedAt: new Date() } },
      session ? { session } : undefined
    ).exec();
  }

  async createEmailVerificationToken(
    input: CreateEmailVerificationInput,
    session?: ClientSession
  ): Promise<EmailVerificationTokenDocument> {
    const [created] = await EmailVerificationTokenModel.create(
      [
        {
          ...input,
          email: input.email.toLowerCase().trim(),
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async findEmailVerificationByTokenHash(
    tokenHash: string
  ): Promise<EmailVerificationTokenDocument | null> {
    return EmailVerificationTokenModel.findOne({ tokenHash }).exec();
  }

  async findLatestPendingEmailVerificationByEmail(
    email: string
  ): Promise<EmailVerificationTokenDocument | null> {
    return EmailVerificationTokenModel.findOne({
      email: email.toLowerCase().trim(),
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .exec();
  }

  async incrementEmailVerificationAttempts(
    tokenId: string
  ): Promise<EmailVerificationTokenDocument | null> {
    return EmailVerificationTokenModel.findByIdAndUpdate(
      tokenId,
      { $inc: { attempts: 1 } },
      { new: true }
    ).exec();
  }

  async consumeEmailVerificationToken(
    tokenId: string,
    session?: ClientSession
  ): Promise<EmailVerificationTokenDocument | null> {
    const query = EmailVerificationTokenModel.findOneAndUpdate(
      { _id: tokenId, consumedAt: null },
      { $set: { consumedAt: new Date() } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async invalidatePendingPasswordResets(userId: string): Promise<void> {
    await PasswordResetTokenModel.updateMany(
      { userId, consumedAt: null },
      { $set: { consumedAt: new Date() } }
    ).exec();
  }

  async createPasswordResetToken(
    input: CreatePasswordResetInput
  ): Promise<PasswordResetTokenDocument> {
    return PasswordResetTokenModel.create(input);
  }

  async findPasswordResetByTokenHash(
    tokenHash: string
  ): Promise<PasswordResetTokenDocument | null> {
    return PasswordResetTokenModel.findOne({ tokenHash }).exec();
  }

  async consumePasswordResetToken(
    tokenId: string,
    session?: ClientSession
  ): Promise<PasswordResetTokenDocument | null> {
    const query = PasswordResetTokenModel.findOneAndUpdate(
      { _id: tokenId, consumedAt: null },
      { $set: { consumedAt: new Date() } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }
}

export const authRepository = new AuthRepository();
