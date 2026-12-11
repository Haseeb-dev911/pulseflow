import mongoose, { Schema, type Document, type Model } from "mongoose";
import { INVITABLE_ROLES, type InvitableRole } from "../../shared/constants/rbac.js";
import { serializeDocument } from "../../shared/utils/serializer.js";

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

export function toInvitationDto(doc: unknown): WorkspaceInvitationDto {
  return serializeDocument<WorkspaceInvitationDto>(doc);
}
