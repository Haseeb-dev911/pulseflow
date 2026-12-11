import mongoose, { Schema, type Document, type Model } from "mongoose";
import { ALL_ROLES, type Role } from "../../shared/constants/rbac.js";
import type { MemberInviteStatus, MembershipContextData } from "../../shared/types/common.js";
import { serializeDocument } from "../../shared/utils/serializer.js";

export interface IWorkspaceMembership {
  workspaceId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: Role;
  inviteStatus: MemberInviteStatus;
  invitedById?: mongoose.Types.ObjectId;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMembershipDocument extends IWorkspaceMembership, Document {
  _id: mongoose.Types.ObjectId;
}

export interface WorkspaceMembershipDto {
  id: string;
  workspaceId: string;
  userId: string;
  role: Role;
  inviteStatus: MemberInviteStatus;
  teamIds: string[];
  joinedAt: string;
  invitedById?: string;
}

const workspaceMembershipSchema = new Schema<WorkspaceMembershipDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ALL_ROLES,
      required: true,
    },
    inviteStatus: {
      type: String,
      enum: ["ACTIVE", "PENDING", "DEACTIVATED"],
      default: "ACTIVE",
    },
    invitedById: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: "workspace_memberships",
  }
);

workspaceMembershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
workspaceMembershipSchema.index({ userId: 1, inviteStatus: 1 });
workspaceMembershipSchema.index({ workspaceId: 1, role: 1, inviteStatus: 1 });

export const WorkspaceMembershipModel: Model<WorkspaceMembershipDocument> =
  (mongoose.models.WorkspaceMembership as
    | Model<WorkspaceMembershipDocument>
    | undefined) ??
  mongoose.model<WorkspaceMembershipDocument>(
    "WorkspaceMembership",
    workspaceMembershipSchema
  );

export function toMembershipDto(
  doc: unknown,
  teamIds: string[] = []
): WorkspaceMembershipDto {
  const base = serializeDocument<Omit<WorkspaceMembershipDto, "teamIds"> & {
    createdAt?: string;
    updatedAt?: string;
  }>(doc, ["createdAt", "updatedAt"]);
  return {
    ...base,
    teamIds,
  };
}

export function toMembershipContextData(
  doc: WorkspaceMembershipDocument
): MembershipContextData {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    userId: doc.userId.toString(),
    role: doc.role,
    inviteStatus: doc.inviteStatus,
  };
}
