import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { emitToWorkspace } from "../../infrastructure/socket/socket.server.js";
import { AppError } from "../../shared/errors/app-error.js";
import { slugify } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { WorkspaceInvitationModel } from "../invitations/invitation.model.js";
import { WorkspaceMembershipModel } from "../memberships/membership.model.js";
import { getWorkspaceHooks } from "../workspaces/workspace-hooks.port.js";
import { toMemberTagDto, type MemberTagDto } from "./member-tag.model.js";
import { memberTagRepository } from "./member-tag.repository.js";
import type {
  CreateMemberTagDto,
  UpdateMemberTagDto,
} from "./member-tag.validation.js";

function normalizeTagSlug(name: string): string {
  const base = slugify(name);
  return base === "workspace" && name.trim().toLowerCase() !== "workspace"
    ? `tag-${Date.now().toString(36)}`
    : base;
}

export class MemberTagService {
  async listTags(workspaceId: string): Promise<MemberTagDto[]> {
    const tags = await memberTagRepository.findAllInWorkspace(workspaceId);
    return tags.map((tag) => toMemberTagDto(tag));
  }

  async createTag(
    workspaceId: string,
    actorId: string,
    input: CreateMemberTagDto
  ): Promise<MemberTagDto> {
    const slug = normalizeTagSlug(input.name);
    const existing = await memberTagRepository.findBySlugInWorkspace(
      workspaceId,
      slug
    );
    if (existing) {
      throw AppError.conflict(
        `A custom tag named "${existing.name}" already exists in this workspace.`
      );
    }

    const created = await memberTagRepository.create({
      workspaceId,
      name: input.name.trim(),
      slug,
      color: input.color,
      description: input.description ?? "",
      createdById: actorId,
    });

    await invalidateWorkspaceCache(workspaceId);
    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "MEMBER_TAG_CREATED",
      entityType: "MEMBER_TAG",
      entityId: created._id.toString(),
      summary: `Created member tag "${created.name}"`,
    });

    const dto = toMemberTagDto(created);
    emitToWorkspace(workspaceId, "memberTag:created", {
      workspaceId,
      tag: dto,
    });
    return dto;
  }

  async updateTag(
    workspaceId: string,
    actorId: string,
    tagId: string,
    input: UpdateMemberTagDto
  ): Promise<MemberTagDto> {
    const existing = await memberTagRepository.findByIdInWorkspace(
      workspaceId,
      tagId
    );
    if (!existing) {
      throw AppError.notFound("Custom member tag not found.");
    }

    const updateFields: {
      name?: string;
      slug?: string;
      color?: string;
      description?: string;
    } = {};

    if (input.name !== undefined) {
      const nextSlug = normalizeTagSlug(input.name);
      const conflict = await memberTagRepository.findBySlugInWorkspace(
        workspaceId,
        nextSlug
      );
      if (conflict && conflict._id.toString() !== tagId) {
        throw AppError.conflict(
          `Another custom tag named "${conflict.name}" already exists.`
        );
      }
      updateFields.name = input.name.trim();
      updateFields.slug = nextSlug;
    }
    if (input.color !== undefined) {
      updateFields.color = input.color;
    }
    if (input.description !== undefined) {
      updateFields.description = input.description;
    }

    const updated = await memberTagRepository.updateByIdInWorkspace(
      workspaceId,
      tagId,
      updateFields
    );
    if (!updated) {
      throw AppError.notFound("Custom member tag not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await getWorkspaceHooks().recordActivity({
      workspaceId,
      actorId,
      action: "MEMBER_TAG_UPDATED",
      entityType: "MEMBER_TAG",
      entityId: updated._id.toString(),
      summary: `Updated member tag "${updated.name}"`,
    });

    const dto = toMemberTagDto(updated);
    emitToWorkspace(workspaceId, "memberTag:updated", {
      workspaceId,
      tag: dto,
    });
    return dto;
  }

  async deleteTag(
    workspaceId: string,
    actorId: string,
    tagId: string
  ): Promise<void> {
    const deleted = await withTransaction(async (session) => {
      const target = await memberTagRepository.deleteByIdInWorkspace(
        workspaceId,
        tagId,
        session
      );
      if (!target) {
        throw AppError.notFound("Custom member tag not found.");
      }

      const opts = session ? { session } : undefined;
      await Promise.all([
        WorkspaceMembershipModel.updateMany(
          { workspaceId, customTagId: target._id },
          { $set: { customTagId: null } },
          opts
        ).exec(),
        WorkspaceInvitationModel.updateMany(
          { workspaceId, customTagId: target._id },
          { $set: { customTagId: null } },
          opts
        ).exec(),
      ]);

      await getWorkspaceHooks().recordActivity({
        workspaceId,
        actorId,
        action: "MEMBER_TAG_DELETED",
        entityType: "MEMBER_TAG",
        entityId: target._id.toString(),
        summary: `Deleted member tag "${target.name}"`,
        session,
      });

      return target;
    });

    await invalidateWorkspaceCache(workspaceId);
    emitToWorkspace(workspaceId, "memberTag:deleted", {
      workspaceId,
      tagId: deleted._id.toString(),
    });
  }
}

export const memberTagService = new MemberTagService();
