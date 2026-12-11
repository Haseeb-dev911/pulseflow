import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { Role } from "../../shared/constants/rbac.js";
import type { AuthenticatedUser, UserStatus } from "../../shared/types/common.js";
import { serializeDocument } from "../../shared/utils/serializer.js";
import { generateInitials } from "../../shared/utils/slug.js";

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  title: string;
  department?: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
  timezone: string;
  status: UserStatus;
  emailVerified: boolean;
  hasCompletedOnboarding: boolean;
  lastActiveAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDocument extends IUser, Document {
  _id: mongoose.Types.ObjectId;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  /** Display fallback only; effective authorization role always comes from WorkspaceMembership. */
  role: Role;
  title: string;
  department?: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
  timezone: string;
  status: UserStatus;
  emailVerified: boolean;
  hasCompletedOnboarding: boolean;
  createdAt: string;
  lastActiveAt: string;
}

export interface UserSummaryDto {
  id: string;
  name: string;
  email: string;
  title: string;
  avatarUrl?: string;
  avatarColor: string;
  initials: string;
  status: UserStatus;
}

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    title: {
      type: String,
      default: "Workspace Member",
      trim: true,
      maxlength: 100,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    avatarUrl: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    avatarColor: {
      type: String,
      default: "#6366F1",
      trim: true,
      maxlength: 20,
    },
    initials: {
      type: String,
      trim: true,
      maxlength: 3,
      default: function (this: { name?: string }) {
        return generateInitials(this.name ?? "PF", 2);
      },
    },
    timezone: {
      type: String,
      default: "UTC",
      trim: true,
      maxlength: 64,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INVITED", "SUSPENDED"],
      default: "ACTIVE",
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    hasCompletedOnboarding: {
      type: Boolean,
      default: false,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: "users",
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ status: 1 });

export const UserModel: Model<UserDocument> =
  (mongoose.models.User as Model<UserDocument> | undefined) ??
  mongoose.model<UserDocument>("User", userSchema);

export function toUserDto(doc: unknown): UserDto {
  const base = serializeDocument<Omit<UserDto, "role"> & { updatedAt?: string }>(doc, [
    "updatedAt",
  ]);
  return {
    ...base,
    role: "MEMBER",
  };
}

export function toAuthenticatedUser(doc: unknown): AuthenticatedUser {
  const base = serializeDocument<AuthenticatedUser>(doc);
  return {
    id: base.id,
    name: base.name,
    email: base.email,
    title: base.title,
    department: base.department,
    avatarUrl: base.avatarUrl,
    avatarColor: base.avatarColor,
    initials: base.initials,
    timezone: base.timezone,
    status: base.status,
    emailVerified: base.emailVerified,
    hasCompletedOnboarding: base.hasCompletedOnboarding,
  };
}

export function toUserSummary(doc: unknown): UserSummaryDto {
  const base = serializeDocument<UserDto>(doc);
  return {
    id: base.id,
    name: base.name,
    email: base.email,
    title: base.title,
    ...(base.avatarUrl ? { avatarUrl: base.avatarUrl } : {}),
    avatarColor: base.avatarColor,
    initials: base.initials,
    status: base.status,
  };
}
