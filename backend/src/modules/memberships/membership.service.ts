import { getCacheProvider } from "../../infrastructure/cache/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../shared/utils/pagination.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { teamRepository } from "../teams/team.repository.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import { UserModel } from "../users/user.model.js";
import { getWorkspaceHooks } from "../workspaces/workspace-hooks.port.js";
import { workspaceRepository } from "../workspaces/workspace.repository.js";
import {
  toMembershipDto,
  type WorkspaceMembershipDto,
} from "./membership.model.js";
import { membershipRepository } from "./membership.repository.js";
import type {
  ListMembersQueryDto,
  UpdateMemberDto,
} from "./membership.validation.js";

export interface HydratedMemberDto extends WorkspaceMembershipDto {
  user?: UserSummaryDto;
}

export class MembershipService {
  private async invalidateWorkspaceCache(workspaceId: string): Promise<void> {
    await getCacheProvider().delByPrefix(`pf:ws:${workspaceId}:`);
  }

  async listMembers(
    workspaceId: string,
    query: ListMembersQueryDto
  ): Promise<{ items: HydratedMemberDto[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(query, 20, 100);

    let filteredUserIds: string[] | undefined;
    if (query.search && query.search.trim().length > 0) {
      const escaped = query.search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      const matchingUsers = await UserModel.find({
        $or: [{ name: regex }, { email: regex }, { title: regex }],
      })
        .select("_id")
        .exec();
      filteredUserIds = matchingUsers.map((u) => u._id.toString());
    }

    const [{ items: memberships, total }, teams] = await Promise.all([
      membershipRepository.listPaginatedInWorkspace(
        workspaceId,
        {
          role: query.role,
          inviteStatus: query.inviteStatus ?? "ACTIVE",
          userIds: filteredUserIds,
        },
        { skip, limit }
      ),
      teamRepository.findAllInWorkspace(workspaceId),
    ]);

    const userIds = memberships.map((m) => m.userId.toString());
    const users = await userRepository.findByIds(userIds);
    const userSummaryById = new Map<string, UserSummaryDto>();
    for (const u of users) {
      const summary = toUserSummary(u);
      userSummaryById.set(summary.id, summary);
    }

    const teamIdsByUserId = new Map<string, Set<string>>();
    for (const team of teams) {
      const teamId = team._id.toString();
      const leadId = team.leadId.toString();
      if (!teamIdsByUserId.has(leadId)) {
        teamIdsByUserId.set(leadId, new Set());
      }
      teamIdsByUserId.get(leadId)!.add(teamId);

      for (const mObjId of team.memberIds) {
        const uid = mObjId.toString();
        if (!teamIdsByUserId.has(uid)) {
          teamIdsByUserId.set(uid, new Set());
        }
        teamIdsByUserId.get(uid)!.add(teamId);
      }
    }

    const hydrated: HydratedMemberDto[] = memberships.map((m) => {
      const uid = m.userId.toString();
      return {
        ...toMembershipDto(m, Array.from(teamIdsByUserId.get(uid) ?? [])),
        user: userSummaryById.get(uid),
      };
    });

    return {
      items: hydrated,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async updateMember(
    workspaceId: string,
    actorId: string,
    memberId: string,
    input: UpdateMemberDto
  ): Promise<HydratedMemberDto> {
    if (input.role === "OWNER") {
      throw AppError.forbidden(
        "Cannot assign OWNER role directly. Use workspace ownership transfer instead."
      );
    }

    const nextRole = input.role;
    const requestedInviteStatus = input.inviteStatus;

    const updatedMembership = await withTransaction(async (session) => {
      const target = await membershipRepository.findMemberInWorkspace(
        workspaceId,
        memberId,
        session
      );
      if (!target) {
        throw AppError.notFound("Workspace member not found.");
      }

      if (target.role === "OWNER") {
        throw AppError.forbidden(
          "Cannot modify or deactivate the workspace owner. Use ownership transfer first."
        );
      }

      const wasActive = target.inviteStatus === "ACTIVE";
      const nextStatus = requestedInviteStatus ?? target.inviteStatus;
      const becomingDeactivated = wasActive && nextStatus === "DEACTIVATED";
      const becomingActive = !wasActive && nextStatus === "ACTIVE";

      const updateFields: {
        role?: typeof nextRole;
        inviteStatus?: typeof requestedInviteStatus;
      } = {};
      if (nextRole !== undefined) {
        updateFields.role = nextRole;
      }
      if (requestedInviteStatus !== undefined) {
        updateFields.inviteStatus = requestedInviteStatus;
      }

      const updated = await membershipRepository.updateById(
        target._id.toString(),
        updateFields,
        session
      );
      if (!updated) {
        throw AppError.notFound("Workspace member not found.");
      }

      if (becomingDeactivated) {
        const workspace = await workspaceRepository.incrementMemberCount(
          workspaceId,
          -1,
          session
        );
        const fallbackLeadId =
          workspace?.ownerId.toString() ?? actorId;
        await teamRepository.removeUserFromWorkspaceTeams(
          workspaceId,
          target.userId.toString(),
          fallbackLeadId,
          session
        );
        await getWorkspaceHooks().cleanupMemberFromSpaces({
          workspaceId,
          userId: target.userId.toString(),
          session,
        });
      } else if (becomingActive) {
        await workspaceRepository.incrementMemberCount(
          workspaceId,
          1,
          session
        );
      }

      await getWorkspaceHooks().recordActivity({
        workspaceId,
        actorId,
        action: "MEMBER_UPDATED",
        entityType: "MEMBER",
        entityId: updated._id.toString(),
        summary: `Updated member role/status for user ${target.userId.toString()}`,
        metadata: updateFields,
        session,
      });

      return updated;
    });

    await this.invalidateWorkspaceCache(workspaceId);

    const [user, teams] = await Promise.all([
      userRepository.findById(updatedMembership.userId.toString()),
      teamRepository.findAllInWorkspace(workspaceId),
    ]);

    const uid = updatedMembership.userId.toString();
    const teamIds = teams
      .filter(
        (t) =>
          t.leadId.toString() === uid ||
          t.memberIds.some((m) => m.toString() === uid)
      )
      .map((t) => t._id.toString());

    return {
      ...toMembershipDto(updatedMembership, teamIds),
      user: user ? toUserSummary(user) : undefined,
    };
  }

  async removeMember(
    workspaceId: string,
    actorId: string,
    memberId: string
  ): Promise<void> {
    await withTransaction(async (session) => {
      const target = await membershipRepository.findMemberInWorkspace(
        workspaceId,
        memberId,
        session
      );
      if (!target) {
        throw AppError.notFound("Workspace member not found.");
      }

      if (target.role === "OWNER") {
        throw AppError.forbidden(
          "Cannot remove the workspace owner. Transfer ownership before leaving."
        );
      }

      const wasActive = target.inviteStatus === "ACTIVE";
      await membershipRepository.deleteById(target._id.toString(), session);

      const workspace = wasActive
        ? await workspaceRepository.incrementMemberCount(
            workspaceId,
            -1,
            session
          )
        : await workspaceRepository.findActiveById(workspaceId, session);

      const fallbackLeadId = workspace?.ownerId.toString() ?? actorId;
      const targetUserId = target.userId.toString();

      await teamRepository.removeUserFromWorkspaceTeams(
        workspaceId,
        targetUserId,
        fallbackLeadId,
        session
      );
      await getWorkspaceHooks().cleanupMemberFromSpaces({
        workspaceId,
        userId: targetUserId,
        session,
      });

      await getWorkspaceHooks().recordActivity({
        workspaceId,
        actorId,
        action: "MEMBER_REMOVED",
        entityType: "MEMBER",
        entityId: target._id.toString(),
        summary: `Removed member ${targetUserId} from workspace`,
        session,
      });
    });

    await this.invalidateWorkspaceCache(workspaceId);
  }
}

export const membershipService = new MembershipService();
