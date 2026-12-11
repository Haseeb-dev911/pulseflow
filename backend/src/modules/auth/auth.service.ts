import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { REFRESH_TOKEN_TTL_MS } from "../../config/cookies.js";
import { env, isTest } from "../../config/env.js";
import { emailService } from "../../infrastructure/email/email.service.js";
import { logger } from "../../infrastructure/logging/logger.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import {
  generateNumericOtp,
  generateRandomToken,
  sha256,
  timingSafeCompare,
} from "../../shared/utils/crypto.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { invitationRepository } from "../invitations/invitation.repository.js";
import { toUserDto, type UserDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import { authRepository } from "./auth.repository.js";
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from "./auth.validation.js";

const BCRYPT_ROUNDS = isTest ? 10 : 12;
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const AVATAR_PALETTE = [
  "#6366F1",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#F59E0B",
  "#3B82F6",
  "#10B981",
];

function pickAvatarColor(email: string): string {
  let sum = 0;
  for (let i = 0; i < email.length; i += 1) {
    sum += email.charCodeAt(i);
  }
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length] ?? "#6366F1";
}

export interface IssuedAuthTokens {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

export interface AuthSessionResult {
  user: UserDto;
  tokens: IssuedAuthTokens;
}

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
}

export class AuthService {
  signAccessToken(userId: string): string {
    return jwt.sign(
      { sub: userId, type: "access" },
      env.JWT_ACCESS_SECRET,
      { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"] }
    );
  }

  async issueSessionTokens(
    userId: string,
    meta: RequestMeta = {},
    familyId = crypto.randomUUID()
  ): Promise<IssuedAuthTokens> {
    const accessToken = this.signAccessToken(userId);
    const refreshToken = generateRandomToken(48);
    const csrfToken = generateRandomToken(32);

    await authRepository.createRefreshToken({
      userId,
      tokenHash: sha256(refreshToken),
      familyId,
      userAgent: meta.userAgent?.slice(0, 512),
      ipAddress: meta.ipAddress?.slice(0, 128),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });

    return { accessToken, refreshToken, csrfToken };
  }

  generateCsrfToken(): string {
    return generateRandomToken(32);
  }

  private async createAndSendVerificationEmail(
    userId: string,
    name: string,
    email: string
  ): Promise<void> {
    const rawToken = generateRandomToken(32);
    const otpCode = generateNumericOtp(6);

    await authRepository.invalidatePendingEmailVerifications(userId);
    await authRepository.createEmailVerificationToken({
      userId,
      email,
      tokenHash: sha256(rawToken),
      otpHash: sha256(otpCode),
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    });

    const verificationUrl = `${env.CLIENT_URL}/verify-email?token=${encodeURIComponent(
      rawToken
    )}&email=${encodeURIComponent(email)}`;

    await emailService.sendVerificationEmail(email, {
      name,
      code: otpCode,
      verificationUrl,
      expiresInHours: 24,
    });
  }

  async signup(input: SignupDto): Promise<{ user: UserDto }> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw AppError.conflict(
        "An account with this email address already exists.",
        ErrorCode.EMAIL_EXISTS
      );
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const user = await userRepository.create({
      name: input.name,
      email: normalizedEmail,
      passwordHash,
      title: input.title ?? "Workspace Member",
      department: input.department,
      avatarColor: pickAvatarColor(normalizedEmail),
      initials: generateInitials(input.name, 2),
      timezone: input.timezone ?? "UTC",
      status: "ACTIVE",
      emailVerified: false,
      hasCompletedOnboarding: false,
    });

    await this.createAndSendVerificationEmail(
      user._id.toString(),
      user.name,
      user.email
    );

    return { user: toUserDto(user) };
  }

  async verifyEmail(
    input: VerifyEmailDto,
    meta: RequestMeta = {}
  ): Promise<AuthSessionResult> {
    const now = new Date();
    const tokenDoc = input.token
      ? await authRepository.findEmailVerificationByTokenHash(sha256(input.token))
      : await authRepository.findLatestPendingEmailVerificationByEmail(input.email!);

    if (!tokenDoc || tokenDoc.consumedAt || tokenDoc.expiresAt <= now) {
      throw AppError.badRequest(
        "Verification code or token is invalid or has expired."
      );
    }

    const tokenId = tokenDoc._id.toString();

    if (!input.token && input.code) {
      if (tokenDoc.attempts >= MAX_OTP_ATTEMPTS) {
        throw AppError.badRequest(
          "Too many invalid verification attempts. Please request a new code."
        );
      }

      const codeMatches = timingSafeCompare(sha256(input.code), tokenDoc.otpHash);
      if (!codeMatches) {
        const updated = await authRepository.incrementEmailVerificationAttempts(
          tokenId
        );
        if (updated && updated.attempts >= MAX_OTP_ATTEMPTS) {
          await authRepository.consumeEmailVerificationToken(tokenId);
        }
        throw AppError.badRequest("Invalid verification code.");
      }
    }

    const verifiedUser = await withTransaction(async (session) => {
      const consumed = await authRepository.consumeEmailVerificationToken(
        tokenId,
        session
      );
      if (!consumed) {
        throw AppError.badRequest(
          "Verification token has already been used or expired."
        );
      }

      const updatedUser = await userRepository.markEmailVerified(
        consumed.userId.toString(),
        session
      );
      if (!updatedUser) {
        throw AppError.notFound("User account not found.");
      }
      return updatedUser;
    });

    const tokens = await this.issueSessionTokens(
      verifiedUser._id.toString(),
      meta
    );

    return {
      user: toUserDto(verifiedUser),
      tokens,
    };
  }

  async resendVerification(input: ResendVerificationDto): Promise<void> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail);

    if (!user || user.emailVerified || user.status === "SUSPENDED") {
      return;
    }

    await this.createAndSendVerificationEmail(
      user._id.toString(),
      user.name,
      user.email
    );
  }

  async login(
    input: LoginDto,
    meta: RequestMeta = {}
  ): Promise<AuthSessionResult> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const user = await userRepository.findByEmailWithPassword(normalizedEmail);

    if (!user) {
      throw AppError.unauthorized("Invalid email or password.");
    }

    const passwordValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordValid) {
      throw AppError.unauthorized("Invalid email or password.");
    }

    if (user.status === "SUSPENDED") {
      throw AppError.forbidden(
        "Your account has been suspended.",
        ErrorCode.ACCOUNT_SUSPENDED
      );
    }

    if (!user.emailVerified) {
      throw AppError.forbidden(
        "Please verify your email address before signing in.",
        ErrorCode.EMAIL_NOT_VERIFIED
      );
    }

    await userRepository.updateLastActiveAt(user._id.toString());
    const freshUser = await userRepository.findById(user._id.toString());
    const tokens = await this.issueSessionTokens(user._id.toString(), meta);

    return {
      user: toUserDto(freshUser ?? user),
      tokens,
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta = {}
  ): Promise<IssuedAuthTokens> {
    if (!rawRefreshToken) {
      throw AppError.unauthorized(
        "Refresh token is missing.",
        ErrorCode.REFRESH_INVALID
      );
    }

    const tokenHash = sha256(rawRefreshToken);
    const existingToken = await authRepository.findRefreshTokenByHash(tokenHash);

    if (!existingToken) {
      throw AppError.unauthorized(
        "Refresh token is invalid.",
        ErrorCode.REFRESH_INVALID
      );
    }

    if (existingToken.revokedAt) {
      await authRepository.revokeRefreshTokenFamily(existingToken.familyId);
      logger.warn(
        {
          userId: existingToken.userId.toString(),
          familyId: existingToken.familyId,
        },
        "Refresh token reuse detected; revoked entire token family"
      );
      throw AppError.unauthorized(
        "Refresh token reuse detected. Please sign in again.",
        ErrorCode.TOKEN_REUSE_DETECTED
      );
    }

    if (existingToken.expiresAt <= new Date()) {
      throw AppError.unauthorized(
        "Refresh token has expired.",
        ErrorCode.REFRESH_INVALID
      );
    }

    const user = await userRepository.findById(existingToken.userId.toString());
    if (!user) {
      await authRepository.revokeRefreshTokenFamily(existingToken.familyId);
      throw AppError.unauthorized(
        "User account not found.",
        ErrorCode.REFRESH_INVALID
      );
    }

    if (user.status === "SUSPENDED") {
      await authRepository.revokeRefreshTokenFamily(existingToken.familyId);
      throw AppError.forbidden(
        "Your account has been suspended.",
        ErrorCode.ACCOUNT_SUSPENDED
      );
    }

    const nextRefreshToken = generateRandomToken(48);
    const nextRefreshHash = sha256(nextRefreshToken);

    const rotated = await authRepository.rotateRefreshTokenAtomically(
      existingToken._id.toString(),
      nextRefreshHash
    );

    if (!rotated) {
      await authRepository.revokeRefreshTokenFamily(existingToken.familyId);
      logger.warn(
        {
          userId: existingToken.userId.toString(),
          familyId: existingToken.familyId,
        },
        "Concurrent refresh token reuse detected; revoked entire token family"
      );
      throw AppError.unauthorized(
        "Refresh token reuse detected. Please sign in again.",
        ErrorCode.TOKEN_REUSE_DETECTED
      );
    }

    await authRepository.createRefreshToken({
      userId: user._id.toString(),
      tokenHash: nextRefreshHash,
      familyId: existingToken.familyId,
      userAgent: meta.userAgent?.slice(0, 512),
      ipAddress: meta.ipAddress?.slice(0, 128),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });

    const accessToken = this.signAccessToken(user._id.toString());
    const csrfToken = this.generateCsrfToken();

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      csrfToken,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenDoc = await authRepository.findRefreshTokenByHash(
      sha256(rawRefreshToken)
    );
    if (tokenDoc) {
      await authRepository.revokeRefreshTokenFamily(tokenDoc.familyId);
    }
  }

  async logoutAll(userId: string): Promise<void> {
    await authRepository.revokeAllUserRefreshTokens(userId);
  }

  async getMe(
    userId: string
  ): Promise<{ user: UserDto; pendingInvitationCount: number }> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw AppError.unauthorized("User account not found.");
    }

    const pendingInvitationCount =
      await invitationRepository.countPendingByEmail(user.email);

    return {
      user: toUserDto(user),
      pendingInvitationCount,
    };
  }

  async forgotPassword(input: ForgotPasswordDto): Promise<void> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail);

    if (!user || user.status === "SUSPENDED") {
      return;
    }

    const rawToken = generateRandomToken(32);
    await authRepository.invalidatePendingPasswordResets(user._id.toString());
    await authRepository.createPasswordResetToken({
      userId: user._id.toString(),
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    });

    const resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(
      rawToken
    )}&email=${encodeURIComponent(user.email)}`;

    await emailService.sendPasswordResetEmail(user.email, {
      name: user.name,
      resetUrl,
      expiresInMinutes: 30,
    });
  }

  async resetPassword(input: ResetPasswordDto): Promise<void> {
    const tokenDoc = await authRepository.findPasswordResetByTokenHash(
      sha256(input.token)
    );

    if (!tokenDoc || tokenDoc.consumedAt || tokenDoc.expiresAt <= new Date()) {
      throw AppError.badRequest("Password reset token is invalid or has expired.");
    }

    const newPassword = input.password ?? input.newPassword!;
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await withTransaction(async (session) => {
      const consumed = await authRepository.consumePasswordResetToken(
        tokenDoc._id.toString(),
        session
      );
      if (!consumed) {
        throw AppError.badRequest(
          "Password reset token has already been used or expired."
        );
      }

      const updatedUser = await userRepository.updatePasswordHash(
        consumed.userId.toString(),
        passwordHash,
        session
      );
      if (!updatedUser) {
        throw AppError.notFound("User account not found.");
      }

      await authRepository.revokeAllUserRefreshTokens(
        consumed.userId.toString(),
        undefined,
        session
      );
    });
  }

  async changePassword(
    userId: string,
    input: ChangePasswordDto,
    currentRawRefreshToken?: string
  ): Promise<void> {
    const user = await userRepository.findByIdWithPassword(userId);
    if (!user) {
      throw AppError.notFound("User account not found.");
    }

    const matches = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw AppError.badRequest("Current password is incorrect.");
    }

    const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    const exceptTokenHash = currentRawRefreshToken
      ? sha256(currentRawRefreshToken)
      : undefined;

    await withTransaction(async (session) => {
      await userRepository.updatePasswordHash(userId, passwordHash, session);
      await authRepository.revokeAllUserRefreshTokens(
        userId,
        exceptTokenHash,
        session
      );
    });
  }
}

export const authService = new AuthService();
