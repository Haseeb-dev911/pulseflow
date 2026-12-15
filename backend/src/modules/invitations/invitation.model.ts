import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  ALL_PERMISSIONS,
  INVITABLE_ROLES,
  normalizeCustomPermissions,
  type CustomPermissionOverrides,
  type InvitableRole,
} from "../../shared/constants/rbac.js";
import { serializeDocument } from "../../shared/utils/serializer.js";
import type { MemberTagDto } from "../member-tags/member-tag.model.js";

export type InvitationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "DECLINED"
  | "REVOKED"
  | "EXPIRED";

export interface IWorkspaceInvitation {
  workspaceId: mongoose.Types.ObjectId;
  email: string;
  role: InvitableRole;
  customTagId?: mongoose.Types.ObjectId | null;
  customPermissions: CustomPermissionOverrides;
  teamIds: mongoose.Types.ObjectId[];
  tokenHash: string;
  invitedById: mongoose.Types.ObjectId;
  status: InvitationStatus;
  expiresAt: Date;
  respondedAt?: Date;
  acceptedByUserId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceInvitationDocument extends IWorkspaceInvitation, Document {
  _id: mongoose.Types.ObjectId;
}

export interface WorkspaceInvitationDto {
  id: string;
  workspaceId: string;
  email: string;
  role: InvitableRole;
  customTagId?: string | null;
  customTag?: MemberTagDto | null;
  customPermissions: CustomPermissionOverrides;
  teamIds: string[];
  invitedById: string;
  status: InvitationStatus;
  expiresAt: string;
  respondedAt?: string;
  acceptedByUserId?: string;
  createdAt: string;
  updatedAt: string;
}

const workspaceInvitationSchema = new Schema<WorkspaceInvitationDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    role: {
      type: String,
      enum: INVITABLE_ROLES,
      required: true,
    },
    customTagId: {
      type: Schema.Types.ObjectId,
      ref: "MemberTag",
      default: null,
    },
    customPermissions: {
      grant: {
        type: [
          {
            type: String,
            enum: ALL_PERMISSIONS,
          },
        ],
        default: [],
      },
      deny: {
        type: [
          {
            type: String,
            enum: ALL_PERMISSIONS,
          },
        ],
        default: [],
      },
    },
    teamIds: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "Team",
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 20,
        message: "teamIds cannot exceed 20 items.",
      },
    },
    tokenHash: {
      type: String,
      required: true,
    },
    invitedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "DECLINED", "REVOKED", "EXPIRED"],
      default: "PENDING",
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    respondedAt: {
      type: Date,
    },
    acceptedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
    collection: "workspace_invitations",
  }
);

workspaceInvitationSchema.index({ tokenHash: 1 }, { unique: true });
workspaceInvitationSchema.index(
  { workspaceId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "PENDING" },
  }
);
workspaceInvitationSchema.index({ email: 1, status: 1, expiresAt: 1 });

export const WorkspaceInvitationModel: Model<WorkspaceInvitationDocument> =
  (mongoose.models.WorkspaceInvitation as
    | Model<WorkspaceInvitationDocument>
    | undefined) ??
  mongoose.model<WorkspaceInvitationDocument>(
    "WorkspaceInvitation",
    workspaceInvitationSchema
  );

export function toInvitationDto(
  doc: unknown,
  customTag?: MemberTagDto | null
): WorkspaceInvitationDto {
  const serialized = serializeDocument<
    Omit<WorkspaceInvitationDto, "customTag" | "customPermissions"> & {
      customPermissions?: Partial<CustomPermissionOverrides>;
    }
  >(doc);

  return {
    ...serialized,
    customTagId: serialized.customTagId ?? null,
    ...(customTag !== undefined ? { customTag } : {}),
    customPermissions: normalizeCustomPermissions(serialized.customPermissions),
  };
}
