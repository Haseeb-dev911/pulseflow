import bcrypt from "bcryptjs";
import { env, isTest } from "../../config/env.js";
import { getCacheProvider } from "../../infrastructure/cache/index.js";
import { emailService } from "../../infrastructure/email/email.service.js";
import {
  normalizeCustomPermissions,
  type CustomPermissionOverrides,
  type InvitableRole,
  type RbacSubject,
} from "../../shared/constants/rbac.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import {
  generateRandomToken,
  maskEmail,
  sha256,
} from "../../shared/utils/crypto.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import {
  authService,
  type IssuedAuthTokens,
  type RequestMeta,
} from "../auth/auth.service.js";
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
import { validateAndNormalizeCustomPermissions } from "../memberships/permission-policy.js";
import { teamRepository } from "../teams/team.repository.js";
import {
  toUserDto,
  toUserSummary,
  type UserDto,
  type UserSummaryDto,
} from "../users/user.model.js";
import { userRepository } from "../users/user.repository.js";
import { getWorkspaceHooks } from "../workspaces/workspace-hooks.port.js";
import { toWorkspaceDto, type WorkspaceDto } from "../workspaces/workspace.model.js";
import { workspaceRepository } from "../workspaces/workspace.repository.js";
import {
  toInvitationDto,
  type InvitationStatus,
  type WorkspaceInvitationDto,
} from "./invitation.model.js";
import { invitationRepository } from "./invitation.repository.js";
import type {
  AcceptInvitationDto,
  CreateInvitationDto,
  DeclineInvitationDto,
} from "./invitation.validation.js";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BCRYPT_ROUNDS = isTest ? 10 : 12;

export interface HydratedWorkspaceInvitationDto extends WorkspaceInvitationDto {
  invitedBy?: UserSummaryDto;
}

export interface InvitationPreviewDto {
  id: string;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  inviterTitle: string;
  role: InvitableRole;
  customTag?: Pick<MemberTagDto, "id" | "name" | "color"> | null;
  customPermissions?: CustomPermissionOverrides;
  maskedEmail: string;
  hasExistingAccount: boolean;
  expiresAt: string;
  status: InvitationStatus;
}

export interface PendingUserInvitationDto {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  workspaceLogoColor: string;
  workspaceLogoInitials: string;
  role: InvitableRole;
  customTag?: Pick<MemberTagDto, "id" | "name" | "color"> | null;
  customPermissions?: CustomPermissionOverrides;
  inviterName: string;
  inviterTitle: string;
  expiresAt: string;
  createdAt: string;
}

export class InvitationService {
  private async invalidateWorkspaceCache(workspaceId: string): Promise<void> {
    await getCacheProvider().delByPrefix(`pf:ws:${workspaceId}:`);
  }

  async listWorkspaceInvitations(
    workspaceId: string
  ): Promise<HydratedWorkspaceInvitationDto[]> {
    const invitations = await invitationRepository.listByWorkspace(workspaceId);
    const inviterIds = Array.from(
      new Set(invitations.map((inv) => inv.invitedById.toString()))
    );
    const tagIds = Array.from(
      new Set(
        invitations
          .map((inv) => (inv.customTagId ? inv.customTagId.toString() : null))
          .filter((id): id is string => Boolean(id))
      )
    );
    const [inviters, tags] = await Promise.all([
      userRepository.findByIds(inviterIds),
      memberTagRepository.findByIdsInWorkspace(workspaceId, tagIds),
    ]);
    const inviterById = new Map<string, UserSummaryDto>();
    for (const u of inviters) {
      const summary = toUserSummary(u);
      inviterById.set(summary.id, summary);
    }
    const tagById = new Map<string, MemberTagDto>();
    for (const tag of tags) {
      const dto = toMemberTagDto(tag);
      tagById.set(dto.id, dto);
    }

    const now = new Date();
    return invitations.map((inv) => {
      const tagId = inv.customTagId ? inv.customTagId.toString() : null;
      const dto = toInvitationDto(inv, tagId ? tagById.get(tagId) ?? null : null);
      const effectiveStatus =
        dto.status === "PENDING" && inv.expiresAt <= now
          ? "EXPIRED"
          : dto.status;
      return {
        ...dto,
        status: effectiveStatus,
        invitedBy: inviterById.get(dto.invitedById),
      };
    });
  }

  async createInvitation(
    workspaceId: string,
    inviterId: string,
    input: CreateInvitationDto,
    actorSubject?: RbacSubject
  ): Promise<HydratedWorkspaceInvitationDto> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const uniqueTeamIds = Array.from(new Set(input.teamIds));

    let resolvedActorSubject = actorSubject;
    if (!resolvedActorSubject) {
      const inviterMembership = await membershipRepository.findActiveMembership(
        workspaceId,
        inviterId
      );
      if (!inviterMembership) {
        throw AppError.forbidden("Active workspace membership is required.");
      }
      resolvedActorSubject = {
        role: inviterMembership.role,
        customPermissions: normalizeCustomPermissions(
          inviterMembership.customPermissions
        ),
      };
    }

    const customPermissions = validateAndNormalizeCustomPermissions({
      targetRole: input.role,
      rawOverrides: input.customPermissions,
      actorSubject: resolvedActorSubject,
    });

    let resolvedCustomTag: MemberTagDto | null = null;
    if (input.customTagId) {
      const tag = await memberTagRepository.findByIdInWorkspace(
        workspaceId,
        input.customTagId
      );
      if (!tag) {
        throw AppError.badRequest(
          "Selected custom tag does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      resolvedCustomTag = toMemberTagDto(tag);
    }

    if (uniqueTeamIds.length > 0) {
      const validTeamCount = await teamRepository.countByIdsInWorkspace(
        workspaceId,
        uniqueTeamIds
      );
      if (validTeamCount !== uniqueTeamIds.length) {
        throw AppError.badRequest(
          "One or more teamIds do not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }

    const [workspace, inviter, existingUser, existingPending] =
      await Promise.all([
        workspaceRepository.findActiveById(workspaceId),
        userRepository.findById(inviterId),
        userRepository.findByEmail(normalizedEmail),
        invitationRepository.findPendingByWorkspaceAndEmail(
          workspaceId,
          normalizedEmail
        ),
      ]);

    if (!workspace) {
      throw AppError.notFound("Workspace not found.");
    }
    if (!inviter) {
      throw AppError.unauthorized("Inviter account not found.");
    }

    if (existingUser) {
      const activeMembership = await membershipRepository.findActiveMembership(
        workspaceId,
        existingUser._id.toString()
      );
      if (activeMembership) {
        throw AppError.conflict(
          "This user is already an active member of the workspace.",
          ErrorCode.ALREADY_MEMBER
        );
      }
    }

    const now = new Date();
    if (existingPending) {
      if (existingPending.expiresAt > now) {
        throw AppError.conflict(
          "A pending invitation already exists for this email address."
        );
      }
      await invitationRepository.markExpired(existingPending._id.toString());
    }

    const rawToken = generateRandomToken(32);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

    const created = await invitationRepository.create({
      workspaceId,
      email: normalizedEmail,
      role: input.role,
      customTagId: input.customTagId ?? null,
      customPermissions,
      teamIds: uniqueTeamIds,
      tokenHash: sha256(rawToken),
      invitedById: inviterId,
      expiresAt,
    });

    const acceptUrl = `${env.CLIENT_URL}/accept-invitation?token=${encodeURIComponent(
      rawToken
    )}`;

    await emailService.sendWorkspaceInvitationEmail(normalizedEmail, {
      workspaceName: workspace.name,
      inviterName: inviter.name,
      inviterTitle: inviter.title,
      role: input.role,
      acceptUrl,
      expiresInDays: 7,
    });

    const hooks = getWorkspaceHooks();
    if (existingUser) {
      await hooks.createNotification({
        workspaceId,
        recipientId: existingUser._id.toString(),
        actorId: inviterId,
        type: "WORKSPACE_INVITE",
        title: `Invited to ${workspace.name}`,
        message: `${inviter.name} invited you to join ${workspace.name} as ${input.role}.`,
        entityType: "WORKSPACE",
        entityId: workspaceId,
        metadata: {
          invitationId: created._id.toString(),
          role: input.role,
          ...(resolvedCustomTag ? { customTagName: resolvedCustomTag.name } : {}),
        },
      });
    }

    await hooks.recordActivity({
      workspaceId,
      actorId: inviterId,
      action: "INVITATION_SENT",
      entityType: "INVITATION",
      entityId: created._id.toString(),
      summary: `Invited ${normalizedEmail} to workspace as ${input.role}${resolvedCustomTag ? ` (${resolvedCustomTag.name})` : ""}`,
    });

    return {
      ...toInvitationDto(created, resolvedCustomTag),
      invitedBy: toUserSummary(inviter),
    };
  }

  async resendInvitation(
    workspaceId: string,
    actorId: string,
    invitationId: string
  ): Promise<HydratedWorkspaceInvitationDto> {
    const invitation = await invitationRepository.findByIdInWorkspace(
      workspaceId,
      invitationId
    );
    if (!invitation) {
      throw AppError.notFound("Invitation not found.");
    }
    if (invitation.status !== "PENDING") {
      throw AppError.badRequest("Only pending invitations can be resent.");
    }

    const [workspace, inviter] = await Promise.all([
      workspaceRepository.findActiveById(workspaceId),
      userRepository.findById(actorId),
    ]);
    if (!workspace) {
      throw AppError.notFound("Workspace not found.");
    }

    const rawToken = generateRandomToken(32);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

    const updated = await invitationRepository.rotateToken(
      invitationId,
      sha256(rawToken),
      expiresAt
    );
    if (!updated) {
      throw AppError.badRequest("Invitation is no longer pending.");
    }

    const acceptUrl = `${env.CLIENT_URL}/accept-invitation?token=${encodeURIComponent(
      rawToken
    )}`;

    await emailService.sendWorkspaceInvitationEmail(updated.email, {
      workspaceName: workspace.name,
      inviterName: inviter?.name ?? "A workspace admin",
      inviterTitle: inviter?.title,
      role: updated.role,
      acceptUrl,
      expiresInDays: 7,
    });

    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "INVITATION_RESENT",
      entityType: "INVITATION",
      entityId: updated._id.toString(),
      summary: `Resent invitation to ${updated.email}`,
    });

    const tagDoc = updated.customTagId
      ? await memberTagRepository.findByIdInWorkspace(
          workspaceId,
          updated.customTagId.toString()
        )
      : null;

    return {
      ...toInvitationDto(updated, tagDoc ? toMemberTagDto(tagDoc) : null),
      invitedBy: inviter ? toUserSummary(inviter) : undefined,
    };
  }

  async revokeInvitation(
    workspaceId: string,
    actorId: string,
    invitationId: string
  ): Promise<void> {
    const existing = await invitationRepository.findByIdInWorkspace(
      workspaceId,
      invitationId
    );
    if (!existing) {
      throw AppError.notFound("Invitation not found.");
    }
    if (existing.status !== "PENDING") {
      throw AppError.badRequest("Only pending invitations can be revoked.");
    }

    const revoked = await invitationRepository.markRevokedIfPending(
      workspaceId,
      invitationId
    );
    if (!revoked) {
      throw AppError.badRequest("Invitation could not be revoked.");
    }

    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "INVITATION_REVOKED",
      entityType: "INVITATION",
      entityId: revoked._id.toString(),
      summary: `Revoked invitation for ${revoked.email}`,
    });
  }

  async previewInvitation(rawToken: string): Promise<InvitationPreviewDto> {
    const invitation = await invitationRepository.findByTokenHash(
      sha256(rawToken)
    );
    if (!invitation) {
      throw AppError.notFound("Invitation not found.");
    }

    const [workspace, inviter, existingAccount, customTag] = await Promise.all([
      workspaceRepository.findActiveById(invitation.workspaceId.toString()),
      userRepository.findById(invitation.invitedById.toString()),
      userRepository.findByEmail(invitation.email),
      invitation.customTagId
        ? memberTagRepository.findByIdInWorkspace(
            invitation.workspaceId.toString(),
            invitation.customTagId.toString()
          )
        : Promise.resolve(null),
    ]);

    if (!workspace) {
      throw AppError.notFound("Workspace no longer exists.");
    }

    const effectiveStatus: InvitationStatus =
      invitation.status === "PENDING" && invitation.expiresAt <= new Date()
        ? "EXPIRED"
        : invitation.status;

    return {
      id: invitation._id.toString(),
      workspaceId: workspace._id.toString(),
      workspaceName: workspace.name,
      inviterName: inviter?.name ?? "Workspace Admin",
      inviterTitle: inviter?.title ?? "Team Member",
      role: invitation.role,
      customTag: customTag
        ? { id: customTag._id.toString(), name: customTag.name, color: customTag.color }
        : null,
      customPermissions: normalizeCustomPermissions(invitation.customPermissions),
      maskedEmail: maskEmail(invitation.email),
      hasExistingAccount: Boolean(existingAccount),
      expiresAt: invitation.expiresAt.toISOString(),
      status: effectiveStatus,
    };
  }

  async listPendingForUser(
    userEmail: string
  ): Promise<PendingUserInvitationDto[]> {
    const invitations = await invitationRepository.findPendingByEmail(userEmail);
    if (invitations.length === 0) {
      return [];
    }

    const workspaceIds = Array.from(
      new Set(invitations.map((inv) => inv.workspaceId.toString()))
    );
    const inviterIds = Array.from(
      new Set(invitations.map((inv) => inv.invitedById.toString()))
    );
    const tagIds = Array.from(
      new Set(
        invitations
          .map((inv) => (inv.customTagId ? inv.customTagId.toString() : null))
          .filter((id): id is string => Boolean(id))
      )
    );

    const [workspaces, inviters, tags] = await Promise.all([
      workspaceRepository.findActiveByIds(workspaceIds),
      userRepository.findByIds(inviterIds),
      tagIds.length > 0
        ? Promise.all(
            workspaceIds.map((wsId) =>
              memberTagRepository.findByIdsInWorkspace(wsId, tagIds)
            )
          ).then((groups) => groups.flat())
        : Promise.resolve([]),
    ]);

    const workspaceById = new Map(
      workspaces.map((ws) => [ws._id.toString(), ws])
    );
    const inviterById = new Map(
      inviters.map((u) => [u._id.toString(), u])
    );
    const tagById = new Map(
      tags.map((t) => [t._id.toString(), { id: t._id.toString(), name: t.name, color: t.color }])
    );

    const results: PendingUserInvitationDto[] = [];
    for (const inv of invitations) {
      const ws = workspaceById.get(inv.workspaceId.toString());
      if (!ws) continue;
      const inviter = inviterById.get(inv.invitedById.toString());
      const tagId = inv.customTagId ? inv.customTagId.toString() : null;
      results.push({
        id: inv._id.toString(),
        workspaceId: ws._id.toString(),
        workspaceName: ws.name,
        workspaceSlug: ws.slug,
        workspaceLogoColor: ws.logoColor,
        workspaceLogoInitials: ws.logoInitials,
        role: inv.role,
        customTag: tagId ? tagById.get(tagId) ?? null : null,
        customPermissions: normalizeCustomPermissions(inv.customPermissions),
        inviterName: inviter?.name ?? "Workspace Admin",
        inviterTitle: inviter?.title ?? "Team Member",
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString(),
      });
    }

    return results;
  }

  async acceptInvitation(
    input: AcceptInvitationDto,
    authenticatedUser: { id: string; email: string } | undefined,
    meta: RequestMeta = {}
  ): Promise<{
    user: UserDto;
    workspace: WorkspaceDto;
    membership: WorkspaceMembershipDto;
    tokens?: IssuedAuthTokens;
  }> {
    if (!authenticatedUser) {
      if (!input.token) {
        throw AppError.validation("Invitation token is required.", [
          { field: "token", message: "Invitation token is required." },
        ]);
      }
      if (!input.name || input.name.trim().length < 2) {
        throw AppError.validation(
          "Your full name is required to accept this invitation.",
          [{ field: "name", message: "Name must be at least 2 characters." }]
        );
      }
      if (!input.password || input.password.length < 6) {
        throw AppError.validation(
          "A password of at least 6 characters is required.",
          [
            {
              field: "password",
              message: "Password must be at least 6 characters.",
            },
          ]
        );
      }

      const invitation = await invitationRepository.findByTokenHash(
        sha256(input.token)
      );
      if (!invitation) {
        throw AppError.notFound("Invitation not found.");
      }
      if (invitation.status !== "PENDING" || invitation.expiresAt <= new Date()) {
        throw AppError.badRequest(
          "This invitation has expired or has already been used."
        );
      }

      const workspace = await workspaceRepository.findActiveById(
        invitation.workspaceId.toString()
      );
      if (!workspace) {
        throw AppError.notFound("Workspace no longer exists.");
      }

      const existingAccount = await userRepository.findByEmail(invitation.email);
      if (existingAccount) {
        throw AppError.conflict(
          "An account with this email already exists. Please sign in to accept this invitation.",
          ErrorCode.EMAIL_EXISTS
        );
      }

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
      const workspaceId = workspace._id.toString();

      const txResult = await withTransaction(async (session) => {
        const accepted = await invitationRepository.markAcceptedIfPending(
          invitation._id.toString(),
          invitation.invitedById.toString(), // placeholder overwritten right below once user created
          session
        );
        if (!accepted) {
          throw AppError.badRequest(
            "This invitation has expired or has already been used."
          );
        }

        const newUser = await userRepository.create(
          {
            name: input.name!.trim(),
            email: invitation.email,
            passwordHash,
            title: "Workspace Member",
            avatarColor: "#6366F1",
            initials: generateInitials(input.name!.trim(), 2),
            timezone: "UTC",
            status: "ACTIVE",
            emailVerified: true,
            hasCompletedOnboarding: true,
          },
          session
        );

        accepted.acceptedByUserId = newUser._id;
        await accepted.save(session ? { session } : undefined);

        const inheritedTagId = invitation.customTagId
          ? invitation.customTagId.toString()
          : null;
        const inheritedPermissions = normalizeCustomPermissions(
          invitation.customPermissions
        );

        const userId = newUser._id.toString();
        const { membership, wasAlreadyActive } =
          await membershipRepository.upsertActiveMembership(
            {
              workspaceId,
              userId,
              role: invitation.role,
              customTagId: inheritedTagId,
              customPermissions: inheritedPermissions,
              invitedById: invitation.invitedById.toString(),
            },
            session
          );

        const updatedWorkspace = !wasAlreadyActive
          ? (await workspaceRepository.incrementMemberCount(
              workspaceId,
              1,
              session
            )) ?? workspace
          : workspace;

        const teamIds = invitation.teamIds.map((id) => id.toString());
        if (teamIds.length > 0) {
          await teamRepository.addUserToTeams(
            workspaceId,
            teamIds,
            userId,
            session
          );
        }

        await getWorkspaceHooks().recordActivity({
          workspaceId,
          actorId: userId,
          action: "INVITATION_ACCEPTED",
          entityType: "INVITATION",
          entityId: accepted._id.toString(),
          summary: `${newUser.name} accepted invitation as ${invitation.role}`,
          session,
        });

        const tagDoc = inheritedTagId
          ? await memberTagRepository.findByIdInWorkspace(
              workspaceId,
              inheritedTagId,
              session
            )
          : null;

        return {
          user: toUserDto(newUser),
          workspace: toWorkspaceDto(updatedWorkspace),
          membership: toMembershipDto(
            membership,
            teamIds,
            tagDoc ? toMemberTagDto(tagDoc) : null
          ),
        };
      });

      await this.invalidateWorkspaceCache(workspaceId);
      const tokens = await authService.issueSessionTokens(
        txResult.user.id,
        meta
      );

      return {
        ...txResult,
        tokens,
      };
    }

    // Authenticated path
    const invitation = input.invitationId
      ? await invitationRepository.findById(input.invitationId)
      : await invitationRepository.findByTokenHash(sha256(input.token!));

    if (!invitation) {
      throw AppError.notFound("Invitation not found.");
    }

    if (
      authenticatedUser.email.toLowerCase().trim() !==
      invitation.email.toLowerCase().trim()
    ) {
      throw AppError.forbidden(
        "This invitation was sent to a different email address."
      );
    }

    if (invitation.status !== "PENDING" || invitation.expiresAt <= new Date()) {
      throw AppError.badRequest(
        "This invitation has expired or has already been used."
      );
    }

    const workspaceId = invitation.workspaceId.toString();
    const workspace = await workspaceRepository.findActiveById(workspaceId);
    if (!workspace) {
      throw AppError.notFound("Workspace no longer exists.");
    }

    const txResult = await withTransaction(async (session) => {
      const accepted = await invitationRepository.markAcceptedIfPending(
        invitation._id.toString(),
        authenticatedUser.id,
        session
      );
      if (!accepted) {
        throw AppError.badRequest(
          "This invitation has expired or has already been used."
        );
      }

      const inheritedTagId = invitation.customTagId
        ? invitation.customTagId.toString()
        : null;
      const inheritedPermissions = normalizeCustomPermissions(
        invitation.customPermissions
      );

      const { membership, wasAlreadyActive } =
        await membershipRepository.upsertActiveMembership(
          {
            workspaceId,
            userId: authenticatedUser.id,
            role: invitation.role,
            customTagId: inheritedTagId,
            customPermissions: inheritedPermissions,
            invitedById: invitation.invitedById.toString(),
          },
          session
        );

      const updatedWorkspace = !wasAlreadyActive
        ? (await workspaceRepository.incrementMemberCount(
            workspaceId,
            1,
            session
          )) ?? workspace
        : workspace;

      const updatedUser = await userRepository.markOnboardingCompleted(
        authenticatedUser.id,
        session
      );
      if (!updatedUser) {
        throw AppError.notFound("User account not found.");
      }

      const teamIds = invitation.teamIds.map((id) => id.toString());
      if (teamIds.length > 0) {
        await teamRepository.addUserToTeams(
          workspaceId,
          teamIds,
          authenticatedUser.id,
          session
        );
      }

      const hooks = getWorkspaceHooks();
      await hooks.markInvitationNotificationsRead({
        userId: authenticatedUser.id,
        invitationId: accepted._id.toString(),
        session,
      });

      await hooks.recordActivity({
        workspaceId,
        actorId: authenticatedUser.id,
        action: "INVITATION_ACCEPTED",
        entityType: "INVITATION",
        entityId: accepted._id.toString(),
        summary: `${updatedUser.name} accepted invitation as ${invitation.role}`,
        session,
      });

      const tagDoc = inheritedTagId
        ? await memberTagRepository.findByIdInWorkspace(
            workspaceId,
            inheritedTagId,
            session
          )
        : null;

      return {
        user: toUserDto(updatedUser),
        workspace: toWorkspaceDto(updatedWorkspace),
        membership: toMembershipDto(
          membership,
          teamIds,
          tagDoc ? toMemberTagDto(tagDoc) : null
        ),
      };
    });

    await this.invalidateWorkspaceCache(workspaceId);
    return txResult;
  }

  async declineInvitation(
    input: DeclineInvitationDto,
    authenticatedUser: { id: string; email: string } | undefined
  ): Promise<void> {
    if (!authenticatedUser && !input.token) {
      throw AppError.validation(
        "Invitation token is required when declining while signed out.",
        [{ field: "token", message: "Invitation token is required." }]
      );
    }

    const invitation = input.token
      ? await invitationRepository.findByTokenHash(sha256(input.token))
      : await invitationRepository.findById(input.invitationId!);

    if (!invitation) {
      throw AppError.notFound("Invitation not found.");
    }

    if (
      authenticatedUser &&
      authenticatedUser.email.toLowerCase().trim() !==
        invitation.email.toLowerCase().trim()
    ) {
      throw AppError.forbidden(
        "This invitation was sent to a different email address."
      );
    }

    if (invitation.status !== "PENDING" || invitation.expiresAt <= new Date()) {
      throw AppError.badRequest(
        "This invitation has expired or has already been responded to."
      );
    }

    const declined = await invitationRepository.markDeclinedIfPending(
      invitation._id.toString()
    );
    if (!declined) {
      throw AppError.badRequest("Invitation could not be declined.");
    }

    const hooks = getWorkspaceHooks();
    if (authenticatedUser) {
      await hooks.markInvitationNotificationsRead({
        userId: authenticatedUser.id,
        invitationId: declined._id.toString(),
      });
    }

    await hooks.recordActivity({
      workspaceId: declined.workspaceId.toString(),
      actorId: authenticatedUser?.id ?? declined.invitedById.toString(),
      action: "INVITATION_DECLINED",
      entityType: "INVITATION",
      entityId: declined._id.toString(),
      summary: `Invitation for ${declined.email} was declined`,
    });
  }
}

export const invitationService = new InvitationService();
