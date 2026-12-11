import mongoose from "mongoose";
import {
  getCacheProvider,
  invalidateWorkspaceCache,
  workspaceCacheKey,
} from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { toCustomFieldDto, type CustomFieldDto } from "./custom-field.model.js";
import { customFieldRepository } from "./custom-field.repository.js";
import type {
  CreateCustomFieldDto,
  UpdateCustomFieldDto,
} from "./custom-field.validation.js";

const CUSTOM_FIELDS_CACHE_TTL_SECONDS = 120;

export class CustomFieldService {
  private async assertSpaceBelongsToWorkspace(
    workspaceId: string,
    spaceId: string
  ): Promise<void> {
    const spaceModel = mongoose.models.Space;
    if (!spaceModel) {
      throw AppError.badRequest(
        "Referenced space does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const exists = await spaceModel.exists({ _id: spaceId, workspaceId }).exec();
    if (!exists) {
      throw AppError.badRequest(
        "Referenced space does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  async listCustomFields(
    workspaceId: string,
    spaceId?: string
  ): Promise<CustomFieldDto[]> {
    const cache = getCacheProvider();
    const cacheKey = workspaceCacheKey(workspaceId, "custom-fields");

    let allDtos = await cache.get<CustomFieldDto[]>(cacheKey);
    if (!allDtos) {
      const docs = await customFieldRepository.findAllInWorkspace(workspaceId);
      allDtos = docs.map((doc) => toCustomFieldDto(doc));
      await cache.set(cacheKey, allDtos, CUSTOM_FIELDS_CACHE_TTL_SECONDS);
    }

    if (!spaceId) {
      return allDtos;
    }

    return allDtos.filter((field) => !field.spaceId || field.spaceId === spaceId);
  }

  async createCustomField(
    workspaceId: string,
    actorId: string,
    input: CreateCustomFieldDto
  ): Promise<CustomFieldDto> {
    if (input.spaceId) {
      await this.assertSpaceBelongsToWorkspace(workspaceId, input.spaceId);
    }

    const created = await customFieldRepository.create({
      workspaceId,
      spaceId: input.spaceId,
      name: input.name,
      type: input.type,
      description: input.description,
      required: input.required ?? false,
      options: input.type === "DROPDOWN" ? input.options : [],
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "CUSTOM_FIELD_CREATED",
      entityType: "CUSTOM_FIELD",
      entityId: created._id.toString(),
      summary: `Created custom field "${created.name}"`,
    });

    return toCustomFieldDto(created);
  }

  async updateCustomField(
    workspaceId: string,
    actorId: string,
    fieldId: string,
    input: UpdateCustomFieldDto
  ): Promise<CustomFieldDto> {
    const existing = await customFieldRepository.findByIdInWorkspace(
      workspaceId,
      fieldId
    );
    if (!existing) {
      throw AppError.notFound("Custom field not found.");
    }

    if (input.spaceId) {
      await this.assertSpaceBelongsToWorkspace(workspaceId, input.spaceId);
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.name !== undefined) setFields.name = input.name;
    if (input.type !== undefined) setFields.type = input.type;
    if (input.required !== undefined) setFields.required = input.required;
    if (input.options !== undefined) setFields.options = input.options;

    if (input.description === null) {
      unsetFields.description = 1;
    } else if (input.description !== undefined) {
      setFields.description = input.description;
    }

    if (input.spaceId === null) {
      unsetFields.spaceId = 1;
    } else if (input.spaceId !== undefined) {
      setFields.spaceId = input.spaceId;
    }

    const updatePayload: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    } = {};
    if (Object.keys(setFields).length > 0) updatePayload.$set = setFields;
    if (Object.keys(unsetFields).length > 0) updatePayload.$unset = unsetFields;

    const updated = await customFieldRepository.updateByIdInWorkspace(
      workspaceId,
      fieldId,
      updatePayload
    );
    if (!updated) {
      throw AppError.notFound("Custom field not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "CUSTOM_FIELD_UPDATED",
      entityType: "CUSTOM_FIELD",
      entityId: updated._id.toString(),
      summary: `Updated custom field "${updated.name}"`,
    });

    return toCustomFieldDto(updated);
  }

  async deleteCustomField(
    workspaceId: string,
    actorId: string,
    fieldId: string
  ): Promise<void> {
    await withTransaction(async (session) => {
      const deleted = await customFieldRepository.deleteByIdInWorkspace(
        workspaceId,
        fieldId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Custom field not found.");
      }

      if (mongoose.models.Task) {
        await mongoose.models.Task.updateMany(
          { workspaceId },
          { $pull: { customFieldValues: { fieldId: deleted._id } } },
          session ? { session } : undefined
        ).exec();
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "CUSTOM_FIELD_DELETED",
        entityType: "CUSTOM_FIELD",
        entityId: deleted._id.toString(),
        summary: `Deleted custom field "${deleted.name}"`,
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }
}

export const customFieldService = new CustomFieldService();
