import { getCacheProvider } from "../../infrastructure/cache/index.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import {
  hasPermission,
  type RbacSubject,
  type Role,
} from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";
import { generateRandomToken } from "../../shared/utils/crypto.js";
import { generateInitials, slugify } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { invitationRepository } from "../invitations/invitation.repository.js";
import {
  toMemberTagDto,
  type MemberTagDto,
} from "../member-tags/member-tag.model.js";
import { memberTagRepository } from "../member-tags/member-tag.repository.js";
import {
  toMembershipDto,
  type WorkspaceMembershipDto,
} from "../memberships/membership.model.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { toTeamDto } from "../teams/team.model.js";
import { teamRepository } from "../teams/team.repository.js";
import { toUserSummary, type UserSummaryDto } from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import { getWorkspaceHooks } from "./workspace-hooks.port.js";
import { toWorkspaceDto, type WorkspaceDto } from "./workspace.model.js";
import { workspaceRepository } from "./workspace.repository.js";
import type {
  CreateWorkspaceDto,
  TransferOwnershipDto,
  UpdateWorkspaceDto,
} from "./workspace.validation.js";

export interface WorkspaceWithRoleDto extends WorkspaceDto {
  myRole: Role;
}

export interface MemberWithUserDto extends WorkspaceMembershipDto {
  user?: UserSummaryDto;
}

export class WorkspaceService {
  private async resolveUniqueSlug(rawSlugSource: string): Promise<string> {
    const base = slugify(rawSlugSource).slice(0, 48);
    const existing = await workspaceRepository.findBySlug(base);
    if (!existing) {
      return base;
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `${base}-${generateRandomToken(2)}`;
      const collision = await workspaceRepository.findBySlug(candidate);
      if (!collision) {
        return candidate;
      }
    }

    return `${base}-${Date.now().toString(36)}`;
  }

  private async invalidateWorkspaceCache(workspaceId: string): Promise<void> {
    await getCacheProvider().delByPrefix(`pf:ws:${workspaceId}:`);
  }

  async listUserWorkspaces(userId: string): Promise<WorkspaceWithRoleDto[]> {
    const memberships = await membershipRepository.findActiveByUser(userId);
    if (memberships.length === 0) {
      return [];
    }

    const roleByWorkspaceId = new Map<string, Role>();
    const workspaceIds: string[] = [];

    for (const membership of memberships) {
      const wsId = membership.workspaceId.toString();
      roleByWorkspaceId.set(wsId, membership.role);
      workspaceIds.push(wsId);
    }

    const workspaces = await workspaceRepository.findActiveByIds(workspaceIds);
    return workspaces.map((ws) => {
      const dto = toWorkspaceDto(ws);
      return {
        ...dto,
        myRole: roleByWorkspaceId.get(dto.id) ?? "MEMBER",
      };
    });
  }

  async createWorkspace(
    userId: string,
    input: CreateWorkspaceDto
  ): Promise<{
    workspace: WorkspaceDto;
    membership: WorkspaceMembershipDto;
    defaultSpaceId?: string;
    defaultListId?: string;
  }> {
    const uniqueSlug = await this.resolveUniqueSlug(input.slug ?? input.name);

    const created = await withTransaction(async (session) => {
      const workspace = await workspaceRepository.create(
        {
          name: input.name,
          slug: uniqueSlug,
          description: input.description ?? "",
          logoColor: input.logoColor ?? "#6366F1",
          logoInitials: generateInitials(input.name, 2),
          plan: input.plan ?? "FREE",
          ownerId: userId,
        },
        session
      );

      const workspaceId = workspace._id.toString();

      const membership = await membershipRepository.create(
        {
          workspaceId,
          userId,
          role: "OWNER",
          inviteStatus: "ACTIVE",
        },
        session
      );

      const hooks = getWorkspaceHooks();
      const defaults = await hooks.bootstrapWorkspaceDefaults({
        workspaceId,
        ownerId: userId,
        initialSpace: input.initialSpace,
        initialList: input.initialList,
        session,
      });

      const finalWorkspace =
        defaults.defaultStatusIds.length > 0
          ? (await workspaceRepository.updateDefaultStatusIds(
              workspaceId,
              defaults.defaultStatusIds,
              session
            )) ?? workspace
          : workspace;

      await userRepository.markOnboardingCompleted(userId, session);

      await hooks.recordActivity({
        workspaceId,
        actorId: userId,
        action: "WORKSPACE_CREATED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        summary: `Created workspace "${finalWorkspace.name}"`,
        session,
      });

      return {
        workspace: toWorkspaceDto(finalWorkspace),
        membership: toMembershipDto(membership, []),
        defaultSpaceId: defaults.defaultSpaceId,
        defaultListId: defaults.defaultListId,
      };
    });

    domainEventBus.publish({
      type: "workspace.created",
      eventId: `workspace.created:${created.workspace.id}`,
      workspaceId: created.workspace.id,
      actorId: userId,
      occurredAt: new Date().toISOString(),
      payload: {
        workspaceName: created.workspace.name,
        ownerId: userId,
      },
    });

    return created;
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceDto> {
    const workspace = await workspaceRepository.findActiveById(workspaceId);
    if (!workspace) {
      throw AppError.notFound("Workspace not found.");
    }
    return toWorkspaceDto(workspace);
  }

  async getWorkspaceSnapshot(
    workspaceId: string,
    userId: string,
    subject: RbacSubject
  ): Promise<Record<string, unknown>> {
    const workspace = await workspaceRepository.findActiveById(workspaceId);
    if (!workspace) {
      throw AppError.notFound("Workspace not found.");
    }

    const [memberships, teams, memberTagsDocs, snapshotData] = await Promise.all([
      membershipRepository.findAllActiveInWorkspace(workspaceId),
      teamRepository.findAllInWorkspace(workspaceId),
      memberTagRepository.findAllInWorkspace(workspaceId),
      getWorkspaceHooks().getWorkspaceSnapshotData({
        workspaceId,
        userId,
        canManageWorkspace: hasPermission(subject, "workspace:manage"),
      }),
    ]);

    const memberTags: MemberTagDto[] = memberTagsDocs.map((tag) =>
      toMemberTagDto(tag)
    );
    const tagById = new Map<string, MemberTagDto>(
      memberTags.map((tag) => [tag.id, tag])
    );

    const userIds = memberships.map((m) => m.userId.toString());
    const users = await userRepository.findByIds(userIds);
    const userSummaryById = new Map<string, UserSummaryDto>();
    for (const user of users) {
      const summary = toUserSummary(user);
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

      for (const memberObjId of team.memberIds) {
        const uid = memberObjId.toString();
        if (!teamIdsByUserId.has(uid)) {
          teamIdsByUserId.set(uid, new Set());
        }
        teamIdsByUserId.get(uid)!.add(teamId);
      }
    }

    const members: MemberWithUserDto[] = memberships.map((membership) => {
      const uid = membership.userId.toString();
      const teamIds = Array.from(teamIdsByUserId.get(uid) ?? []);
      const tagId = membership.customTagId
        ? membership.customTagId.toString()
        : null;
      return {
        ...toMembershipDto(
          membership,
          teamIds,
          tagId ? tagById.get(tagId) ?? null : null
        ),
        user: userSummaryById.get(uid),
      };
    });

    return {
      workspace: toWorkspaceDto(workspace),
      members,
      memberTags,
      teams: teams.map((team) => toTeamDto(team)),
      ...snapshotData,
    };
  }

  async updateWorkspace(
    workspaceId: string,
    actorId: string,
    input: UpdateWorkspaceDto
  ): Promise<WorkspaceDto> {
    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) {
      updatePayload.name = input.name;
      updatePayload.logoInitials = generateInitials(input.name, 2);
    }
    if (input.description !== undefined) {
      updatePayload.description = input.description;
    }
    if (input.logoColor !== undefined) {
      updatePayload.logoColor = input.logoColor;
    }
    if (input.plan !== undefined) {
      updatePayload.plan = input.plan;
    }

    const updated =
      Object.keys(updatePayload).length > 0
        ? await workspaceRepository.updateById(workspaceId, updatePayload)
        : await workspaceRepository.findActiveById(workspaceId);

    if (!updated) {
      throw AppError.notFound("Workspace not found.");
    }

    await this.invalidateWorkspaceCache(workspaceId);
    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "WORKSPACE_UPDATED",
      entityType: "WORKSPACE",
      entityId: workspaceId,
      summary: `Updated workspace settings for "${updated.name}"`,
    });

    return toWorkspaceDto(updated);
  }

  async deleteWorkspace(workspaceId: string, actorId: string): Promise<void> {
    await withTransaction(async (session) => {
      const archived = await workspaceRepository.archiveWorkspace(
        workspaceId,
        session
      );
      if (!archived) {
        throw AppError.notFound("Workspace not found.");
      }

      await invitationRepository.revokeAllPendingInWorkspace(
        workspaceId,
        session
      );
      await getWorkspaceHooks().cleanupWorkspaceResources({
        workspaceId,
        session,
      });

      await getWorkspaceHooks().recordActivity({
        workspaceId,
        actorId,
        action: "WORKSPACE_DELETED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        summary: `Deleted workspace "${archived.name}"`,
        session,
      });
    });

    await this.invalidateWorkspaceCache(workspaceId);
  }

  async transferOwnership(
    workspaceId: string,
    currentOwnerId: string,
    input: TransferOwnershipDto
  ): Promise<{ workspace: WorkspaceDto }> {
    const targetIdentifier =
      input.targetUserId ?? input.targetMemberId ?? input.memberId!;

    const updatedWorkspace = await withTransaction(async (session) => {
      const workspace = await workspaceRepository.findActiveById(
        workspaceId,
        session
      );
      if (!workspace) {
        throw AppError.notFound("Workspace not found.");
      }

      if (workspace.ownerId.toString() !== currentOwnerId) {
        throw AppError.forbidden(
          "Only the workspace owner can transfer ownership."
        );
      }

      const currentOwnerMembership =
        await membershipRepository.findActiveMembership(
          workspaceId,
          currentOwnerId,
          session
        );
      if (!currentOwnerMembership || currentOwnerMembership.role !== "OWNER") {
        throw AppError.forbidden(
          "Only the workspace owner can transfer ownership."
        );
      }

      const targetMembership = await membershipRepository.findMemberInWorkspace(
        workspaceId,
        targetIdentifier,
        session
      );
      if (!targetMembership || targetMembership.inviteStatus !== "ACTIVE") {
        throw AppError.notFound(
          "Target member must be an active member of this workspace."
        );
      }

      const newOwnerUserId = targetMembership.userId.toString();
      if (newOwnerUserId === currentOwnerId) {
        throw AppError.badRequest(
          "You are already the owner of this workspace."
        );
      }

      await membershipRepository.updateById(
        currentOwnerMembership._id.toString(),
        { role: "ADMIN" },
        session
      );
      await membershipRepository.updateById(
        targetMembership._id.toString(),
        { role: "OWNER" },
        session
      );

      const updated = await workspaceRepository.updateOwnerId(
        workspaceId,
        newOwnerUserId,
        session
      );
      if (!updated) {
        throw AppError.notFound("Workspace not found.");
      }

      await getWorkspaceHooks().recordActivity({
        workspaceId,
        actorId: currentOwnerId,
        action: "OWNERSHIP_TRANSFERRED",
        entityType: "WORKSPACE",
        entityId: workspaceId,
        summary: `Transferred workspace ownership to user ${newOwnerUserId}`,
        metadata: { previousOwnerId: currentOwnerId, newOwnerId: newOwnerUserId },
        session,
      });

      return updated;
    });

    await this.invalidateWorkspaceCache(workspaceId);
    return { workspace: toWorkspaceDto(updatedWorkspace) };
  }
}

export const workspaceService = new WorkspaceService();
