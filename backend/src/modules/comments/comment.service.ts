import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { emitToWorkspace } from "../../infrastructure/socket/socket.server.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import type { AutomationExecutionContext } from "../automations/events/automation-events.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { createNotification } from "../notifications/notification.service.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { TaskModel } from "../tasks/task.model.js";
import { taskRepository } from "../tasks/task.repository.js";
import { userRepository } from "../users/user.repository.js";
import {
  toCommentDto,
  type CommentAuthorSummary,
  type CommentDocument,
  type HydratedCommentDto,
} from "./comment.model.js";
import { commentRepository } from "./comment.repository.js";
import type { CreateCommentDto, UpdateCommentDto } from "./comment.validation.js";

function toAuthorSummary(user: {
  _id: { toString(): string };
  name: string;
  initials: string;
  avatarColor: string;
  avatarUrl?: string;
}): CommentAuthorSummary {
  return {
    id: user._id.toString(),
    name: user.name,
    initials: user.initials,
    avatarColor: user.avatarColor,
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  };
}

export class CommentService {
  private async validateMentions(
    workspaceId: string,
    mentions: readonly string[]
  ): Promise<string[]> {
    const uniqueMentions = Array.from(new Set(mentions));
    if (uniqueMentions.length === 0) return [];

    const activeCount = await membershipRepository.countActiveByUserIds(
      workspaceId,
      uniqueMentions
    );
    if (activeCount !== uniqueMentions.length) {
      throw AppError.badRequest(
        "All mentioned users must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
    return uniqueMentions;
  }

  private async hydrateComments(
    comments: readonly CommentDocument[],
    taskInfoById?: Map<string, { key: string; title: string }>
  ): Promise<HydratedCommentDto[]> {
    if (comments.length === 0) return [];

    const authorIds = Array.from(
      new Set(comments.map((c) => c.authorId.toString()))
    );
    const authors = await userRepository.findByIds(authorIds);
    const authorById = new Map<string, CommentAuthorSummary>();
    for (const user of authors) {
      const summary = toAuthorSummary(user);
      authorById.set(summary.id, summary);
    }

    return comments.map((doc) => {
      const dto = toCommentDto(doc);
      const taskInfo = taskInfoById?.get(dto.taskId);
      return {
        ...dto,
        author: authorById.get(dto.authorId),
        ...(taskInfo
          ? { taskKey: taskInfo.key, taskTitle: taskInfo.title }
          : {}),
      };
    });
  }

  async listRecentWorkspaceComments(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    limit = 20
  ): Promise<HydratedCommentDto[]> {
    const visibleSpaceIds = await getVisibleSpaceIds(
      workspaceId,
      userId,
      canManageWorkspace
    );

    const taskFilter =
      visibleSpaceIds.length > 0
        ? {
            workspaceId,
            $or: [
              { spaceId: { $in: visibleSpaceIds } },
              { assigneeIds: userId },
              { reporterId: userId },
            ],
          }
        : {
            workspaceId,
            $or: [{ assigneeIds: userId }, { reporterId: userId }],
          };

    const visibleTasks = await TaskModel.find(taskFilter, {
      _id: 1,
      key: 1,
      title: 1,
    })
      .lean()
      .exec();

    if (visibleTasks.length === 0) return [];

    const taskInfoById = new Map<string, { key: string; title: string }>();
    const visibleTaskIds: string[] = [];
    for (const t of visibleTasks) {
      const id = t._id.toString();
      visibleTaskIds.push(id);
      taskInfoById.set(id, { key: t.key, title: t.title });
    }

    const comments = await commentRepository.findRecentByTaskIds(
      workspaceId,
      visibleTaskIds,
      limit
    );

    return this.hydrateComments(comments, taskInfoById);
  }

  async listTaskComments(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    taskId: string
  ): Promise<HydratedCommentDto[]> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    const isParticipant =
      task.reporterId.toString() === userId ||
      task.assigneeIds.some((id) => id.toString() === userId);
    if (!isParticipant) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        userId,
        canManageWorkspace
      );
    }

    const comments = await commentRepository.findByTaskId(workspaceId, taskId);
    const taskInfoById = new Map([[taskId, { key: task.key, title: task.title }]]);
    return this.hydrateComments(comments, taskInfoById);
  }

  async createComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    input: CreateCommentDto,
    options?: { automationContext?: AutomationExecutionContext }
  ): Promise<HydratedCommentDto> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    const isParticipant =
      task.reporterId.toString() === actorId ||
      task.assigneeIds.some((id) => id.toString() === actorId);
    if (!options?.automationContext && !isParticipant) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    const mentions = await this.validateMentions(
      workspaceId,
      input.mentions ?? []
    );

    const created = await withTransaction(async (session) => {
      const comment = await commentRepository.create(
        {
          workspaceId,
          taskId,
          authorId: actorId,
          body: input.body,
          mentions,
        },
        session
      );

      await commentRepository.incrementTaskCommentCount(
        workspaceId,
        taskId,
        1,
        session
      );

      const mentionedSet = new Set<string>();
      for (const mentionedUserId of mentions) {
        if (mentionedUserId === actorId) continue;
        mentionedSet.add(mentionedUserId);
        await createNotification({
          workspaceId,
          recipientId: mentionedUserId,
          actorId,
          type: "MENTION",
          title: "You were mentioned in a comment",
          message: `You were mentioned on ${task.key}: "${task.title}"`,
          entityType: "TASK",
          entityId: taskId,
          metadata: { commentId: comment._id.toString() },
          session,
        });
      }

      const commentRecipients = new Set<string>([
        task.reporterId.toString(),
        ...task.assigneeIds.map((id) => id.toString()),
      ]);
      commentRecipients.delete(actorId);

      for (const recipientId of commentRecipients) {
        if (mentionedSet.has(recipientId)) continue;
        await createNotification({
          workspaceId,
          recipientId,
          actorId,
          type: "TASK_COMMENT",
          title: "New comment on task",
          message: `New comment on ${task.key}: "${task.title}"`,
          entityType: "TASK",
          entityId: taskId,
          metadata: { commentId: comment._id.toString() },
          session,
        });
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "COMMENT_CREATED",
        entityType: "COMMENT",
        entityId: comment._id.toString(),
        summary: `Commented on ${task.key}: "${task.title}"`,
        metadata: { taskId },
        session,
      });

      return comment;
    });

    await invalidateWorkspaceCache(workspaceId);
    const taskInfoById = new Map([[taskId, { key: task.key, title: task.title }]]);
    const [hydrated] = await this.hydrateComments([created], taskInfoById);
    emitToWorkspace(workspaceId, "task:comment", {
      workspaceId,
      taskId,
      comment: hydrated,
    });

    const nowIso = new Date().toISOString();
    const commentId = hydrated.id;
    domainEventBus.publish({
      type: "comment.created",
      eventId: `comment.created:${commentId}`,
      workspaceId,
      actorId,
      occurredAt: nowIso,
      context: options?.automationContext,
      payload: {
        commentId,
        entityType: "TASK",
        entityId: taskId,
        body: hydrated.body,
        mentions: hydrated.mentions,
        task: {
          id: task._id.toString(),
          key: task.key,
          workspaceId,
          spaceId: task.spaceId.toString(),
          folderId: task.folderId ? task.folderId.toString() : null,
          listId: task.listId.toString(),
          title: task.title,
          description: task.description,
          statusId: task.statusId.toString(),
          priority: task.priority,
          assigneeIds: task.assigneeIds.map((id) => id.toString()),
          watcherIds: (task.watcherIds ?? []).map((id) => id.toString()),
          reporterId: task.reporterId.toString(),
          tags: task.tags,
          dueDate: task.dueDate ? task.dueDate.toISOString() : null,
          startDate: task.startDate ? task.startDate.toISOString() : null,
          estimatedMinutes: task.estimatedMinutes ?? null,
        },
      },
    });

    if (hydrated.mentions.length > 0) {
      domainEventBus.publish({
        type: "mention.created",
        eventId: `mention.created:${commentId}`,
        workspaceId,
        actorId,
        occurredAt: nowIso,
        context: options?.automationContext,
        payload: {
          entityType: "TASK",
          entityId: taskId,
          commentId,
          mentionedUserIds: hydrated.mentions,
          body: hydrated.body,
        },
      });
    }

    return hydrated;
  }

  async updateComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    commentId: string,
    input: UpdateCommentDto,
    scopedTaskId?: string
  ): Promise<HydratedCommentDto> {
    const existing = await commentRepository.findByIdInWorkspace(
      workspaceId,
      commentId
    );
    if (!existing) {
      throw AppError.notFound("Comment not found.");
    }
    if (scopedTaskId && existing.taskId.toString() !== scopedTaskId) {
      throw AppError.notFound("Comment not found on this task.");
    }

    if (existing.authorId.toString() !== actorId) {
      throw AppError.forbidden("You can only edit your own comments.");
    }

    const task = await taskRepository.findByIdInWorkspace(
      workspaceId,
      existing.taskId.toString()
    );
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }

    const isParticipant =
      task.reporterId.toString() === actorId ||
      task.assigneeIds.some((id) => id.toString() === actorId);
    if (!isParticipant) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    const setFields: Record<string, unknown> = {
      body: input.body,
      isEdited: true,
    };

    if (input.mentions !== undefined) {
      setFields.mentions = await this.validateMentions(
        workspaceId,
        input.mentions
      );
    }

    const updated = await commentRepository.updateByIdInWorkspace(
      workspaceId,
      commentId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Comment not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "COMMENT_UPDATED",
      entityType: "COMMENT",
      entityId: updated._id.toString(),
      summary: `Edited comment on ${task.key}`,
      metadata: { taskId: task._id.toString() },
    });

    const taskInfoById = new Map([
      [task._id.toString(), { key: task.key, title: task.title }],
    ]);
    const [hydrated] = await this.hydrateComments([updated], taskInfoById);
    return hydrated;
  }

  async deleteComment(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canDeleteAnyTask: boolean,
    commentId: string,
    scopedTaskId?: string
  ): Promise<void> {
    const existing = await commentRepository.findByIdInWorkspace(
      workspaceId,
      commentId
    );
    if (!existing) {
      throw AppError.notFound("Comment not found.");
    }
    if (scopedTaskId && existing.taskId.toString() !== scopedTaskId) {
      throw AppError.notFound("Comment not found on this task.");
    }

    const isAuthor = existing.authorId.toString() === actorId;
    if (!isAuthor && !canDeleteAnyTask) {
      throw AppError.forbidden(
        "You do not have permission to delete this comment."
      );
    }

    const task = await taskRepository.findByIdInWorkspace(
      workspaceId,
      existing.taskId.toString()
    );
    if (!task) {
      throw AppError.notFound("Parent task not found.");
    }

    const isParticipant =
      task.reporterId.toString() === actorId ||
      task.assigneeIds.some((id) => id.toString() === actorId);
    if (!isParticipant) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    await withTransaction(async (session) => {
      const deleted = await commentRepository.deleteByIdInWorkspace(
        workspaceId,
        commentId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Comment not found.");
      }

      await commentRepository.incrementTaskCommentCount(
        workspaceId,
        task._id.toString(),
        -1,
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "COMMENT_DELETED",
        entityType: "COMMENT",
        entityId: deleted._id.toString(),
        summary: `Deleted comment on ${task.key}`,
        metadata: { taskId: task._id.toString() },
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }
}

export const commentService = new CommentService();
