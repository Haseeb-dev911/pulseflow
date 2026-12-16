import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import type { AutomationExecutionContext } from "../automations/events/automation-events.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { assertSpaceAccess } from "../spaces/space.service.js";
import { taskRepository } from "../tasks/task.repository.js";
import { SubtaskModel, toSubtaskDto, type SubtaskDto } from "./subtask.model.js";
import { subtaskRepository } from "./subtask.repository.js";
import type { CreateSubtaskDto, UpdateSubtaskDto } from "./subtask.validation.js";

export class SubtaskService {
  private async assertActiveWorkspaceMember(
    workspaceId: string,
    userId: string
  ): Promise<void> {
    const membership = await membershipRepository.findActiveMembership(
      workspaceId,
      userId
    );
    if (!membership) {
      throw AppError.badRequest(
        "Subtask assignee must be an active member of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async assertParentTaskAccess(
    workspaceId: string,
    taskId: string,
    userId: string,
    canManageWorkspace: boolean
  ) {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }
    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      userId,
      canManageWorkspace
    );
    return task;
  }

  async createSubtask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    input: CreateSubtaskDto,
    options?: { automationContext?: AutomationExecutionContext }
  ): Promise<SubtaskDto> {
    const task = options?.automationContext
      ? await taskRepository.findByIdInWorkspace(workspaceId, taskId)
      : await this.assertParentTaskAccess(
          workspaceId,
          taskId,
          actorId,
          canManageWorkspace
        );
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }

    if (input.parentSubtaskId) {
      const parentSubtask = await subtaskRepository.findByIdInTask(
        workspaceId,
        taskId,
        input.parentSubtaskId
      );
      if (!parentSubtask) {
        throw AppError.badRequest(
          "Referenced parent subtask does not belong to this task.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }

    if (input.assigneeId) {
      await this.assertActiveWorkspaceMember(workspaceId, input.assigneeId);
    }

    const order =
      input.order ?? (await subtaskRepository.countInTask(workspaceId, taskId));

    const created = await subtaskRepository.create({
      workspaceId,
      taskId,
      parentSubtaskId: input.parentSubtaskId ?? null,
      title: input.title,
      completed: input.completed ?? false,
      assigneeId: input.assigneeId ?? null,
      dueDate: input.dueDate ?? null,
      order,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SUBTASK_CREATED",
      entityType: "SUBTASK",
      entityId: created._id.toString(),
      summary: `Added subtask "${created.title}" to ${task.key}`,
      metadata: { taskId },
    });

    domainEventBus.publish({
      type: "subtask.created",
      eventId: `subtask.created:${created._id.toString()}:${Date.now()}`,
      workspaceId,
      actorId,
      occurredAt: new Date().toISOString(),
      context: options?.automationContext,
      payload: {
        subtaskId: created._id.toString(),
        taskId,
        title: created.title,
        completed: created.completed,
      },
    });

    return toSubtaskDto(created);
  }

  async updateSubtask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    subtaskId: string,
    input: UpdateSubtaskDto,
    options?: { automationContext?: AutomationExecutionContext }
  ): Promise<SubtaskDto> {
    const task = options?.automationContext
      ? await taskRepository.findByIdInWorkspace(workspaceId, taskId)
      : await this.assertParentTaskAccess(
          workspaceId,
          taskId,
          actorId,
          canManageWorkspace
        );
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }

    const existing = await subtaskRepository.findByIdInTask(
      workspaceId,
      taskId,
      subtaskId
    );
    if (!existing) {
      throw AppError.notFound("Subtask not found.");
    }

    if (input.assigneeId) {
      await this.assertActiveWorkspaceMember(workspaceId, input.assigneeId);
    }

    if (input.parentSubtaskId !== undefined && input.parentSubtaskId !== null) {
      if (input.parentSubtaskId === subtaskId) {
        throw AppError.badRequest("A subtask cannot be its own parent.");
      }
      const allTaskSubtasks = await subtaskRepository.findAllInTask(
        workspaceId,
        taskId
      );
      const byId = new Map(
        allTaskSubtasks.map((st) => [st._id.toString(), st])
      );
      const targetParent = byId.get(input.parentSubtaskId);
      if (!targetParent) {
        throw AppError.badRequest(
          "Referenced parent subtask does not belong to this task.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      // Walk ancestors to prevent cycles in subtask hierarchy
      let cursor: string | undefined = targetParent.parentSubtaskId?.toString();
      const visited = new Set<string>([input.parentSubtaskId]);
      while (cursor) {
        if (cursor === subtaskId) {
          throw AppError.badRequest(
            "Cannot set a descendant subtask as parent (cycle detected)."
          );
        }
        if (visited.has(cursor)) break;
        visited.add(cursor);
        cursor = byId.get(cursor)?.parentSubtaskId?.toString();
      }
    }

    const setFields: Record<string, unknown> = {};
    if (input.parentSubtaskId !== undefined) {
      setFields.parentSubtaskId = input.parentSubtaskId;
    }
    if (input.title !== undefined) setFields.title = input.title;
    if (input.completed !== undefined) setFields.completed = input.completed;
    if (input.assigneeId !== undefined) setFields.assigneeId = input.assigneeId;
    if (input.dueDate !== undefined) setFields.dueDate = input.dueDate;
    if (input.order !== undefined) setFields.order = input.order;

    const updated = await subtaskRepository.updateByIdInTask(
      workspaceId,
      taskId,
      subtaskId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Subtask not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SUBTASK_UPDATED",
      entityType: "SUBTASK",
      entityId: updated._id.toString(),
      summary: `Updated subtask "${updated.title}" on ${task.key}`,
      metadata: { taskId },
    });

    if (!existing.completed && updated.completed) {
      const [totalSubtasks, remainingIncompleteCount] = await Promise.all([
        SubtaskModel.countDocuments({ workspaceId, taskId }).exec(),
        SubtaskModel.countDocuments({
          workspaceId,
          taskId,
          completed: false,
        }).exec(),
      ]);

      const nowIso = new Date().toISOString();
      const baseEventId = `${updated._id.toString()}:${Date.now()}`;
      domainEventBus.publish({
        type: "subtask.completed",
        eventId: `subtask.completed:${baseEventId}`,
        workspaceId,
        actorId,
        occurredAt: nowIso,
        context: options?.automationContext,
        payload: {
          subtaskId: updated._id.toString(),
          taskId,
          title: updated.title,
          remainingIncompleteCount,
        },
      });

      if (totalSubtasks > 0 && remainingIncompleteCount === 0) {
        domainEventBus.publish({
          type: "task.all_subtasks_completed",
          eventId: `task.all_subtasks_completed:${taskId}:${baseEventId}`,
          workspaceId,
          actorId,
          occurredAt: nowIso,
          context: options?.automationContext,
          payload: {
            taskId,
            totalSubtasks,
          },
        });
      }
    }

    return toSubtaskDto(updated);
  }

  async deleteSubtask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    subtaskId: string
  ): Promise<void> {
    const task = await this.assertParentTaskAccess(
      workspaceId,
      taskId,
      actorId,
      canManageWorkspace
    );

    const allSubtasks = await subtaskRepository.findAllInTask(workspaceId, taskId);
    const target = allSubtasks.find((s) => s._id.toString() === subtaskId);
    if (!target) {
      throw AppError.notFound("Subtask not found.");
    }

    // Collect target subtask and all nested descendants recursively
    const childrenByParent = new Map<string, string[]>();
    for (const s of allSubtasks) {
      const parentId = s.parentSubtaskId?.toString();
      if (parentId) {
        const list = childrenByParent.get(parentId) ?? [];
        list.push(s._id.toString());
        childrenByParent.set(parentId, list);
      }
    }

    const idsToDelete: string[] = [];
    const queue: string[] = [subtaskId];
    const seen = new Set<string>([subtaskId]);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      idsToDelete.push(curr);
      for (const childId of childrenByParent.get(curr) ?? []) {
        if (!seen.has(childId)) {
          seen.add(childId);
          queue.push(childId);
        }
      }
    }

    await subtaskRepository.deleteManyByIdsInTask(
      workspaceId,
      taskId,
      idsToDelete
    );

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SUBTASK_DELETED",
      entityType: "SUBTASK",
      entityId: target._id.toString(),
      summary: `Deleted subtask "${target.title}" from ${task.key}`,
      metadata: { taskId, deletedCount: idsToDelete.length },
    });
  }
}

export const subtaskService = new SubtaskService();
