import mongoose, { type ClientSession } from "mongoose";
import {
  getCacheProvider,
  invalidateWorkspaceCache,
  workspaceCacheKey,
} from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { WorkspaceModel } from "../workspaces/workspace.model.js";
import {
  toCustomStatusDto,
  type CustomStatusDocument,
  type CustomStatusDto,
} from "./custom-status.model.js";
import { customStatusRepository } from "./custom-status.repository.js";
import type {
  CreateCustomStatusDto,
  UpdateCustomStatusDto,
} from "./custom-status.validation.js";

const STATUSES_CACHE_TTL_SECONDS = 120;

export async function createDefaultStatusesForWorkspace(
  workspaceId: string,
  session?: ClientSession
): Promise<CustomStatusDocument[]> {
  return customStatusRepository.createMany(
    [
      {
        workspaceId,
        name: "To Do",
        color: "#3B82F6",
        category: "NOT_STARTED",
        order: 0,
        isDefault: true,
      },
      {
        workspaceId,
        name: "In Progress",
        color: "#8B5CF6",
        category: "ACTIVE",
        order: 1,
        isDefault: false,
      },
      {
        workspaceId,
        name: "In Review",
        color: "#F59E0B",
        category: "REVIEW",
        order: 2,
        isDefault: false,
      },
      {
        workspaceId,
        name: "Done",
        color: "#10B981",
        category: "DONE",
        order: 3,
        isDefault: false,
      },
    ],
    session
  );
}

export class CustomStatusService {
  private async assertSpaceBelongsToWorkspace(
    workspaceId: string,
    spaceId: string
  ): Promise<void> {
    const spaceModel = mongoose.models.Space;
    if (!spaceModel) return;
    const exists = await spaceModel
      .exists({ _id: spaceId, workspaceId })
      .exec();
    if (!exists) {
      throw AppError.badRequest(
        "Referenced space does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  async listStatuses(
    workspaceId: string,
    spaceId?: string
  ): Promise<CustomStatusDto[]> {
    const cache = getCacheProvider();
    const cacheKey = workspaceCacheKey(workspaceId, "statuses");

    let allDtos = await cache.get<CustomStatusDto[]>(cacheKey);
    if (!allDtos) {
      const docs = await customStatusRepository.findAllInWorkspace(workspaceId);
      allDtos = docs.map((doc) => toCustomStatusDto(doc));
      await cache.set(cacheKey, allDtos, STATUSES_CACHE_TTL_SECONDS);
    }

    if (!spaceId) {
      return allDtos;
    }

    return allDtos.filter(
      (status) => !status.spaceId || status.spaceId === spaceId
    );
  }

  async createStatus(
    workspaceId: string,
    actorId: string,
    input: CreateCustomStatusDto
  ): Promise<CustomStatusDto> {
    if (input.spaceId) {
      await this.assertSpaceBelongsToWorkspace(workspaceId, input.spaceId);
    }

    const created = await withTransaction(async (session) => {
      const existingStatuses = await customStatusRepository.findAllInWorkspace(
        workspaceId,
        session
      );

      if (input.isDefault) {
        await customStatusRepository.clearDefaultInWorkspace(
          workspaceId,
          input.spaceId,
          session
        );
      }

      const nextOrder =
        input.order ??
        (existingStatuses.length > 0
          ? Math.max(...existingStatuses.map((s) => s.order)) + 1
          : 0);

      const status = await customStatusRepository.create(
        {
          workspaceId,
          spaceId: input.spaceId,
          name: input.name,
          color: input.color,
          category: input.category,
          order: nextOrder,
          isDefault: input.isDefault ?? false,
        },
        session
      );

      if (!input.spaceId) {
        await WorkspaceModel.updateOne(
          { _id: workspaceId },
          { $addToSet: { defaultStatusIds: status._id } },
          session ? { session } : undefined
        ).exec();
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "STATUS_CREATED",
        entityType: "STATUS",
        entityId: status._id.toString(),
        summary: `Created status "${status.name}"`,
        session,
      });

      return status;
    });

    await invalidateWorkspaceCache(workspaceId);
    return toCustomStatusDto(created);
  }

  async updateStatus(
    workspaceId: string,
    actorId: string,
    statusId: string,
    input: UpdateCustomStatusDto
  ): Promise<CustomStatusDto> {
    const existing = await customStatusRepository.findByIdInWorkspace(
      workspaceId,
      statusId
    );
    if (!existing) {
      throw AppError.notFound("Status not found.");
    }

    if (input.spaceId) {
      await this.assertSpaceBelongsToWorkspace(workspaceId, input.spaceId);
    }

    const updated = await withTransaction(async (session) => {
      const targetSpaceId =
        input.spaceId === undefined
          ? existing.spaceId?.toString()
          : input.spaceId ?? undefined;

      if (input.isDefault === true) {
        await customStatusRepository.clearDefaultInWorkspace(
          workspaceId,
          targetSpaceId,
          session
        );
      }

      const setFields: Record<string, unknown> = {};
      const unsetFields: Record<string, 1> = {};

      if (input.name !== undefined) setFields.name = input.name;
      if (input.color !== undefined) setFields.color = input.color;
      if (input.category !== undefined) setFields.category = input.category;
      if (input.order !== undefined) setFields.order = input.order;
      if (input.isDefault !== undefined) setFields.isDefault = input.isDefault;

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

      const doc = await customStatusRepository.updateByIdInWorkspace(
        workspaceId,
        statusId,
        updatePayload,
        session
      );
      if (!doc) {
        throw AppError.notFound("Status not found.");
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "STATUS_UPDATED",
        entityType: "STATUS",
        entityId: doc._id.toString(),
        summary: `Updated status "${doc.name}"`,
        session,
      });

      return doc;
    });

    await invalidateWorkspaceCache(workspaceId);
    return toCustomStatusDto(updated);
  }

  async deleteStatus(
    workspaceId: string,
    actorId: string,
    statusId: string
  ): Promise<void> {
    await withTransaction(async (session) => {
      const allStatuses = await customStatusRepository.findAllInWorkspace(
        workspaceId,
        session
      );
      const target = allStatuses.find((s) => s._id.toString() === statusId);
      if (!target) {
        throw AppError.notFound("Status not found.");
      }

      const remaining = allStatuses.filter((s) => s._id.toString() !== statusId);
      if (remaining.length === 0) {
        throw AppError.badRequest(
          "Cannot delete the last remaining status in the workspace."
        );
      }

      const workspaceScopedRemaining = remaining.filter((s) => !s.spaceId);
      const candidatePool =
        workspaceScopedRemaining.length > 0 ? workspaceScopedRemaining : remaining;

      const fallback =
        candidatePool.find((s) => s.isDefault) ?? candidatePool[0];

      if (mongoose.models.Task) {
        await mongoose.models.Task.updateMany(
          { workspaceId, statusId: target._id },
          { $set: { statusId: fallback._id } },
          session ? { session } : undefined
        ).exec();
      }

      if (mongoose.models.Space) {
        await mongoose.models.Space.updateMany(
          { workspaceId, statusIds: target._id },
          { $pull: { statusIds: target._id } },
          session ? { session } : undefined
        ).exec();
      }

      if (mongoose.models.List) {
        await mongoose.models.List.updateMany(
          { workspaceId, statusIds: target._id },
          { $pull: { statusIds: target._id } },
          session ? { session } : undefined
        ).exec();
      }

      await WorkspaceModel.updateOne(
        { _id: workspaceId },
        { $pull: { defaultStatusIds: target._id } },
        session ? { session } : undefined
      ).exec();

      if (target.isDefault && !fallback.isDefault) {
        await customStatusRepository.updateByIdInWorkspace(
          workspaceId,
          fallback._id.toString(),
          { $set: { isDefault: true } },
          session
        );
      }

      await customStatusRepository.deleteByIdInWorkspace(
        workspaceId,
        statusId,
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "STATUS_DELETED",
        entityType: "STATUS",
        entityId: target._id.toString(),
        summary: `Deleted status "${target.name}" and reassigned tasks to "${fallback.name}"`,
        metadata: {
          fallbackStatusId: fallback._id.toString(),
        },
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }
}

export const customStatusService = new CustomStatusService();
