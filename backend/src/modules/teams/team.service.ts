import { getCacheProvider } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { getWorkspaceHooks } from "../workspaces/workspace-hooks.port.js";
import { toTeamDto, type TeamDto } from "./team.model.js";
import { teamRepository } from "./team.repository.js";
import type { CreateTeamDto, UpdateTeamDto } from "./team.validation.js";

export class TeamService {
  private async invalidateWorkspaceCache(workspaceId: string): Promise<void> {
    await getCacheProvider().delByPrefix(`pf:ws:${workspaceId}:`);
  }

  private async validateActiveWorkspaceUsers(
    workspaceId: string,
    userIds: readonly string[]
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds));
    if (uniqueIds.length === 0) return;

    const activeCount = await membershipRepository.countActiveByUserIds(
      workspaceId,
      uniqueIds
    );
    if (activeCount !== uniqueIds.length) {
      throw AppError.badRequest(
        "Team lead and all team members must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  async listTeams(workspaceId: string): Promise<TeamDto[]> {
    const teams = await teamRepository.findAllInWorkspace(workspaceId);
    return teams.map((team) => toTeamDto(team));
  }

  async createTeam(
    workspaceId: string,
    actorId: string,
    input: CreateTeamDto
  ): Promise<TeamDto> {
    const existing = await teamRepository.findByNameInWorkspace(
      workspaceId,
      input.name
    );
    if (existing) {
      throw AppError.conflict("A team with this name already exists in the workspace.");
    }

    const memberIds = Array.from(new Set([input.leadId, ...input.memberIds]));
    if (memberIds.length > 200) {
      throw AppError.validation("A team cannot exceed 200 members.", [
        { field: "memberIds", message: "Maximum 200 members allowed." },
      ]);
    }

    await this.validateActiveWorkspaceUsers(workspaceId, memberIds);

    const created = await teamRepository.create({
      workspaceId,
      name: input.name,
      description: input.description ?? "",
      color: input.color ?? "#6366F1",
      leadId: input.leadId,
      memberIds,
    });

    await this.invalidateWorkspaceCache(workspaceId);
    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "TEAM_CREATED",
      entityType: "TEAM",
      entityId: created._id.toString(),
      summary: `Created team "${created.name}"`,
    });

    return toTeamDto(created);
  }

  async updateTeam(
    workspaceId: string,
    actorId: string,
    teamId: string,
    input: UpdateTeamDto
  ): Promise<TeamDto> {
    const existing = await teamRepository.findByIdInWorkspace(workspaceId, teamId);
    if (!existing) {
      throw AppError.notFound("Team not found.");
    }

    if (input.name && input.name !== existing.name) {
      const duplicate = await teamRepository.findByNameInWorkspace(
        workspaceId,
        input.name
      );
      if (duplicate && duplicate._id.toString() !== teamId) {
        throw AppError.conflict(
          "A team with this name already exists in the workspace."
        );
      }
    }

    const nextLeadId = input.leadId ?? existing.leadId.toString();
    const baseMembers =
      input.memberIds !== undefined
        ? input.memberIds
        : existing.memberIds.map((m) => m.toString());
    const nextMemberIds = Array.from(new Set([nextLeadId, ...baseMembers]));

    if (nextMemberIds.length > 200) {
      throw AppError.validation("A team cannot exceed 200 members.", [
        { field: "memberIds", message: "Maximum 200 members allowed." },
      ]);
    }

    await this.validateActiveWorkspaceUsers(workspaceId, nextMemberIds);

    const updatePayload: Record<string, unknown> = {
      memberIds: nextMemberIds,
    };
    if (input.name !== undefined) updatePayload.name = input.name;
    if (input.description !== undefined) updatePayload.description = input.description;
    if (input.color !== undefined) updatePayload.color = input.color;
    if (input.leadId !== undefined) updatePayload.leadId = input.leadId;

    const updated = await teamRepository.updateByIdInWorkspace(
      workspaceId,
      teamId,
      updatePayload
    );
    if (!updated) {
      throw AppError.notFound("Team not found.");
    }

    await this.invalidateWorkspaceCache(workspaceId);
    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "TEAM_UPDATED",
      entityType: "TEAM",
      entityId: updated._id.toString(),
      summary: `Updated team "${updated.name}"`,
    });

    return toTeamDto(updated);
  }

  async deleteTeam(
    workspaceId: string,
    actorId: string,
    teamId: string
  ): Promise<void> {
    const deleted = await teamRepository.deleteByIdInWorkspace(
      workspaceId,
      teamId
    );
    if (!deleted) {
      throw AppError.notFound("Team not found.");
    }

    await this.invalidateWorkspaceCache(workspaceId);
    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "TEAM_DELETED",
      entityType: "TEAM",
      entityId: deleted._id.toString(),
      summary: `Deleted team "${deleted.name}"`,
    });
  }
}

export const teamService = new TeamService();
