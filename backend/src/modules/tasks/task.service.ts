import mongoose, { type ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import {
  emitToUser,
  emitToWorkspace,
} from "../../infrastructure/socket/socket.server.js";
import { getStorageProvider } from "../../infrastructure/storage/index.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { customFieldRepository } from "../custom-fields/custom-field.repository.js";
import { customStatusRepository } from "../custom-statuses/custom-status.repository.js";
import { goalService } from "../goals/goal.service.js";
import { listRepository } from "../lists/list.repository.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { createNotification } from "../notifications/notification.service.js";
import { spaceRepository } from "../spaces/space.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import {
  SubtaskModel,
  toSubtaskDto,
  type SubtaskDto,
} from "../subtasks/subtask.model.js";
import {
  toTaskDependencyDto,
  wouldCreateDependencyCycle,
  type TaskDependencyDto,
} from "./task-dependency.model.js";
import {
  toTaskDto,
  type ITaskCustomFieldValue,
  type TaskDocument,
  type TaskDto,
} from "./task.model.js";
import { taskRepository } from "./task.repository.js";
import type {
  CreateTaskDto,
  ListTasksQueryDto,
  ReorderTasksDto,
  UpdateTaskDto,
} from "./task.validation.js";

export class TaskService {
  private async emitTaskRealtime(
    workspaceId: string,
    spaceId: string,
    taskContext: { reporterId?: string; assigneeIds?: readonly string[] },
    event: string,
    payload: unknown
  ): Promise<void> {
    const space = await spaceRepository.findByIdInWorkspace(workspaceId, spaceId);
    if (!space?.isPrivate) {
      emitToWorkspace(workspaceId, event, payload);
      return;
    }

    const recipients = new Set<string>(
      space.memberIds.map((id) => id.toString())
    );
    if (taskContext.reporterId) recipients.add(taskContext.reporterId);
    for (const assigneeId of taskContext.assigneeIds ?? []) {
      recipients.add(assigneeId);
    }

    const activeMembers = await membershipRepository.findAllActiveInWorkspace(workspaceId);
    for (const m of activeMembers) {
      if (m.role === "OWNER" || m.role === "ADMIN") {
        recipients.add(m.userId.toString());
      }
    }

    for (const uid of recipients) {
      emitToUser(uid, event, payload);
    }
  }

  async hydrateTasks(
    workspaceId: string,
    tasks: readonly TaskDocument[]
  ): Promise<TaskDto[]> {
    if (tasks.length === 0) return [];

    const taskIds = tasks.map((task) => task._id.toString());

    const [subtaskDocs, dependencyDocs] = await Promise.all([
      SubtaskModel.find({ workspaceId, taskId: { $in: taskIds } })
        .sort({ order: 1, createdAt: 1 })
        .exec(),
      taskRepository.findDependenciesByTaskIds(workspaceId, taskIds),
    ]);

    const subtasksByTaskId = new Map<string, SubtaskDto[]>();
    for (const subtaskDoc of subtaskDocs) {
      const tid = subtaskDoc.taskId.toString();
      let arr = subtasksByTaskId.get(tid);
      if (!arr) {
        arr = [];
        subtasksByTaskId.set(tid, arr);
      }
      arr.push(toSubtaskDto(subtaskDoc));
    }

    const depsByTaskId = new Map<string, string[]>();
    for (const depDoc of dependencyDocs) {
      const tid = depDoc.taskId.toString();
      let arr = depsByTaskId.get(tid);
      if (!arr) {
        arr = [];
        depsByTaskId.set(tid, arr);
      }
      arr.push(depDoc.dependsOnTaskId.toString());
    }

    return tasks.map((task) => {
      const id = task._id.toString();
      return toTaskDto(task, {
        subtasks: subtasksByTaskId.get(id) ?? [],
        dependencyTaskIds: depsByTaskId.get(id) ?? [],
      });
    });
  }

  private async validateActiveWorkspaceUsers(
    workspaceId: string,
    userIds: readonly string[],
    session?: ClientSession
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds));
    if (uniqueIds.length === 0) return;

    const activeCount = await membershipRepository.countActiveByUserIds(
      workspaceId,
      uniqueIds,
      session
    );
    if (activeCount !== uniqueIds.length) {
      throw AppError.badRequest(
        "All assignees must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async validateStatusInWorkspace(
    workspaceId: string,
    statusId: string,
    session?: ClientSession
  ) {
    const status = await customStatusRepository.findByIdInWorkspace(
      workspaceId,
      statusId,
      session
    );
    if (!status) {
      throw AppError.badRequest(
        "Referenced statusId does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
    return status;
  }

  private async resolveDefaultStatusId(
    workspaceId: string,
    listStatusIds: readonly mongoose.Types.ObjectId[],
    session?: ClientSession
  ): Promise<string> {
    if (listStatusIds.length > 0) {
      return listStatusIds[0].toString();
    }
    const workspaceStatuses = await customStatusRepository.findAllInWorkspace(
      workspaceId,
      session
    );
    if (workspaceStatuses.length === 0) {
      throw AppError.badRequest(
        "No custom statuses configured for this workspace."
      );
    }
    const defaultStatus =
      workspaceStatuses.find((s) => s.isDefault) ?? workspaceStatuses[0];
    return defaultStatus._id.toString();
  }

  private async validateCustomFieldValues(
    workspaceId: string,
    values: ReadonlyArray<{ fieldId: string; value: string | number | boolean | null }>,
    session?: ClientSession
  ): Promise<ITaskCustomFieldValue[]> {
    if (values.length === 0) return [];

    const workspaceFields = await customFieldRepository.findAllInWorkspace(
      workspaceId,
      session
    );
    const validFieldIds = new Set(workspaceFields.map((f) => f._id.toString()));

    const deduped = new Map<string, ITaskCustomFieldValue>();
    for (const item of values) {
      if (!validFieldIds.has(item.fieldId)) {
        throw AppError.badRequest(
          "One or more custom field IDs do not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      deduped.set(item.fieldId, {
        fieldId: new mongoose.Types.ObjectId(item.fieldId),
        value: item.value,
      });
    }

    return Array.from(deduped.values());
  }

  async listTasks(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: ListTasksQueryDto
  ): Promise<{ items: TaskDto[]; meta: PaginationMeta }> {
    let visibleSpaceIds: string[];

    if (query.spaceId) {
      await assertSpaceAccess(
        workspaceId,
        query.spaceId,
        userId,
        canManageWorkspace
      );
      visibleSpaceIds = [query.spaceId];
    } else {
      visibleSpaceIds = await getVisibleSpaceIds(
        workspaceId,
        userId,
        canManageWorkspace
      );
    }

    const pagination = parsePagination(
      { page: query.page, limit: query.limit },
      20,
      100
    );

    const folderId =
      query.folderId === "null" ? null : query.folderId;

    const { items, total } = await taskRepository.listPaginated(
      workspaceId,
      visibleSpaceIds,
      {
        spaceId: query.spaceId,
        folderId,
        listId: query.listId,
        statusId: query.statusId,
        priority: query.priority,
        assigneeId: query.assigneeId,
        reporterId: query.reporterId,
        includeAssignedForUserId: !query.spaceId ? userId : undefined,
        tag: query.tag,
        isArchived: query.isArchived,
        search: query.search,
        dueDateFrom: query.dueDateFrom,
        dueDateTo: query.dueDateTo,
        startDateFrom: query.startDateFrom,
        startDateTo: query.startDateTo,
        unscheduled: query.unscheduled,
      },
      query.sort,
      { skip: pagination.skip, limit: pagination.limit }
    );

    const hydrated = await this.hydrateTasks(workspaceId, items);

    return {
      items: hydrated,
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async getTaskById(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    taskId: string
  ): Promise<TaskDto> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    const isAssigneeOrReporter =
      task.reporterId.toString() === userId ||
      task.assigneeIds.some((id) => id.toString() === userId);
    if (!isAssigneeOrReporter) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        userId,
        canManageWorkspace
      );
    }

    const [hydrated] = await this.hydrateTasks(workspaceId, [task]);
    return hydrated;
  }

  async createTask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canAssignTask: boolean,
    input: CreateTaskDto
  ): Promise<TaskDto> {
    const list = await listRepository.findByIdInWorkspace(
      workspaceId,
      input.listId
    );
    if (!list) {
      throw AppError.badRequest(
        "Referenced list does not exist in this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const derivedSpaceId = list.spaceId.toString();
    const derivedFolderId = list.folderId ? list.folderId.toString() : null;

    if (input.spaceId && input.spaceId !== derivedSpaceId) {
      throw AppError.badRequest(
        "Provided spaceId does not match the target list's space.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    if (input.folderId !== undefined && input.folderId !== derivedFolderId) {
      throw AppError.badRequest(
        "Provided folderId does not match the target list's folder.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    await assertSpaceAccess(
      workspaceId,
      derivedSpaceId,
      actorId,
      canManageWorkspace
    );

    const assigneeIds = Array.from(new Set(input.assigneeIds ?? []));
    if (assigneeIds.length > 0 && !canAssignTask) {
      throw AppError.forbidden("You do not have permission to assign tasks.");
    }
    await this.validateActiveWorkspaceUsers(workspaceId, assigneeIds);

    const statusId = input.statusId
      ? (await this.validateStatusInWorkspace(workspaceId, input.statusId))._id.toString()
      : await this.resolveDefaultStatusId(workspaceId, list.statusIds);

    const customFieldValues = await this.validateCustomFieldValues(
      workspaceId,
      input.customFieldValues ?? []
    );

    const tags = Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean)));

    const createdTask = await withTransaction(async (session) => {
      const workspace = await taskRepository.incrementWorkspaceTaskSeq(
        workspaceId,
        session
      );
      if (!workspace) {
        throw AppError.notFound("Workspace not found.");
      }

      const rawPrefix = (
        workspace.logoInitials || generateInitials(workspace.name, 2)
      )
        .replace(/[^a-zA-Z0-9]/g, "")
        .toUpperCase();
      const prefix = rawPrefix || "PF";
      const key = `${prefix}-${workspace.taskSeq}`;

      const order =
        input.order ??
        (await taskRepository.countInList(workspaceId, list._id.toString(), session));

      const task = await taskRepository.create(
        {
          key,
          workspaceId,
          spaceId: derivedSpaceId,
          folderId: derivedFolderId,
          listId: list._id.toString(),
          title: input.title,
          description: input.description ?? "",
          statusId,
          priority: input.priority ?? "NORMAL",
          assigneeIds,
          reporterId: actorId,
          tags,
          dueDate: input.dueDate,
          startDate: input.startDate,
          estimatedMinutes: input.estimatedMinutes,
          storyPoints: input.storyPoints,
          customFieldValues,
          order,
        },
        session
      );

      await taskRepository.incrementListTaskCount(
        workspaceId,
        list._id.toString(),
        1,
        session
      );

      for (const assigneeId of assigneeIds) {
        if (assigneeId === actorId) continue;
        await createNotification({
          workspaceId,
          recipientId: assigneeId,
          actorId,
          type: "TASK_ASSIGNED",
          title: "Task assigned to you",
          message: `You were assigned to ${task.key}: "${task.title}"`,
          entityType: "TASK",
          entityId: task._id.toString(),
          session,
        });
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "TASK_CREATED",
        entityType: "TASK",
        entityId: task._id.toString(),
        summary: `Created task ${task.key}: "${task.title}"`,
        metadata: {
          listId: list._id.toString(),
          spaceId: derivedSpaceId,
        },
        session,
      });

      return task;
    });

    await invalidateWorkspaceCache(workspaceId);
    const taskDto = toTaskDto(createdTask, {
      subtasks: [],
      dependencyTaskIds: [],
    });
    await this.emitTaskRealtime(
      workspaceId,
      taskDto.spaceId,
      { reporterId: taskDto.reporterId, assigneeIds: taskDto.assigneeIds },
      "task:created",
      {
        workspaceId,
        task: taskDto,
      }
    );
    for (const assigneeId of taskDto.assigneeIds) {
      emitToUser(assigneeId, "task:assigned", {
        workspaceId,
        task: taskDto,
      });
    }
    return taskDto;
  }

  async updateTask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    canAssignTask: boolean,
    taskId: string,
    input: UpdateTaskDto,
    isOwner = false
  ): Promise<TaskDto> {
    const existing = await taskRepository.findByIdInWorkspace(
      workspaceId,
      taskId
    );
    if (!existing) {
      throw AppError.notFound("Task not found.");
    }

    const isCreator = existing.reporterId.toString() === actorId;
    const isAssignee = existing.assigneeIds.some(
      (id) => id.toString() === actorId
    );
    if (!isCreator && !isAssignee && !isOwner) {
      await assertSpaceAccess(
        workspaceId,
        existing.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    const previousAssigneeIds = existing.assigneeIds.map((id) => id.toString());
    const previousAssigneeSet = new Set(previousAssigneeIds);
    let nextAssigneeIds: string[] | undefined;
    let newlyAssignedIds: string[] = [];

    if (input.assigneeIds !== undefined) {
      nextAssigneeIds = Array.from(new Set(input.assigneeIds));
      const hasAssigneeChange =
        nextAssigneeIds.length !== previousAssigneeIds.length ||
        nextAssigneeIds.some((id, idx) => previousAssigneeIds[idx] !== id);

      if (hasAssigneeChange) {
        if (!canAssignTask || !isOwner) {
          throw AppError.forbidden(
            "Only the workspace owner can reassign or change task assignees."
          );
        }
      }

      await this.validateActiveWorkspaceUsers(workspaceId, nextAssigneeIds);
      newlyAssignedIds = nextAssigneeIds.filter(
        (id) => !previousAssigneeSet.has(id)
      );
    }

    const hasEditFieldUpdates =
      input.title !== undefined ||
      input.description !== undefined ||
      input.priority !== undefined ||
      input.dueDate !== undefined ||
      input.startDate !== undefined ||
      input.estimatedMinutes !== undefined ||
      input.storyPoints !== undefined ||
      input.tags !== undefined ||
      input.customFieldValues !== undefined ||
      input.listId !== undefined ||
      input.spaceId !== undefined ||
      input.folderId !== undefined ||
      input.order !== undefined ||
      input.isArchived !== undefined;

    if (hasEditFieldUpdates && !isCreator && !isOwner) {
      throw AppError.forbidden(
        "Only the task creator or workspace owner can edit this task."
      );
    }

    let statusName: string | undefined;
    const statusChanged =
      input.statusId !== undefined &&
      input.statusId !== existing.statusId.toString();
    if (statusChanged) {
      if (existing.assigneeIds.length > 0 && !isAssignee) {
        throw AppError.forbidden(
          "Only users assigned to this task can change its status."
        );
      }
      if (existing.assigneeIds.length === 0 && !isCreator && !isOwner) {
        throw AppError.forbidden(
          "Only users assigned to this task can change its status."
        );
      }
    }
    if (input.statusId !== undefined) {
      const status = await this.validateStatusInWorkspace(
        workspaceId,
        input.statusId
      );
      statusName = status.name;
    }

    let validatedCustomFieldValues: ITaskCustomFieldValue[] | undefined;
    if (input.customFieldValues !== undefined) {
      validatedCustomFieldValues = await this.validateCustomFieldValues(
        workspaceId,
        input.customFieldValues
      );
    }

    let targetListId: string | undefined;
    let targetSpaceId: string | undefined;
    let targetFolderId: string | null | undefined;
    const listChanged =
      input.listId !== undefined &&
      input.listId !== existing.listId.toString();

    if (input.listId !== undefined) {
      const targetList = await listRepository.findByIdInWorkspace(
        workspaceId,
        input.listId
      );
      if (!targetList) {
        throw AppError.badRequest(
          "Target list does not exist in this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }

      const resolvedSpaceId = targetList.spaceId.toString();
      const resolvedFolderId = targetList.folderId
        ? targetList.folderId.toString()
        : null;

      if (input.spaceId && input.spaceId !== resolvedSpaceId) {
        throw AppError.badRequest(
          "Provided spaceId does not match the target list's space.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      if (input.folderId !== undefined && input.folderId !== resolvedFolderId) {
        throw AppError.badRequest(
          "Provided folderId does not match the target list's folder.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }

      if (resolvedSpaceId !== existing.spaceId.toString()) {
        await assertSpaceAccess(
          workspaceId,
          resolvedSpaceId,
          actorId,
          canManageWorkspace
        );
      }

      targetListId = targetList._id.toString();
      targetSpaceId = resolvedSpaceId;
      targetFolderId = resolvedFolderId;
    } else {
      if (input.spaceId && input.spaceId !== existing.spaceId.toString()) {
        throw AppError.badRequest(
          "Cannot change spaceId without moving the task to a list in that space.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      const currentFolderId = existing.folderId
        ? existing.folderId.toString()
        : null;
      if (input.folderId !== undefined && input.folderId !== currentFolderId) {
        throw AppError.badRequest(
          "Cannot change folderId independently of the task's list.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
    }

    const updated = await withTransaction(async (session) => {
      const setFields: Record<string, unknown> = {};

      if (input.title !== undefined) setFields.title = input.title;
      if (input.description !== undefined) setFields.description = input.description;
      if (input.statusId !== undefined) setFields.statusId = input.statusId;
      if (input.priority !== undefined) setFields.priority = input.priority;
      if (nextAssigneeIds !== undefined) setFields.assigneeIds = nextAssigneeIds;
      if (input.tags !== undefined) {
        setFields.tags = Array.from(
          new Set(input.tags.map((t) => t.trim()).filter(Boolean))
        );
      }
      if (input.dueDate !== undefined) setFields.dueDate = input.dueDate;
      if (input.startDate !== undefined) setFields.startDate = input.startDate;
      if (input.estimatedMinutes !== undefined) {
        setFields.estimatedMinutes = input.estimatedMinutes;
      }
      if (input.storyPoints !== undefined) {
        setFields.storyPoints = input.storyPoints;
      }
      if (validatedCustomFieldValues !== undefined) {
        setFields.customFieldValues = validatedCustomFieldValues;
      }
      if (input.order !== undefined) setFields.order = input.order;
      if (input.isArchived !== undefined) setFields.isArchived = input.isArchived;

      if (targetListId !== undefined) {
        setFields.listId = targetListId;
        setFields.spaceId = targetSpaceId;
        setFields.folderId = targetFolderId;
      }

      const doc = await taskRepository.updateByIdInWorkspace(
        workspaceId,
        taskId,
        { $set: setFields },
        session
      );
      if (!doc) {
        throw AppError.notFound("Task not found.");
      }

      if (listChanged && targetListId) {
        await Promise.all([
          taskRepository.incrementListTaskCount(
            workspaceId,
            existing.listId.toString(),
            -1,
            session
          ),
          taskRepository.incrementListTaskCount(
            workspaceId,
            targetListId,
            1,
            session
          ),
        ]);
      }

      for (const assigneeId of newlyAssignedIds) {
        if (assigneeId === actorId) continue;
        await createNotification({
          workspaceId,
          recipientId: assigneeId,
          actorId,
          type: "TASK_ASSIGNED",
          title: "Task assigned to you",
          message: `You were assigned to ${doc.key}: "${doc.title}"`,
          entityType: "TASK",
          entityId: doc._id.toString(),
          session,
        });
      }

      if (statusChanged) {
        const finalAssignees = nextAssigneeIds ?? previousAssigneeIds;
        const statusRecipients = new Set<string>([
          existing.reporterId.toString(),
          ...finalAssignees,
        ]);
        statusRecipients.delete(actorId);

        for (const recipientId of statusRecipients) {
          await createNotification({
            workspaceId,
            recipientId,
            actorId,
            type: "TASK_STATUS_CHANGED",
            title: "Task status updated",
            message: `${doc.key} ("${doc.title}") moved to ${statusName ?? "new status"}`,
            entityType: "TASK",
            entityId: doc._id.toString(),
            metadata: { statusId: input.statusId },
            session,
          });
        }
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "TASK_UPDATED",
        entityType: "TASK",
        entityId: doc._id.toString(),
        summary: `Updated task ${doc.key}: "${doc.title}"`,
        metadata: {
          updatedFields: Object.keys(setFields),
        },
        session,
      });

      return doc;
    });

    await invalidateWorkspaceCache(workspaceId);
    const [hydrated] = await this.hydrateTasks(workspaceId, [updated]);
    await this.emitTaskRealtime(
      workspaceId,
      hydrated.spaceId,
      { reporterId: hydrated.reporterId, assigneeIds: hydrated.assigneeIds },
      "task:updated",
      {
        workspaceId,
        task: hydrated,
      }
    );
    for (const assigneeId of newlyAssignedIds) {
      emitToUser(assigneeId, "task:assigned", {
        workspaceId,
        task: hydrated,
      });
    }
    if (statusChanged) {
      await goalService
        .recalculateGoalsForTask(workspaceId, taskId, actorId)
        .catch(() => undefined);
    }
    return hydrated;
  }

  async reorderTasks(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: ReorderTasksDto,
    isOwner = false
  ): Promise<{ task: TaskDto; orderedTaskIds: string[] }> {
    const existing = await taskRepository.findByIdInWorkspace(
      workspaceId,
      input.taskId
    );
    if (!existing) {
      throw AppError.notFound("Task not found.");
    }

    const isCreator = existing.reporterId.toString() === actorId;
    const isAssignee = existing.assigneeIds.some(
      (id) => id.toString() === actorId
    );
    if (!isCreator && !isAssignee && !isOwner) {
      await assertSpaceAccess(
        workspaceId,
        existing.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    const uniqueOrderedIds = Array.from(new Set(input.orderedTaskIds));
    if (!uniqueOrderedIds.includes(input.taskId)) {
      uniqueOrderedIds.push(input.taskId);
    }

    const statusChanged =
      input.targetStatusId !== undefined &&
      input.targetStatusId !== existing.statusId.toString();

    if (statusChanged) {
      if (existing.assigneeIds.length > 0 && !isAssignee) {
        throw AppError.forbidden(
          "Only users assigned to this task can change its status."
        );
      }
      if (existing.assigneeIds.length === 0 && !isCreator && !isOwner) {
        throw AppError.forbidden(
          "Only users assigned to this task can change its status."
        );
      }
    }

    let nextStatusName: string | undefined;
    if (input.targetStatusId !== undefined) {
      const status = await this.validateStatusInWorkspace(
        workspaceId,
        input.targetStatusId
      );
      nextStatusName = status.name;
    }

    let targetListId: string | undefined;
    let targetSpaceId: string | undefined;
    let targetFolderId: string | null | undefined;
    const listChanged =
      input.targetListId !== undefined &&
      input.targetListId !== existing.listId.toString();

    if (listChanged && input.targetListId) {
      if (!isCreator && !isOwner) {
        throw AppError.forbidden(
          "Only the task creator or workspace owner can move this task to another list."
        );
      }
      const targetList = await listRepository.findByIdInWorkspace(
        workspaceId,
        input.targetListId
      );
      if (!targetList) {
        throw AppError.badRequest(
          "Target list does not exist in this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      const resolvedSpaceId = targetList.spaceId.toString();
      if (resolvedSpaceId !== existing.spaceId.toString()) {
        await assertSpaceAccess(
          workspaceId,
          resolvedSpaceId,
          actorId,
          canManageWorkspace
        );
      }
      targetListId = targetList._id.toString();
      targetSpaceId = resolvedSpaceId;
      targetFolderId = targetList.folderId
        ? targetList.folderId.toString()
        : null;
    }

    await withTransaction(async (session) => {
      const foundTasks = await taskRepository.findByIdsInWorkspace(
        workspaceId,
        uniqueOrderedIds,
        session
      );
      if (foundTasks.length !== uniqueOrderedIds.length) {
        throw AppError.badRequest(
          "One or more tasks in orderedTaskIds do not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }

      const operations = uniqueOrderedIds.map((id, index) => {
        if (id === input.taskId) {
          return {
            taskId: id,
            order: index,
            ...(input.targetStatusId !== undefined
              ? { statusId: input.targetStatusId }
              : {}),
            ...(targetListId !== undefined
              ? {
                  listId: targetListId,
                  spaceId: targetSpaceId,
                  folderId: targetFolderId,
                }
              : {}),
          };
        }
        return {
          taskId: id,
          order: index,
        };
      });

      await taskRepository.reorderBatchInWorkspace(
        workspaceId,
        operations,
        session
      );

      if (listChanged && targetListId) {
        await Promise.all([
          taskRepository.incrementListTaskCount(
            workspaceId,
            existing.listId.toString(),
            -1,
            session
          ),
          taskRepository.incrementListTaskCount(
            workspaceId,
            targetListId,
            1,
            session
          ),
        ]);
      }

      if (statusChanged && input.targetStatusId) {
        const recipients = new Set<string>([
          existing.reporterId.toString(),
          ...existing.assigneeIds.map((id) => id.toString()),
        ]);
        recipients.delete(actorId);

        for (const recipientId of recipients) {
          await createNotification({
            workspaceId,
            recipientId,
            actorId,
            type: "TASK_STATUS_CHANGED",
            title: "Task status updated",
            message: `${existing.key} ("${existing.title}") moved to ${nextStatusName ?? "new status"}`,
            entityType: "TASK",
            entityId: existing._id.toString(),
            metadata: { statusId: input.targetStatusId },
            session,
          });
        }
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "TASK_REORDERED",
        entityType: "TASK",
        entityId: existing._id.toString(),
        summary: statusChanged
          ? `Moved task ${existing.key} to ${nextStatusName ?? "new column"}`
          : `Reordered task ${existing.key}`,
        metadata: {
          statusId: input.targetStatusId ?? existing.statusId.toString(),
          orderedCount: uniqueOrderedIds.length,
        },
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
    const updatedDoc = await taskRepository.findByIdInWorkspace(
      workspaceId,
      input.taskId
    );
    if (!updatedDoc) {
      throw AppError.notFound("Task not found after reorder.");
    }
    const [hydrated] = await this.hydrateTasks(workspaceId, [updatedDoc]);

    await this.emitTaskRealtime(
      workspaceId,
      hydrated.spaceId,
      { reporterId: hydrated.reporterId, assigneeIds: hydrated.assigneeIds },
      "task:reordered",
      {
        workspaceId,
        task: hydrated,
        orderedTaskIds: uniqueOrderedIds,
      }
    );

    if (statusChanged) {
      await goalService
        .recalculateGoalsForTask(workspaceId, input.taskId, actorId)
        .catch(() => undefined);
    }

    return {
      task: hydrated,
      orderedTaskIds: uniqueOrderedIds,
    };
  }

  async deleteTask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    isOwner = false
  ): Promise<void> {
    const existing = await taskRepository.findByIdInWorkspace(
      workspaceId,
      taskId
    );
    if (!existing) {
      throw AppError.notFound("Task not found.");
    }

    const isCreator = existing.reporterId.toString() === actorId;
    if (!isCreator && !isOwner) {
      throw AppError.forbidden(
        "Only the task creator or workspace owner can delete this task."
      );
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    let attachmentStorageKeys: string[] = [];
    if (mongoose.models.Attachment) {
      const attachments = (await mongoose.models.Attachment.find(
        { workspaceId, taskId },
        { storageKey: 1 }
      )
        .select("+storageKey")
        .lean()
        .exec()) as Array<{ storageKey?: string }>;
      attachmentStorageKeys = attachments
        .map((a) => a.storageKey)
        .filter((k): k is string => typeof k === "string" && k.length > 0);
    }

    await withTransaction(async (session) => {
      const deleted = await taskRepository.deleteByIdInWorkspace(
        workspaceId,
        taskId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Task not found.");
      }

      const opts = session ? { session } : undefined;
      await Promise.all([
        taskRepository.incrementListTaskCount(
          workspaceId,
          existing.listId.toString(),
          -1,
          session
        ),
        SubtaskModel.deleteMany({ workspaceId, taskId }, opts).exec(),
        taskRepository.deleteDependenciesForTask(workspaceId, taskId, session),
        mongoose.models.Comment?.deleteMany(
          { workspaceId, taskId },
          opts
        ).exec(),
        mongoose.models.Attachment?.deleteMany(
          { workspaceId, taskId },
          opts
        ).exec(),
        mongoose.models.TimeEntry?.deleteMany(
          { workspaceId, taskId },
          opts
        ).exec(),
      ]);

      await recordActivity({
        workspaceId,
        actorId,
        action: "TASK_DELETED",
        entityType: "TASK",
        entityId: deleted._id.toString(),
        summary: `Deleted task ${deleted.key}: "${deleted.title}"`,
        session,
      });
    });

    if (attachmentStorageKeys.length > 0) {
      const storage = getStorageProvider();
      await Promise.allSettled(
        attachmentStorageKeys.map((key) => storage.delete(key))
      );
    }

    await invalidateWorkspaceCache(workspaceId);
    await this.emitTaskRealtime(
      workspaceId,
      existing.spaceId.toString(),
      {
        reporterId: existing.reporterId.toString(),
        assigneeIds: existing.assigneeIds.map((id) => id.toString()),
      },
      "task:deleted",
      {
        workspaceId,
        taskId,
      }
    );
    await goalService
      .recalculateGoalsForTask(workspaceId, taskId, actorId)
      .catch(() => undefined);
  }

  async addDependency(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    dependsOnTaskId: string
  ): Promise<TaskDependencyDto> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    if (taskId === dependsOnTaskId) {
      throw AppError.badRequest(
        "A task cannot depend on itself.",
        ErrorCode.DEPENDENCY_CYCLE_DETECTED
      );
    }

    const dependsOnTask = await taskRepository.findByIdInWorkspace(
      workspaceId,
      dependsOnTaskId
    );
    if (!dependsOnTask) {
      throw AppError.badRequest(
        "Referenced dependency task does not exist in this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    await assertSpaceAccess(
      workspaceId,
      dependsOnTask.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const existingDep = await taskRepository.findDependency(
      workspaceId,
      taskId,
      dependsOnTaskId
    );
    if (existingDep) {
      throw AppError.conflict("This task dependency already exists.");
    }

    const edges = await taskRepository.findAllDependencyEdgesInWorkspace(
      workspaceId
    );
    if (wouldCreateDependencyCycle(edges, taskId, dependsOnTaskId)) {
      throw AppError.badRequest(
        "Adding this dependency would create a cycle.",
        ErrorCode.DEPENDENCY_CYCLE_DETECTED
      );
    }

    const created = await taskRepository.createDependency({
      workspaceId,
      taskId,
      dependsOnTaskId,
      createdById: actorId,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_DEPENDENCY_ADDED",
      entityType: "TASK",
      entityId: taskId,
      summary: `Added dependency ${task.key} blocked by ${dependsOnTask.key}`,
      metadata: { dependsOnTaskId },
    });

    const refreshedTask = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (refreshedTask) {
      const [hydrated] = await this.hydrateTasks(workspaceId, [refreshedTask]);
      await this.emitTaskRealtime(
        workspaceId,
        hydrated.spaceId,
        { reporterId: hydrated.reporterId, assigneeIds: hydrated.assigneeIds },
        "task:updated",
        { workspaceId, task: hydrated }
      );
    }

    return toTaskDependencyDto(created);
  }

  async removeDependency(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    dependsOnTaskId: string
  ): Promise<void> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Task not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      task.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const deleted = await taskRepository.deleteDependency(
      workspaceId,
      taskId,
      dependsOnTaskId
    );
    if (!deleted) {
      throw AppError.notFound("Task dependency not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_DEPENDENCY_REMOVED",
      entityType: "TASK",
      entityId: taskId,
      summary: `Removed dependency from task ${task.key}`,
      metadata: { dependsOnTaskId },
    });

    const refreshedTask = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (refreshedTask) {
      const [hydrated] = await this.hydrateTasks(workspaceId, [refreshedTask]);
      await this.emitTaskRealtime(
        workspaceId,
        hydrated.spaceId,
        { reporterId: hydrated.reporterId, assigneeIds: hydrated.assigneeIds },
        "task:updated",
        { workspaceId, task: hydrated }
      );
    }
  }
}

export const taskService = new TaskService();
