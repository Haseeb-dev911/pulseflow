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

    if (input.assigneeId) {
      await this.assertActiveWorkspaceMember(workspaceId, input.assigneeId);
    }

    const order =
      input.order ?? (await subtaskRepository.countInTask(workspaceId, taskId));

    const created = await subtaskRepository.create({
      workspaceId,
      taskId,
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

    const setFields: Record<string, unknown> = {};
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

    const deleted = await subtaskRepository.deleteByIdInTask(
      workspaceId,
      taskId,
      subtaskId
    );
    if (!deleted) {
      throw AppError.notFound("Subtask not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "SUBTASK_DELETED",
      entityType: "SUBTASK",
      entityId: deleted._id.toString(),
      summary: `Deleted subtask "${deleted.title}" from ${task.key}`,
      metadata: { taskId },
    });
  }
}

export const subtaskService = new SubtaskService();
