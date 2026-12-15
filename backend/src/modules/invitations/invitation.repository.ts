import type { ClientSession } from "mongoose";
import type {
  CustomPermissionOverrides,
  InvitableRole,
} from "../../shared/constants/rbac.js";
import {
  WorkspaceInvitationModel,
  type WorkspaceInvitationDocument,
} from "./invitation.model.js";

export interface CreateInvitationInput {
  workspaceId: string;
  email: string;
  role: InvitableRole;
  customTagId?: string | null;
  customPermissions?: CustomPermissionOverrides;
  teamIds: string[];
  tokenHash: string;
  invitedById: string;
  expiresAt: Date;
}

export class InvitationRepository {
  async findById(
    invitationId: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findById(invitationId);
    if (session) query.session(session);
    return query.exec();
  }

  async findByIdInWorkspace(
    workspaceId: string,
    invitationId: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findOne({
      _id: invitationId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findByTokenHash(
    tokenHash: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findOne({ tokenHash });
    if (session) query.session(session);
    return query.exec();
  }

  async findPendingByWorkspaceAndEmail(
    workspaceId: string,
    email: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findOne({
      workspaceId,
      email: email.toLowerCase().trim(),
      status: "PENDING",
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findPendingByEmail(
    email: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument[]> {
    const now = new Date();
    const query = WorkspaceInvitationModel.find({
      email: email.toLowerCase().trim(),
      status: "PENDING",
      expiresAt: { $gt: now },
    }).sort({ createdAt: -1 });
    if (session) query.session(session);
    return query.exec();
  }

  async countPendingByEmail(email: string): Promise<number> {
    return WorkspaceInvitationModel.countDocuments({
      email: email.toLowerCase().trim(),
      status: "PENDING",
      expiresAt: { $gt: new Date() },
    }).exec();
  }

  async listByWorkspace(
    workspaceId: string
  ): Promise<WorkspaceInvitationDocument[]> {
    return WorkspaceInvitationModel.find({ workspaceId })
      .sort({ createdAt: -1 })
      .exec();
  }

  async create(
    input: CreateInvitationInput,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument> {
    const [created] = await WorkspaceInvitationModel.create(
      [
        {
          ...input,
          email: input.email.toLowerCase().trim(),
          status: "PENDING",
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async markExpired(
    invitationId: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findOneAndUpdate(
      { _id: invitationId, status: "PENDING" },
      { $set: { status: "EXPIRED" } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async rotateToken(
    invitationId: string,
    tokenHash: string,
    expiresAt: Date,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findOneAndUpdate(
      { _id: invitationId, status: "PENDING" },
      { $set: { tokenHash, expiresAt } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async markAcceptedIfPending(
    invitationId: string,
    acceptedByUserId: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const now = new Date();
    const query = WorkspaceInvitationModel.findOneAndUpdate(
      {
        _id: invitationId,
        status: "PENDING",
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: "ACCEPTED",
          respondedAt: now,
          acceptedByUserId,
        },
      },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async markDeclinedIfPending(
    invitationId: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const now = new Date();
    const query = WorkspaceInvitationModel.findOneAndUpdate(
      {
        _id: invitationId,
        status: "PENDING",
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: "DECLINED",
          respondedAt: now,
        },
      },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async markRevokedIfPending(
    workspaceId: string,
    invitationId: string,
    session?: ClientSession
  ): Promise<WorkspaceInvitationDocument | null> {
    const query = WorkspaceInvitationModel.findOneAndUpdate(
      {
        _id: invitationId,
        workspaceId,
        status: "PENDING",
      },
      {
        $set: {
          status: "REVOKED",
          respondedAt: new Date(),
        },
      },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async revokeAllPendingInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    await WorkspaceInvitationModel.updateMany(
      { workspaceId, status: "PENDING" },
      { $set: { status: "REVOKED", respondedAt: new Date() } },
      session ? { session } : undefined
    ).exec();
  }
}

export const invitationRepository = new InvitationRepository();
