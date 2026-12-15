import mongoose, { type ClientSession } from "mongoose";
import type {
  CustomPermissionOverrides,
  Role,
} from "../../shared/constants/rbac.js";
import type { MemberInviteStatus } from "../../shared/types/common.js";
import { isValidObjectId } from "../../middleware/validate.js";
import {
  WorkspaceMembershipModel,
  type WorkspaceMembershipDocument,
} from "./membership.model.js";

export interface CreateMembershipInput {
  workspaceId: string;
  userId: string;
  role: Role;
  customTagId?: string | null;
  customPermissions?: CustomPermissionOverrides;
  inviteStatus?: MemberInviteStatus;
  invitedById?: string;
  joinedAt?: Date;
}

export class MembershipRepository {
  async findByWorkspaceAndUser(
    workspaceId: string,
    userId: string,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument | null> {
    const query = WorkspaceMembershipModel.findOne({ workspaceId, userId });
    if (session) query.session(session);
    return query.exec();
  }

  async findActiveMembership(
    workspaceId: string,
    userId: string,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument | null> {
    const query = WorkspaceMembershipModel.findOne({
      workspaceId,
      userId,
      inviteStatus: "ACTIVE",
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findActiveByUser(
    userId: string,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument[]> {
    const query = WorkspaceMembershipModel.find({
      userId,
      inviteStatus: "ACTIVE",
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findMemberInWorkspace(
    workspaceId: string,
    memberIdOrUserId: string,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument | null> {
    if (!isValidObjectId(memberIdOrUserId)) return null;
    const objId = new mongoose.Types.ObjectId(memberIdOrUserId);
    const query = WorkspaceMembershipModel.findOne({
      workspaceId,
      $or: [{ _id: objId }, { userId: objId }],
    });
    if (session) query.session(session);
    return query.exec();
  }

  async findAllActiveInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument[]> {
    const query = WorkspaceMembershipModel.find({
      workspaceId,
      inviteStatus: "ACTIVE",
    }).sort({ joinedAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async countActiveByUserIds(
    workspaceId: string,
    userIds: readonly string[],
    session?: ClientSession
  ): Promise<number> {
    if (userIds.length === 0) return 0;
    const query = WorkspaceMembershipModel.countDocuments({
      workspaceId,
      userId: { $in: userIds },
      inviteStatus: "ACTIVE",
    });
    if (session) query.session(session);
    return query.exec();
  }

  async listPaginatedInWorkspace(
    workspaceId: string,
    filter: {
      inviteStatus?: MemberInviteStatus;
      role?: Role;
      userIds?: readonly string[];
    },
    pagination: { skip: number; limit: number }
  ): Promise<{ items: WorkspaceMembershipDocument[]; total: number }> {
    const mongoFilter: Record<string, unknown> = { workspaceId };
    if (filter.inviteStatus) {
      mongoFilter.inviteStatus = filter.inviteStatus;
    }
    if (filter.role) {
      mongoFilter.role = filter.role;
    }
    if (filter.userIds) {
      mongoFilter.userId = { $in: filter.userIds };
    }

    const [items, total] = await Promise.all([
      WorkspaceMembershipModel.find(mongoFilter)
        .sort({ joinedAt: 1, _id: 1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      WorkspaceMembershipModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async create(
    input: CreateMembershipInput,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument> {
    const [created] = await WorkspaceMembershipModel.create(
      [
        {
          workspaceId: input.workspaceId,
          userId: input.userId,
          role: input.role,
          customTagId: input.customTagId ?? null,
          customPermissions: input.customPermissions ?? { grant: [], deny: [] },
          inviteStatus: input.inviteStatus ?? "ACTIVE",
          invitedById: input.invitedById,
          joinedAt: input.joinedAt ?? new Date(),
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async upsertActiveMembership(
    input: CreateMembershipInput,
    session?: ClientSession
  ): Promise<{ membership: WorkspaceMembershipDocument; wasAlreadyActive: boolean }> {
    const existing = await this.findByWorkspaceAndUser(
      input.workspaceId,
      input.userId,
      session
    );

    if (existing) {
      const wasAlreadyActive = existing.inviteStatus === "ACTIVE";
      existing.role = input.role;
      existing.customTagId = input.customTagId
        ? new mongoose.Types.ObjectId(input.customTagId)
        : null;
      existing.customPermissions = input.customPermissions ?? {
        grant: [],
        deny: [],
      };
      existing.inviteStatus = "ACTIVE";
      if (input.invitedById) {
        existing.invitedById = new mongoose.Types.ObjectId(input.invitedById);
      }
      if (!wasAlreadyActive) {
        existing.joinedAt = input.joinedAt ?? new Date();
      }
      await existing.save(session ? { session } : undefined);
      return { membership: existing, wasAlreadyActive };
    }

    const created = await this.create(
      { ...input, inviteStatus: "ACTIVE" },
      session
    );
    return { membership: created, wasAlreadyActive: false };
  }

  async updateById(
    membershipId: string,
    update: Partial<IWorkspaceMembershipUpdate>,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument | null> {
    const query = WorkspaceMembershipModel.findByIdAndUpdate(
      membershipId,
      { $set: update },
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteById(
    membershipId: string,
    session?: ClientSession
  ): Promise<WorkspaceMembershipDocument | null> {
    const query = WorkspaceMembershipModel.findByIdAndDelete(membershipId);
    if (session) query.session(session);
    return query.exec();
  }
}

interface IWorkspaceMembershipUpdate {
  role: Role;
  customTagId: string | null;
  customPermissions: CustomPermissionOverrides;
  inviteStatus: MemberInviteStatus;
}

export const membershipRepository = new MembershipRepository();
