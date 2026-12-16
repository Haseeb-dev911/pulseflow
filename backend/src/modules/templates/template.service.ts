import crypto from "node:crypto";
import mongoose from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import {
  emitToUser,
  emitToWorkspace,
} from "../../infrastructure/socket/socket.server.js";
import { hasPermission, type Permission } from "../../shared/constants/rbac.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { AttachmentModel, toAttachmentDto, type AttachmentDto } from "../attachments/attachment.model.js";
import { customFieldRepository } from "../custom-fields/custom-field.repository.js";
import { toCustomFieldDto, type CustomFieldDto } from "../custom-fields/custom-field.model.js";
import { customStatusRepository } from "../custom-statuses/custom-status.repository.js";
import {
  toCustomStatusDto,
  type CustomStatusDto,
} from "../custom-statuses/custom-status.model.js";
import { toFolderDto, type FolderDto } from "../folders/folder.model.js";
import { folderRepository } from "../folders/folder.repository.js";
import { toListDto, type ListDto } from "../lists/list.model.js";
import { listRepository } from "../lists/list.repository.js";
import { membershipRepository } from "../memberships/membership.repository.js";
import { createNotification } from "../notifications/notification.service.js";
import { toSpaceDto, type SpaceDto } from "../spaces/space.model.js";
import { spaceRepository } from "../spaces/space.repository.js";
import {
  assertSpaceAccess,
  canAccessSpace,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import { SubtaskModel } from "../subtasks/subtask.model.js";
import {
  TaskDependencyModel,
  wouldCreateDependencyCycle,
} from "../tasks/task-dependency.model.js";
import {
  TaskModel,
  type ITaskCustomFieldValue,
  type TaskDto,
} from "../tasks/task.model.js";
import { taskRepository } from "../tasks/task.repository.js";
import { taskService } from "../tasks/task.service.js";
import {
  toProjectTemplateDto,
  toTaskTemplateDto,
  type IProjectTemplateCustomField,
  type IProjectTemplateFolder,
  type IProjectTemplateList,
  type IProjectTemplateStatus,
  type IProjectTemplateTask,
  type ITaskTemplateCustomFieldEntry,
  type ITaskTemplatePayload,
  type ITemplateAttachmentRef,
  type ITemplateChecklistItem,
  type ITemplateSubtaskNode,
  type ProjectTemplateDocument,
  type ProjectTemplateDto,
  type TaskTemplateDocument,
  type TaskTemplateDto,
  type TemplateVisibility,
} from "./template.model.js";
import { templateRepository } from "./template.repository.js";
import type {
  ApplyProjectTemplateDto,
  ApplyTaskTemplateDto,
  CreateProjectTemplateDto,
  CreateTaskTemplateDto,
  ListTemplatesQueryDto,
  SaveProjectAsTemplateDto,
  SaveTaskAsTemplateDto,
  UpdateProjectTemplateDto,
  UpdateTaskTemplateDto,
} from "./template.validation.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface TemplateActorPermissions {
  canManageWorkspace: boolean;
  canViewTasks: boolean;
  canCreateTasks: boolean;
  canUpdateTasks: boolean;
  canDeleteTasks: boolean;
  canAssignTasks: boolean;
  canViewSpaces: boolean;
  canCreateSpaces: boolean;
  canUpdateSpaces: boolean;
  canDeleteSpaces: boolean;
  canCreateFolders: boolean;
  canCreateLists: boolean;
  canManageSettings: boolean;
}

export interface ApplyProjectTemplateResultDto {
  space: SpaceDto;
  statuses: CustomStatusDto[];
  customFields: CustomFieldDto[];
  folders: FolderDto[];
  lists: ListDto[];
  tasksCreatedCount: number;
  subtasksCreatedCount: number;
  dependenciesCreatedCount: number;
}

function addOffsetDays(anchor: Date, offsetDays?: number | null): Date | undefined {
  if (offsetDays === undefined || offsetDays === null) return undefined;
  return new Date(anchor.getTime() + offsetDays * DAY_MS);
}

function diffDays(base: Date, target?: Date | null): number | null {
  if (!target) return null;
  return Math.round((target.getTime() - base.getTime()) / DAY_MS);
}

function sortSubtasksTopologically<
  T extends { key: string; parentKey?: string | null; order?: number },
>(nodes: readonly T[]): T[] {
  const byKey = new Map<string, T>();
  for (const node of nodes) {
    if (byKey.has(node.key)) {
      throw AppError.validation(`Duplicate subtask key "${node.key}".`, [
        { field: "subtasks", message: `Duplicate subtask key "${node.key}".` },
      ]);
    }
    byKey.set(node.key, node);
  }

  for (const node of nodes) {
    if (node.parentKey) {
      if (node.parentKey === node.key) {
        throw AppError.validation("A template subtask cannot be its own parent.", [
          { field: "subtasks", message: "Self-referencing subtask hierarchy." },
        ]);
      }
      if (!byKey.has(node.parentKey)) {
        throw AppError.validation(
          `Subtask "${node.key}" references unknown parentKey "${node.parentKey}".`,
          [{ field: "subtasks", message: "Invalid parentKey in subtasks." }]
        );
      }
    }
  }

  const ordered: T[] = [];
  const state = new Map<string, "VISITING" | "VISITED">();

  const visit = (node: T) => {
    const cur = state.get(node.key);
    if (cur === "VISITED") return;
    if (cur === "VISITING") {
      throw AppError.validation("Cycle detected in template subtask hierarchy.", [
        { field: "subtasks", message: "Cycle detected in subtasks." },
      ]);
    }
    state.set(node.key, "VISITING");
    if (node.parentKey) {
      const parent = byKey.get(node.parentKey);
      if (parent) visit(parent);
    }
    state.set(node.key, "VISITED");
    ordered.push(node);
  };

  const sortedInput = [...nodes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const node of sortedInput) {
    visit(node);
  }
  return ordered;
}

export class TemplateService {
  private emitTemplateRealtime(
    workspaceId: string,
    visibility: TemplateVisibility,
    creatorId: string,
    event: string,
    payload: unknown
  ): void {
    if (visibility === "PRIVATE") {
      emitToUser(creatorId, event, payload);
      return;
    }
    emitToWorkspace(workspaceId, event, payload);
  }

  private async emitSpaceRealtime(
    workspaceId: string,
    space: { isPrivate: boolean; memberIds: Array<{ toString(): string }> },
    event: string,
    payload: unknown
  ): Promise<void> {
    if (!space.isPrivate) {
      emitToWorkspace(workspaceId, event, payload);
      return;
    }
    const recipients = new Set<string>(
      space.memberIds.map((id) => id.toString())
    );
    const activeMembers = await membershipRepository.findAllActiveInWorkspace(
      workspaceId
    );
    for (const m of activeMembers) {
      if (hasPermission(m, "workspace:manage")) {
        recipients.add(m.userId.toString());
      }
    }
    for (const uid of recipients) {
      emitToUser(uid, event, payload);
    }
  }

  private assertCanViewTemplate(
    template: {
      visibility: TemplateVisibility;
      createdById: { toString(): string };
    },
    actorId: string
  ): void {
    if (
      template.visibility === "PRIVATE" &&
      template.createdById.toString() !== actorId
    ) {
      throw AppError.forbidden("You do not have access to this private template.");
    }
  }

  private assertCanModifyTaskTemplate(
    template: TaskTemplateDocument,
    actorId: string,
    perms: TemplateActorPermissions
  ): void {
    this.assertCanViewTemplate(template, actorId);
    const isCreator = template.createdById.toString() === actorId;
    if (template.visibility === "PRIVATE") {
      if (!isCreator || !perms.canUpdateTasks) {
        throw AppError.forbidden(
          "Only the creator can modify this private task template."
        );
      }
      return;
    }
    if (perms.canManageWorkspace) return;
    if (isCreator && perms.canUpdateTasks) return;
    throw AppError.forbidden(
      "You do not have permission to edit this shared task template."
    );
  }

  private assertCanDeleteTaskTemplate(
    template: TaskTemplateDocument,
    actorId: string,
    perms: TemplateActorPermissions
  ): void {
    this.assertCanViewTemplate(template, actorId);
    const isCreator = template.createdById.toString() === actorId;
    if (template.visibility === "PRIVATE") {
      if (!isCreator || !perms.canCreateTasks) {
        throw AppError.forbidden(
          "Only the creator can delete this private task template."
        );
      }
      return;
    }
    if (perms.canManageWorkspace) return;
    if (isCreator && perms.canDeleteTasks) return;
    throw AppError.forbidden(
      "You do not have permission to delete this shared task template."
    );
  }

  private assertCanModifyProjectTemplate(
    template: ProjectTemplateDocument,
    actorId: string,
    perms: TemplateActorPermissions
  ): void {
    this.assertCanViewTemplate(template, actorId);
    const isCreator = template.createdById.toString() === actorId;
    if (template.visibility === "PRIVATE") {
      if (!isCreator || !perms.canUpdateSpaces) {
        throw AppError.forbidden(
          "Only the creator can modify this private project template."
        );
      }
      return;
    }
    if (perms.canManageWorkspace) return;
    if (isCreator && perms.canUpdateSpaces) return;
    throw AppError.forbidden(
      "You do not have permission to edit this shared project template."
    );
  }

  private assertCanDeleteProjectTemplate(
    template: ProjectTemplateDocument,
    actorId: string,
    perms: TemplateActorPermissions
  ): void {
    this.assertCanViewTemplate(template, actorId);
    const isCreator = template.createdById.toString() === actorId;
    if (template.visibility === "PRIVATE") {
      if (!isCreator || !perms.canCreateSpaces) {
        throw AppError.forbidden(
          "Only the creator can delete this private project template."
        );
      }
      return;
    }
    if (perms.canManageWorkspace) return;
    if (isCreator && perms.canDeleteSpaces) return;
    throw AppError.forbidden(
      "You do not have permission to delete this shared project template."
    );
  }

  private async validateActiveWorkspaceUsers(
    workspaceId: string,
    userIds: readonly string[]
  ): Promise<void> {
    const unique = Array.from(new Set(userIds));
    if (unique.length === 0) return;
    const count = await membershipRepository.countActiveByUserIds(
      workspaceId,
      unique
    );
    if (count !== unique.length) {
      throw AppError.badRequest(
        "Referenced users must be active members of this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async validateAndNormalizeTaskTemplatePayload(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateTaskTemplateDto["template"]
  ): Promise<ITaskTemplatePayload> {
    const sortedSubtasks = sortSubtasksTopologically(input.subtasks ?? []);

    const userIdsToVerify = [
      ...(input.assigneeIds ?? []),
      ...(input.watcherIds ?? []),
      ...sortedSubtasks
        .map((st) => st.assigneeId)
        .filter((id): id is string => Boolean(id)),
    ];
    await this.validateActiveWorkspaceUsers(workspaceId, userIdsToVerify);

    let resolvedStatusCategory = input.statusCategory ?? null;
    if (input.statusId) {
      const status = await customStatusRepository.findByIdInWorkspace(
        workspaceId,
        input.statusId
      );
      if (!status) {
        throw AppError.badRequest(
          "Referenced custom status does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      resolvedStatusCategory = status.category;
    }

    const customFieldIds = (input.customFields ?? [])
      .map((cf) => cf.fieldId)
      .filter((id): id is string => Boolean(id));
    if (customFieldIds.length > 0) {
      const workspaceFields = await customFieldRepository.findAllInWorkspace(
        workspaceId
      );
      const validIds = new Set(workspaceFields.map((f) => f._id.toString()));
      for (const fid of customFieldIds) {
        if (!validIds.has(fid)) {
          throw AppError.badRequest(
            "Referenced custom field does not belong to this workspace.",
            ErrorCode.CROSS_TENANT_REFERENCE
          );
        }
      }
    }

    const depTaskIds = Array.from(new Set(input.dependencyTaskIds ?? []));
    if (depTaskIds.length > 0) {
      const depTasks = await TaskModel.find({
        workspaceId,
        _id: { $in: depTaskIds },
        isArchived: false,
      })
        .lean()
        .exec();
      if (depTasks.length !== depTaskIds.length) {
        throw AppError.badRequest(
          "One or more dependency tasks do not exist in this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      const visibleSpaceSet = new Set(
        await getVisibleSpaceIds(workspaceId, actorId, canManageWorkspace)
      );
      for (const t of depTasks) {
        const isAssignedOrReporter =
          t.reporterId.toString() === actorId ||
          t.assigneeIds.some((id) => id.toString() === actorId);
        if (!isAssignedOrReporter && !visibleSpaceSet.has(t.spaceId.toString())) {
          throw AppError.forbidden(
            "You do not have access to one or more referenced dependency tasks."
          );
        }
      }
    }

    const normalizedAttachments: ITemplateAttachmentRef[] = [];
    for (const att of input.attachments ?? []) {
      if (att.sourceAttachmentId) {
        const existingAtt = await AttachmentModel.findOne({
          _id: att.sourceAttachmentId,
          workspaceId,
        })
          .select("+storageKey")
          .exec();
        if (!existingAtt) {
          throw AppError.badRequest(
            "Referenced attachment does not belong to this workspace.",
            ErrorCode.CROSS_TENANT_REFERENCE
          );
        }
        const attTask = await taskRepository.findByIdInWorkspace(
          workspaceId,
          existingAtt.taskId.toString()
        );
        if (!attTask) {
          throw AppError.badRequest("Referenced attachment task not found.");
        }
        const isAssignedOrReporter =
          attTask.reporterId.toString() === actorId ||
          attTask.assigneeIds.some((id) => id.toString() === actorId);
        if (!isAssignedOrReporter) {
          await assertSpaceAccess(
            workspaceId,
            attTask.spaceId.toString(),
            actorId,
            canManageWorkspace
          );
        }
        normalizedAttachments.push({
          sourceAttachmentId: existingAtt._id,
          name: existingAtt.name,
          mimeType: existingAtt.mimeType,
          sizeBytes: existingAtt.sizeBytes,
          storageKey: existingAtt.storageKey,
          storageProvider: existingAtt.storageProvider,
          url: existingAtt.url,
        });
      } else {
        normalizedAttachments.push({
          sourceAttachmentId: null,
          name: att.name,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          storageKey: null,
          storageProvider: att.storageProvider ?? "LOCAL",
          url: att.url ?? null,
        });
      }
    }

    return {
      title: input.title,
      description: input.description ?? "",
      priority: input.priority ?? "NORMAL",
      statusId: input.statusId ? new mongoose.Types.ObjectId(input.statusId) : null,
      statusCategory: resolvedStatusCategory,
      tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
      estimatedMinutes: input.estimatedMinutes ?? null,
      storyPoints: input.storyPoints ?? null,
      startOffsetDays: input.startOffsetDays ?? null,
      dueOffsetDays: input.dueOffsetDays ?? null,
      assigneeIds: Array.from(new Set(input.assigneeIds ?? [])).map(
        (id) => new mongoose.Types.ObjectId(id)
      ),
      watcherIds: Array.from(new Set(input.watcherIds ?? [])).map(
        (id) => new mongoose.Types.ObjectId(id)
      ),
      subtasks: sortedSubtasks.map((st, idx) => ({
        key: st.key,
        parentKey: st.parentKey ?? null,
        title: st.title,
        completed: Boolean(st.completed),
        assigneeId: st.assigneeId
          ? new mongoose.Types.ObjectId(st.assigneeId)
          : null,
        dueOffsetDays: st.dueOffsetDays ?? null,
        order: st.order ?? idx,
      })),
      checklistItems: (input.checklistItems ?? []).map((cl, idx) => ({
        title: cl.title,
        completed: Boolean(cl.completed),
        order: cl.order ?? idx,
      })),
      customFields: (input.customFields ?? []).map((cf) => ({
        fieldId: cf.fieldId ? new mongoose.Types.ObjectId(cf.fieldId) : null,
        name: cf.name,
        type: cf.type,
        required: Boolean(cf.required),
        options: cf.options ?? [],
        value: cf.value ?? null,
      })),
      dependencyTaskIds: depTaskIds.map((id) => new mongoose.Types.ObjectId(id)),
      attachments: normalizedAttachments,
    };
  }

  private async validateProjectBlueprint(
    workspaceId: string,
    input: {
      customStatuses: IProjectTemplateStatus[];
      customFields: IProjectTemplateCustomField[];
      folders: IProjectTemplateFolder[];
      lists: IProjectTemplateList[];
      tasks: Array<
        Omit<IProjectTemplateTask, "assigneeIds" | "subtasks"> & {
          assigneeIds: Array<string | mongoose.Types.ObjectId>;
          subtasks: Array<
            Omit<ITemplateSubtaskNode, "assigneeId"> & {
              assigneeId?: string | mongoose.Types.ObjectId | null;
            }
          >;
        }
      >;
    }
  ): Promise<IProjectTemplateTask[]> {
    const statusKeys = new Set<string>();
    for (const s of input.customStatuses) {
      if (statusKeys.has(s.key)) {
        throw AppError.validation(`Duplicate status key "${s.key}".`);
      }
      statusKeys.add(s.key);
    }

    const fieldKeys = new Set<string>();
    for (const f of input.customFields) {
      if (fieldKeys.has(f.key)) {
        throw AppError.validation(`Duplicate custom field key "${f.key}".`);
      }
      fieldKeys.add(f.key);
    }

    const folderKeys = new Set<string>();
    for (const folder of input.folders) {
      if (folderKeys.has(folder.key)) {
        throw AppError.validation(`Duplicate folder key "${folder.key}".`);
      }
      folderKeys.add(folder.key);
    }

    const listKeys = new Set<string>();
    for (const list of input.lists) {
      if (listKeys.has(list.key)) {
        throw AppError.validation(`Duplicate list key "${list.key}".`);
      }
      if (list.folderKey && !folderKeys.has(list.folderKey)) {
        throw AppError.validation(
          `List "${list.name}" references unknown folderKey "${list.folderKey}".`
        );
      }
      for (const sKey of list.statusKeys ?? []) {
        if (!statusKeys.has(sKey)) {
          throw AppError.validation(
            `List "${list.name}" references unknown statusKey "${sKey}".`
          );
        }
      }
      listKeys.add(list.key);
    }

    const taskKeys = new Set<string>();
    const allAssigneeIds: string[] = [];
    const normalizedTasks: IProjectTemplateTask[] = [];

    for (const t of input.tasks) {
      if (taskKeys.has(t.key)) {
        throw AppError.validation(`Duplicate task key "${t.key}".`);
      }
      if (!listKeys.has(t.listKey)) {
        throw AppError.validation(
          `Task "${t.title}" references unknown listKey "${t.listKey}".`
        );
      }
      if (t.statusKey && !statusKeys.has(t.statusKey)) {
        throw AppError.validation(
          `Task "${t.title}" references unknown statusKey "${t.statusKey}".`
        );
      }
      for (const cfv of t.customFieldValues ?? []) {
        if (!fieldKeys.has(cfv.fieldKey)) {
          throw AppError.validation(
            `Task "${t.title}" references unknown custom fieldKey "${cfv.fieldKey}".`
          );
        }
      }

      const sortedSubs = sortSubtasksTopologically(t.subtasks ?? []);
      const taskAssignees = Array.from(
        new Set((t.assigneeIds ?? []).map((id) => id.toString()))
      );
      allAssigneeIds.push(...taskAssignees);
      for (const st of sortedSubs) {
        if (st.assigneeId) allAssigneeIds.push(st.assigneeId.toString());
      }

      taskKeys.add(t.key);
      normalizedTasks.push({
        key: t.key,
        listKey: t.listKey,
        title: t.title,
        description: t.description ?? "",
        priority: t.priority ?? "NORMAL",
        statusKey: t.statusKey ?? null,
        tags: Array.from(new Set((t.tags ?? []).map((tag) => tag.trim()).filter(Boolean))),
        estimatedMinutes: t.estimatedMinutes ?? null,
        storyPoints: t.storyPoints ?? null,
        startOffsetDays: t.startOffsetDays ?? null,
        dueOffsetDays: t.dueOffsetDays ?? null,
        assigneeIds: taskAssignees.map((id) => new mongoose.Types.ObjectId(id)),
        order: t.order ?? 0,
        subtasks: sortedSubs.map((st, idx) => ({
          key: st.key,
          parentKey: st.parentKey ?? null,
          title: st.title,
          completed: Boolean(st.completed),
          assigneeId: st.assigneeId
            ? new mongoose.Types.ObjectId(st.assigneeId.toString())
            : null,
          dueOffsetDays: st.dueOffsetDays ?? null,
          order: st.order ?? idx,
        })),
        checklistItems: (t.checklistItems ?? []).map((cl, idx) => ({
          title: cl.title,
          completed: Boolean(cl.completed),
          order: cl.order ?? idx,
        })),
        customFieldValues: (t.customFieldValues ?? []).map((cfv) => ({
          fieldKey: cfv.fieldKey,
          value: cfv.value ?? null,
        })),
        dependsOnTaskKeys: Array.from(new Set(t.dependsOnTaskKeys ?? [])),
      });
    }

    await this.validateActiveWorkspaceUsers(workspaceId, allAssigneeIds);

    // Verify dependency edges within project template tasks are valid and cycle-free
    const edges: Array<{ taskId: string; dependsOnTaskId: string }> = [];
    for (const t of normalizedTasks) {
      for (const depKey of t.dependsOnTaskKeys) {
        if (!taskKeys.has(depKey)) {
          throw AppError.validation(
            `Task "${t.title}" references unknown dependency key "${depKey}".`
          );
        }
        if (wouldCreateDependencyCycle(edges, t.key, depKey)) {
          throw AppError.validation(
            `Dependency between "${t.title}" and "${depKey}" creates a cycle.`
          );
        }
        edges.push({ taskId: t.key, dependsOnTaskId: depKey });
      }
    }

    return normalizedTasks;
  }

  /* ======================================================================== */
  /* TASK TEMPLATES                                                           */
  /* ======================================================================== */

  async listTaskTemplates(
    workspaceId: string,
    actorId: string,
    query: ListTemplatesQueryDto
  ): Promise<{ items: TaskTemplateDto[]; meta: PaginationMeta }> {
    const pagination = parsePagination(
      { page: query.page, limit: query.limit },
      20,
      100
    );
    const { items, total } = await templateRepository.listTaskTemplatesPaginated(
      workspaceId,
      actorId,
      {
        search: query.search,
        visibility: query.visibility,
        category: query.category,
        isArchived: query.isArchived,
      },
      query.sort,
      { skip: pagination.skip, limit: pagination.limit }
    );
    return {
      items: items.map((doc) => toTaskTemplateDto(doc)),
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async getTaskTemplateById(
    workspaceId: string,
    actorId: string,
    templateId: string
  ): Promise<TaskTemplateDto> {
    const doc = await templateRepository.findTaskTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!doc) {
      throw AppError.notFound("Task template not found.");
    }
    this.assertCanViewTemplate(doc, actorId);
    return toTaskTemplateDto(doc);
  }

  async createTaskTemplate(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateTaskTemplateDto
  ): Promise<TaskTemplateDto> {
    const normalizedPayload = await this.validateAndNormalizeTaskTemplatePayload(
      workspaceId,
      actorId,
      canManageWorkspace,
      input.template
    );

    const created = await templateRepository.createTaskTemplate({
      workspaceId: new mongoose.Types.ObjectId(workspaceId),
      createdById: new mongoose.Types.ObjectId(actorId),
      visibility: input.visibility ?? "WORKSPACE",
      name: input.name,
      description: input.description ?? "",
      category: input.category ?? "General",
      tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
      sourceTaskId: null,
      template: normalizedPayload,
    });

    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_TEMPLATE_CREATED",
      entityType: "TASK_TEMPLATE",
      entityId: created._id.toString(),
      summary: `Created task template "${created.name}"`,
    });

    const dto = toTaskTemplateDto(created);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      actorId,
      "template:created",
      { kind: "TASK", template: dto }
    );
    return dto;
  }

  async saveTaskAsTemplate(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    taskId: string,
    input: SaveTaskAsTemplateDto
  ): Promise<TaskTemplateDto> {
    const task = await taskRepository.findByIdInWorkspace(workspaceId, taskId);
    if (!task) {
      throw AppError.notFound("Source task not found.");
    }

    const isAssigneeOrReporter =
      task.reporterId.toString() === actorId ||
      task.assigneeIds.some((id) => id.toString() === actorId);
    if (!isAssigneeOrReporter) {
      await assertSpaceAccess(
        workspaceId,
        task.spaceId.toString(),
        actorId,
        canManageWorkspace
      );
    }

    const [
      statusDoc,
      subtaskDocs,
      depDocs,
      attachmentDocs,
      workspaceFields,
    ] = await Promise.all([
      customStatusRepository.findByIdInWorkspace(
        workspaceId,
        task.statusId.toString()
      ),
      input.includeSubtasks
        ? SubtaskModel.find({ workspaceId, taskId }).sort({ order: 1 }).exec()
        : Promise.resolve([]),
      input.includeDependencies
        ? TaskDependencyModel.find({ workspaceId, taskId }).exec()
        : Promise.resolve([]),
      input.includeAttachments
        ? AttachmentModel.find({ workspaceId, taskId })
            .select("+storageKey")
            .sort({ uploadedAt: -1 })
            .exec()
        : Promise.resolve([]),
      input.includeCustomFields
        ? customFieldRepository.findAllInWorkspace(workspaceId)
        : Promise.resolve([]),
    ]);

    const fieldById = new Map(
      workspaceFields.map((f) => [f._id.toString(), f])
    );

    // Map existing subtask ObjectIds to portable template keys while preserving hierarchy
    const subtaskKeyMap = new Map<string, string>();
    subtaskDocs.forEach((st, idx) => {
      subtaskKeyMap.set(st._id.toString(), `sub_${idx + 1}`);
    });

    const anchorBase = task.startDate ?? task.dueDate ?? task.createdAt;
    const rawSubtasks: ITemplateSubtaskNode[] = subtaskDocs.map((st, idx) => {
      const parentKey = st.parentSubtaskId
        ? (subtaskKeyMap.get(st.parentSubtaskId.toString()) ?? null)
        : null;
      return {
        key: subtaskKeyMap.get(st._id.toString())!,
        parentKey,
        title: st.title,
        completed: false,
        assigneeId: input.includeAssignees ? (st.assigneeId ?? null) : null,
        dueOffsetDays: diffDays(anchorBase, st.dueDate),
        order: st.order ?? idx,
      };
    });
    const sortedSubtasks = sortSubtasksTopologically(rawSubtasks);

    const customFields: ITaskTemplateCustomFieldEntry[] = input.includeCustomFields
      ? (task.customFieldValues ?? [])
          .map((cfv): ITaskTemplateCustomFieldEntry | null => {
            const def = fieldById.get(cfv.fieldId.toString());
            if (!def) return null;
            return {
              fieldId: def._id,
              name: def.name,
              type: def.type,
              required: def.required,
              options: def.options,
              value: cfv.value ?? null,
            };
          })
          .filter((entry): entry is ITaskTemplateCustomFieldEntry => entry !== null)
      : [];

    const checklistItems: ITemplateChecklistItem[] = input.includeChecklists
      ? (task.checklists ?? []).map((cl, idx) => ({
          title: cl.title,
          completed: false,
          order: cl.order ?? idx,
        }))
      : [];

    const attachments: ITemplateAttachmentRef[] = input.includeAttachments
      ? attachmentDocs.map((att) => ({
          sourceAttachmentId: att._id,
          name: att.name,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          storageKey: att.storageKey,
          storageProvider: att.storageProvider,
          url: att.url,
        }))
      : [];

    const created = await templateRepository.createTaskTemplate({
      workspaceId: new mongoose.Types.ObjectId(workspaceId),
      createdById: new mongoose.Types.ObjectId(actorId),
      visibility: input.visibility ?? "WORKSPACE",
      name: input.name,
      description: input.description ?? "",
      category: input.category ?? "General",
      tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
      sourceTaskId: task._id,
      template: {
        title: task.title,
        description: input.includeDescription ? task.description : "",
        priority: task.priority,
        statusId: task.statusId,
        statusCategory: statusDoc?.category ?? null,
        tags: input.includeTags ? [...task.tags] : [],
        estimatedMinutes: input.includeEstimatedMinutes
          ? (task.estimatedMinutes ?? null)
          : null,
        storyPoints: task.storyPoints ?? null,
        startOffsetDays: task.startDate ? 0 : null,
        dueOffsetDays: task.dueDate ? diffDays(anchorBase, task.dueDate) : null,
        assigneeIds: input.includeAssignees ? [...task.assigneeIds] : [],
        watcherIds: input.includeAssignees ? [...(task.watcherIds ?? [])] : [],
        subtasks: sortedSubtasks,
        checklistItems,
        customFields,
        dependencyTaskIds: depDocs.map((d) => d.dependsOnTaskId),
        attachments,
      },
    });

    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_TEMPLATE_CREATED_FROM_TASK",
      entityType: "TASK_TEMPLATE",
      entityId: created._id.toString(),
      summary: `Saved task ${task.key} as template "${created.name}"`,
      metadata: { sourceTaskId: taskId },
    });

    const dto = toTaskTemplateDto(created);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      actorId,
      "template:created",
      { kind: "TASK", template: dto }
    );
    return dto;
  }

  async updateTaskTemplate(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string,
    input: UpdateTaskTemplateDto
  ): Promise<TaskTemplateDto> {
    const existing = await templateRepository.findTaskTemplateByIdInWorkspace(
      workspaceId,
      templateId,
      { includeStorageKey: true }
    );
    if (!existing) {
      throw AppError.notFound("Task template not found.");
    }
    this.assertCanModifyTaskTemplate(existing, actorId, perms);

    const setFields: Record<string, unknown> = {};
    if (input.name !== undefined) setFields.name = input.name;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.category !== undefined) setFields.category = input.category;
    if (input.tags !== undefined) {
      setFields.tags = Array.from(
        new Set(input.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (input.visibility !== undefined) setFields.visibility = input.visibility;
    if (input.template !== undefined) {
      setFields.template = await this.validateAndNormalizeTaskTemplatePayload(
        workspaceId,
        actorId,
        perms.canManageWorkspace,
        input.template
      );
    }

    const updated = await templateRepository.updateTaskTemplateById(
      workspaceId,
      templateId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Task template not found.");
    }

    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_TEMPLATE_UPDATED",
      entityType: "TASK_TEMPLATE",
      entityId: updated._id.toString(),
      summary: `Updated task template "${updated.name}"`,
    });

    const dto = toTaskTemplateDto(updated);
    const prevVis = existing.visibility;
    if (prevVis === "WORKSPACE" && dto.visibility === "PRIVATE") {
      emitToWorkspace(workspaceId, "template:deleted", {
        kind: "TASK",
        templateId: dto.id,
      });
    }
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      updated.createdById.toString(),
      "template:updated",
      { kind: "TASK", template: dto }
    );
    return dto;
  }

  async duplicateTaskTemplate(
    workspaceId: string,
    actorId: string,
    templateId: string
  ): Promise<TaskTemplateDto> {
    const existing = await templateRepository.findTaskTemplateByIdInWorkspace(
      workspaceId,
      templateId,
      { includeStorageKey: true }
    );
    if (!existing) {
      throw AppError.notFound("Task template not found.");
    }
    this.assertCanViewTemplate(existing, actorId);

    const copyName = `${existing.name} (Copy)`.slice(0, 120);
    const created = await templateRepository.createTaskTemplate({
      workspaceId: new mongoose.Types.ObjectId(workspaceId),
      createdById: new mongoose.Types.ObjectId(actorId),
      visibility: existing.visibility,
      name: copyName,
      description: existing.description,
      category: existing.category,
      tags: [...existing.tags],
      sourceTaskId: existing.sourceTaskId ?? null,
      template: {
        ...existing.template,
        tags: [...existing.template.tags],
        assigneeIds: [...existing.template.assigneeIds],
        watcherIds: [...existing.template.watcherIds],
        subtasks: existing.template.subtasks.map((s) => ({ ...s })),
        checklistItems: existing.template.checklistItems.map((c) => ({ ...c })),
        customFields: existing.template.customFields.map((cf) => ({
          ...cf,
          options: [...cf.options],
        })),
        dependencyTaskIds: [...existing.template.dependencyTaskIds],
        attachments: existing.template.attachments.map((a) => ({ ...a })),
      },
    });

    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_TEMPLATE_DUPLICATED",
      entityType: "TASK_TEMPLATE",
      entityId: created._id.toString(),
      summary: `Duplicated task template "${existing.name}" as "${created.name}"`,
    });

    const dto = toTaskTemplateDto(created);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      actorId,
      "template:created",
      { kind: "TASK", template: dto }
    );
    return dto;
  }

  async setTaskTemplateArchived(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string,
    archive: boolean
  ): Promise<TaskTemplateDto> {
    const existing = await templateRepository.findTaskTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!existing) {
      throw AppError.notFound("Task template not found.");
    }
    this.assertCanModifyTaskTemplate(existing, actorId, perms);

    const updated = await templateRepository.updateTaskTemplateById(
      workspaceId,
      templateId,
      {
        $set: {
          isArchived: archive,
          archivedAt: archive ? new Date() : null,
        },
      }
    );
    if (!updated) {
      throw AppError.notFound("Task template not found.");
    }

    await recordActivity({
      workspaceId,
      actorId,
      action: archive ? "TASK_TEMPLATE_ARCHIVED" : "TASK_TEMPLATE_RESTORED",
      entityType: "TASK_TEMPLATE",
      entityId: updated._id.toString(),
      summary: `${archive ? "Archived" : "Restored"} task template "${updated.name}"`,
    });

    const dto = toTaskTemplateDto(updated);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      updated.createdById.toString(),
      "template:updated",
      { kind: "TASK", template: dto }
    );
    return dto;
  }

  async deleteTaskTemplate(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string
  ): Promise<void> {
    const existing = await templateRepository.findTaskTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!existing) {
      throw AppError.notFound("Task template not found.");
    }
    this.assertCanDeleteTaskTemplate(existing, actorId, perms);

    await templateRepository.deleteTaskTemplateById(workspaceId, templateId);

    await recordActivity({
      workspaceId,
      actorId,
      action: "TASK_TEMPLATE_DELETED",
      entityType: "TASK_TEMPLATE",
      entityId: templateId,
      summary: `Deleted task template "${existing.name}"`,
    });

    this.emitTemplateRealtime(
      workspaceId,
      existing.visibility,
      existing.createdById.toString(),
      "template:deleted",
      { kind: "TASK", templateId }
    );
  }

  async applyTaskTemplate(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string,
    input: ApplyTaskTemplateDto
  ): Promise<{ task: TaskDto; attachments: AttachmentDto[] }> {
    const templateDoc = await templateRepository.findTaskTemplateByIdInWorkspace(
      workspaceId,
      templateId,
      { includeStorageKey: true }
    );
    if (!templateDoc) {
      throw AppError.notFound("Task template not found.");
    }
    this.assertCanViewTemplate(templateDoc, actorId);
    if (templateDoc.isArchived) {
      throw AppError.badRequest(
        "Archived task templates must be restored before applying."
      );
    }

    const list = await listRepository.findByIdInWorkspace(
      workspaceId,
      input.listId
    );
    if (!list || list.isArchived) {
      throw AppError.badRequest(
        "Referenced target list does not exist or is archived.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const targetSpace = await assertSpaceAccess(
      workspaceId,
      list.spaceId.toString(),
      actorId,
      perms.canManageWorkspace
    );

    const tpl = templateDoc.template;
    const rawAssigneeIds = input.includeAssignees
      ? tpl.assigneeIds.map((id) => id.toString())
      : [];
    const assigneeIds = Array.from(new Set(rawAssigneeIds));

    if (assigneeIds.length > 0 && !perms.canAssignTasks) {
      throw AppError.forbidden(
        "You do not have permission to assign tasks while applying this template."
      );
    }

    const watcherIds = input.includeAssignees
      ? Array.from(new Set(tpl.watcherIds.map((id) => id.toString())))
      : [];

    const activeMembers = await membershipRepository.findAllActiveInWorkspace(
      workspaceId
    );
    const activeMemberIds = new Set(
      activeMembers.map((m) => m.userId.toString())
    );
    const validAssignees = assigneeIds.filter((id) => activeMemberIds.has(id));
    const validWatchers = watcherIds.filter((id) => activeMemberIds.has(id));

    // Resolve Status (override > template.statusId > list status matching category > list default)
    const workspaceStatuses = await customStatusRepository.findAllInWorkspace(
      workspaceId
    );
    const statusById = new Map(
      workspaceStatuses.map((s) => [s._id.toString(), s])
    );

    let resolvedStatusId: string | undefined;
    if (input.statusIdOverride) {
      const s = statusById.get(input.statusIdOverride);
      if (!s) {
        throw AppError.badRequest(
          "Referenced status override does not belong to this workspace.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }
      resolvedStatusId = s._id.toString();
    } else if (tpl.statusId && statusById.has(tpl.statusId.toString())) {
      resolvedStatusId = tpl.statusId.toString();
    } else if (tpl.statusCategory) {
      const listStatusSet = new Set(list.statusIds.map((id) => id.toString()));
      const matching =
        workspaceStatuses.find(
          (s) =>
            listStatusSet.has(s._id.toString()) &&
            s.category === tpl.statusCategory
        ) ?? workspaceStatuses.find((s) => s.category === tpl.statusCategory);
      resolvedStatusId = matching?._id.toString();
    }
    if (!resolvedStatusId) {
      if (list.statusIds.length > 0) {
        resolvedStatusId = list.statusIds[0].toString();
      } else {
        const def =
          workspaceStatuses.find((s) => s.isDefault) ?? workspaceStatuses[0];
        if (!def) {
          throw AppError.badRequest(
            "No custom statuses configured for this workspace."
          );
        }
        resolvedStatusId = def._id.toString();
      }
    }

    // Resolve custom field values cleanly against existing workspace fields
    const customFieldValues: ITaskCustomFieldValue[] = [];
    if (input.includeCustomFields && tpl.customFields.length > 0) {
      const workspaceFields = await customFieldRepository.findAllInWorkspace(
        workspaceId
      );
      const fieldById = new Map(
        workspaceFields.map((f) => [f._id.toString(), f])
      );
      const fieldByNameType = new Map(
        workspaceFields.map((f) => [`${f.name.toLowerCase()}::${f.type}`, f])
      );
      const seenFieldIds = new Set<string>();
      for (const cf of tpl.customFields) {
        const resolved =
          (cf.fieldId ? fieldById.get(cf.fieldId.toString()) : undefined) ??
          fieldByNameType.get(`${cf.name.toLowerCase()}::${cf.type}`);
        if (resolved && !seenFieldIds.has(resolved._id.toString())) {
          seenFieldIds.add(resolved._id.toString());
          customFieldValues.push({
            fieldId: resolved._id,
            value: cf.value ?? null,
          });
        }
      }
    }

    // Resolve valid non-archived dependency tasks
    const validDependencyIds: string[] = [];
    if (input.includeDependencies && tpl.dependencyTaskIds.length > 0) {
      const depTasks = await TaskModel.find({
        workspaceId,
        _id: { $in: tpl.dependencyTaskIds },
        isArchived: false,
      })
        .lean()
        .exec();
      const visibleSpaceSet = new Set(
        await getVisibleSpaceIds(
          workspaceId,
          actorId,
          perms.canManageWorkspace
        )
      );
      for (const depTask of depTasks) {
        const isAllowed =
          visibleSpaceSet.has(depTask.spaceId.toString()) ||
          depTask.reporterId.toString() === actorId ||
          depTask.assigneeIds.some((id) => id.toString() === actorId);
        if (isAllowed) {
          validDependencyIds.push(depTask._id.toString());
        }
      }
    }

    const anchor = input.anchorDate ?? new Date();
    const resolvedStartDate =
      input.startDate ?? addOffsetDays(anchor, tpl.startOffsetDays);
    const resolvedDueDate =
      input.dueDate ?? addOffsetDays(anchor, tpl.dueOffsetDays);

    const createdResult = await withTransaction(async (session) => {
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

      const order = await taskRepository.countInList(
        workspaceId,
        list._id.toString(),
        session
      );

      const checklists = input.includeChecklists
        ? tpl.checklistItems.map((cl, idx) => ({
            id: crypto.randomUUID(),
            title: cl.title,
            completed: false,
            order: cl.order ?? idx,
          }))
        : [];

      const createdTask = await taskRepository.create(
        {
          key,
          workspaceId,
          spaceId: list.spaceId.toString(),
          folderId: list.folderId ? list.folderId.toString() : null,
          listId: list._id.toString(),
          title: input.titleOverride ?? tpl.title,
          description: input.includeDescription ? tpl.description : "",
          statusId: resolvedStatusId!,
          priority: tpl.priority,
          assigneeIds: validAssignees,
          watcherIds: validWatchers,
          reporterId: actorId,
          tags: input.includeTags ? [...tpl.tags] : [],
          startDate: resolvedStartDate,
          dueDate: resolvedDueDate,
          estimatedMinutes: input.includeEstimatedMinutes
            ? (tpl.estimatedMinutes ?? undefined)
            : undefined,
          storyPoints: tpl.storyPoints ?? undefined,
          customFieldValues,
          checklists,
          order,
        },
        session
      );

      // Nested subtasks creation in parent-first topological order
      if (input.includeSubtasks && tpl.subtasks.length > 0) {
        const sortedSubtasks = sortSubtasksTopologically(tpl.subtasks);
        const subtaskIdMap = new Map<string, mongoose.Types.ObjectId>();
        for (const [idx, st] of sortedSubtasks.entries()) {
          const parentSubId = st.parentKey
            ? (subtaskIdMap.get(st.parentKey) ?? null)
            : null;
          const stAssignee =
            input.includeAssignees &&
            st.assigneeId &&
            activeMemberIds.has(st.assigneeId.toString())
              ? st.assigneeId
              : null;
          const [createdSub] = await SubtaskModel.create(
            [
              {
                workspaceId,
                taskId: createdTask._id,
                parentSubtaskId: parentSubId,
                title: st.title,
                completed: false,
                assigneeId: stAssignee,
                dueDate: addOffsetDays(anchor, st.dueOffsetDays) ?? null,
                order: st.order ?? idx,
              },
            ],
            { session }
          );
          subtaskIdMap.set(st.key, createdSub._id);
        }
      }

      // Dependencies
      if (validDependencyIds.length > 0) {
        await TaskDependencyModel.create(
          validDependencyIds.map((dependsOnTaskId) => ({
            workspaceId,
            taskId: createdTask._id,
            dependsOnTaskId,
            type: "BLOCKS",
            createdById: actorId,
          })),
          { session, ordered: true }
        );
      }

      // Supported Attachment references
      const createdAttachments: AttachmentDto[] = [];
      if (input.includeAttachments && tpl.attachments.length > 0) {
        const attachmentsToInsert: Array<{
          _id: mongoose.Types.ObjectId;
          workspaceId: string;
          taskId: mongoose.Types.ObjectId;
          name: string;
          mimeType: string;
          sizeBytes: number;
          storageKey: string;
          storageProvider: "LOCAL" | "CLOUDINARY";
          url: string;
          uploadedById: string;
        }> = [];

        for (const att of tpl.attachments) {
          let resolvedKey = att.storageKey ?? "";
          let resolvedProvider = att.storageProvider;
          let resolvedUrl = att.url ?? "";

          if (!resolvedKey && att.sourceAttachmentId) {
            const sourceAtt = await AttachmentModel.findOne({
              _id: att.sourceAttachmentId,
              workspaceId,
            })
              .select("+storageKey")
              .session(session ?? null)
              .exec();
            if (sourceAtt) {
              resolvedKey = sourceAtt.storageKey;
              resolvedProvider = sourceAtt.storageProvider;
              resolvedUrl = sourceAtt.url;
            }
          }

          if (!resolvedKey) continue;

          const newAttId = new mongoose.Types.ObjectId();
          const newUrl =
            resolvedUrl && !att.sourceAttachmentId
              ? resolvedUrl
              : `/api/v1/workspaces/${workspaceId}/attachments/${newAttId.toString()}/download`;

          attachmentsToInsert.push({
            _id: newAttId,
            workspaceId,
            taskId: createdTask._id,
            name: att.name,
            mimeType: att.mimeType,
            sizeBytes: att.sizeBytes,
            storageKey: resolvedKey,
            storageProvider: resolvedProvider,
            url: newUrl,
            uploadedById: actorId,
          });
        }

        if (attachmentsToInsert.length > 0) {
          const insertedDocs = await AttachmentModel.create(attachmentsToInsert, {
            session,
            ordered: true,
          });
          await TaskModel.updateOne(
            { _id: createdTask._id, workspaceId },
            { $set: { attachmentCount: insertedDocs.length } },
            { session }
          ).exec();
          for (const a of insertedDocs) {
            createdAttachments.push(toAttachmentDto(a));
          }
        }
      }

      await taskRepository.incrementListTaskCount(
        workspaceId,
        list._id.toString(),
        1,
        session
      );

      await templateRepository.updateTaskTemplateById(
        workspaceId,
        templateId,
        { $inc: { usageCount: 1 } },
        session
      );

      for (const assigneeId of validAssignees) {
        if (assigneeId === actorId) continue;
        await createNotification({
          workspaceId,
          recipientId: assigneeId,
          actorId,
          type: "TASK_ASSIGNED",
          title: "Task assigned to you",
          message: `You were assigned to ${createdTask.key}: "${createdTask.title}"`,
          entityType: "TASK",
          entityId: createdTask._id.toString(),
          metadata: { listId: list._id.toString(), fromTemplateId: templateId },
          session,
        });
      }

      await recordActivity({
        workspaceId,
        actorId,
        action: "TASK_CREATED_FROM_TEMPLATE",
        entityType: "TASK",
        entityId: createdTask._id.toString(),
        summary: `Created task ${createdTask.key} from template "${templateDoc.name}"`,
        metadata: { templateId },
        session,
      });

      const refreshed = await taskRepository.findByIdInWorkspace(
        workspaceId,
        createdTask._id.toString(),
        session
      );
      return {
        taskDoc: refreshed ?? createdTask,
        createdAttachments,
      };
    });

    await invalidateWorkspaceCache(workspaceId);
    const [hydrated] = await taskService.hydrateTasks(workspaceId, [
      createdResult.taskDoc,
    ]);

    await this.emitSpaceRealtime(
      workspaceId,
      targetSpace,
      "task:created",
      hydrated
    );

    return {
      task: hydrated,
      attachments: createdResult.createdAttachments,
    };
  }

  /* ======================================================================== */
  /* PROJECT TEMPLATES                                                        */
  /* ======================================================================== */

  async listProjectTemplates(
    workspaceId: string,
    actorId: string,
    query: ListTemplatesQueryDto
  ): Promise<{ items: ProjectTemplateDto[]; meta: PaginationMeta }> {
    const pagination = parsePagination(
      { page: query.page, limit: query.limit },
      20,
      100
    );
    const { items, total } =
      await templateRepository.listProjectTemplatesPaginated(
        workspaceId,
        actorId,
        {
          search: query.search,
          visibility: query.visibility,
          category: query.category,
          isArchived: query.isArchived,
        },
        query.sort,
        { skip: pagination.skip, limit: pagination.limit }
      );
    return {
      items: items.map((doc) => toProjectTemplateDto(doc)),
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async getProjectTemplateById(
    workspaceId: string,
    actorId: string,
    templateId: string
  ): Promise<ProjectTemplateDto> {
    const doc = await templateRepository.findProjectTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!doc) {
      throw AppError.notFound("Project template not found.");
    }
    this.assertCanViewTemplate(doc, actorId);
    return toProjectTemplateDto(doc);
  }

  async createProjectTemplate(
    workspaceId: string,
    actorId: string,
    input: CreateProjectTemplateDto
  ): Promise<ProjectTemplateDto> {
    const normalizedTasks = await this.validateProjectBlueprint(workspaceId, {
      customStatuses: input.customStatuses,
      customFields: input.customFields,
      folders: input.folders,
      lists: input.lists,
      tasks: input.tasks,
    });

    const created = await templateRepository.createProjectTemplate({
      workspaceId: new mongoose.Types.ObjectId(workspaceId),
      createdById: new mongoose.Types.ObjectId(actorId),
      visibility: input.visibility ?? "WORKSPACE",
      name: input.name,
      description: input.description ?? "",
      category: input.category ?? "General",
      tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
      sourceSpaceId: null,
      spaceConfig: {
        name: input.spaceConfig.name,
        description: input.spaceConfig.description ?? "",
        color: input.spaceConfig.color ?? "#6366F1",
        icon: input.spaceConfig.icon ?? "Layers",
        defaultView: input.spaceConfig.defaultView ?? "LIST",
        enabledViews: Array.from(
          new Set([
            input.spaceConfig.defaultView ?? "LIST",
            ...(input.spaceConfig.enabledViews ?? [
              "LIST",
              "BOARD",
              "CALENDAR",
              "TIMELINE",
            ]),
          ])
        ),
      },
      customStatuses: input.customStatuses,
      customFields: input.customFields,
      folders: input.folders,
      lists: input.lists,
      tasks: normalizedTasks,
    });

    await recordActivity({
      workspaceId,
      actorId,
      action: "PROJECT_TEMPLATE_CREATED",
      entityType: "PROJECT_TEMPLATE",
      entityId: created._id.toString(),
      summary: `Created project template "${created.name}"`,
    });

    const dto = toProjectTemplateDto(created);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      actorId,
      "template:created",
      { kind: "PROJECT", template: dto }
    );
    return dto;
  }

  async saveProjectAsTemplate(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    spaceId: string,
    input: SaveProjectAsTemplateDto
  ): Promise<ProjectTemplateDto> {
    const space = await assertSpaceAccess(
      workspaceId,
      spaceId,
      actorId,
      canManageWorkspace
    );

    const [folderDocs, listDocs, allStatuses, allFields, taskDocs] =
      await Promise.all([
        input.includeFolders
          ? folderRepository.findBySpaceIds(workspaceId, [spaceId], {
              isArchived: false,
            })
          : Promise.resolve([]),
        input.includeLists
          ? listRepository.findBySpaceIds(workspaceId, [spaceId], {
              isArchived: false,
            })
          : Promise.resolve([]),
        input.includeCustomStatuses
          ? customStatusRepository.findAllInWorkspace(workspaceId)
          : Promise.resolve([]),
        input.includeCustomFields
          ? customFieldRepository.findAllInWorkspace(workspaceId)
          : Promise.resolve([]),
        input.includeTasks && input.includeLists
          ? TaskModel.find({ workspaceId, spaceId, isArchived: false })
              .sort({ order: 1, createdAt: 1 })
              .limit(300)
              .exec()
          : Promise.resolve([]),
      ]);

    // Statuses referenced by this Space or its Lists (plus space-scoped ones)
    const statusById = new Map(allStatuses.map((s) => [s._id.toString(), s]));
    const collectedStatusIds = new Set<string>();
    for (const sid of space.statusIds) {
      if (statusById.has(sid.toString())) collectedStatusIds.add(sid.toString());
    }
    for (const l of listDocs) {
      for (const sid of l.statusIds) {
        if (statusById.has(sid.toString())) collectedStatusIds.add(sid.toString());
      }
    }
    for (const s of allStatuses) {
      if (s.spaceId?.toString() === spaceId) {
        collectedStatusIds.add(s._id.toString());
      }
    }

    const statusKeyMap = new Map<string, string>();
    const customStatuses: IProjectTemplateStatus[] = [];
    if (input.includeCustomStatuses) {
      Array.from(collectedStatusIds)
        .map((id) => statusById.get(id)!)
        .sort((a, b) => a.order - b.order)
        .slice(0, 25)
        .forEach((s, idx) => {
          const key = `status_${idx + 1}`;
          statusKeyMap.set(s._id.toString(), key);
          customStatuses.push({
            key,
            name: s.name,
            color: s.color,
            category: s.category,
            order: s.order ?? idx,
            isDefault: Boolean(s.isDefault),
          });
        });
    }

    // Custom fields scoped to this Space or referenced by its tasks
    const fieldById = new Map(allFields.map((f) => [f._id.toString(), f]));
    const collectedFieldIds = new Set<string>();
    for (const f of allFields) {
      if (f.spaceId?.toString() === spaceId) {
        collectedFieldIds.add(f._id.toString());
      }
    }
    for (const t of taskDocs) {
      for (const cfv of t.customFieldValues ?? []) {
        if (fieldById.has(cfv.fieldId.toString())) {
          collectedFieldIds.add(cfv.fieldId.toString());
        }
      }
    }

    const fieldKeyMap = new Map<string, string>();
    const customFields: IProjectTemplateCustomField[] = [];
    if (input.includeCustomFields) {
      Array.from(collectedFieldIds)
        .slice(0, 50)
        .forEach((fid, idx) => {
          const f = fieldById.get(fid)!;
          const key = `field_${idx + 1}`;
          fieldKeyMap.set(fid, key);
          customFields.push({
            key,
            name: f.name,
            type: f.type,
            description: f.description,
            required: f.required,
            options: [...f.options],
          });
        });
    }

    // Folders
    const folderKeyMap = new Map<string, string>();
    const folders: IProjectTemplateFolder[] = folderDocs
      .slice(0, 50)
      .map((f, idx) => {
        const key = `folder_${idx + 1}`;
        folderKeyMap.set(f._id.toString(), key);
        return {
          key,
          name: f.name,
          description: f.description,
          color: f.color,
          isCollapsed: f.isCollapsed,
          order: f.order ?? idx,
        };
      });

    // Lists
    const listKeyMap = new Map<string, string>();
    const lists: IProjectTemplateList[] = listDocs
      .slice(0, 100)
      .map((l, idx) => {
        const key = `list_${idx + 1}`;
        listKeyMap.set(l._id.toString(), key);
        const defaultView = input.includeViews ? l.defaultView : "LIST";
        const enabledViews = input.includeViews
          ? Array.from(
              new Set([
                defaultView,
                ...(l.enabledViews?.length
                  ? l.enabledViews
                  : (["LIST", "BOARD", "CALENDAR", "TIMELINE"] as const)),
              ])
            )
          : (["LIST"] as const);
        return {
          key,
          folderKey: l.folderId
            ? (folderKeyMap.get(l.folderId.toString()) ?? null)
            : null,
          name: l.name,
          description: l.description,
          color: l.color,
          defaultView,
          enabledViews: [...enabledViews],
          statusKeys: l.statusIds
            .map((id) => statusKeyMap.get(id.toString()))
            .filter((k): k is string => Boolean(k)),
          order: l.order ?? idx,
        };
      });

    // Tasks, nested subtasks, checklists, and intra-space dependencies
    const includedTasks = taskDocs.filter((t) =>
      listKeyMap.has(t.listId.toString())
    );
    const taskIds = includedTasks.map((t) => t._id);
    const taskKeyMap = new Map<string, string>();
    includedTasks.forEach((t, idx) => {
      taskKeyMap.set(t._id.toString(), `task_${idx + 1}`);
    });

    const [subtasksDocs, depDocs] =
      includedTasks.length > 0
        ? await Promise.all([
            input.includeSubtasks
              ? SubtaskModel.find({
                  workspaceId,
                  taskId: { $in: taskIds },
                })
                  .sort({ order: 1 })
                  .exec()
              : Promise.resolve([]),
            input.includeDependencies
              ? TaskDependencyModel.find({
                  workspaceId,
                  taskId: { $in: taskIds },
                  dependsOnTaskId: { $in: taskIds },
                }).exec()
              : Promise.resolve([]),
          ])
        : [[], []];

    const subtasksByTaskId = new Map<string, typeof subtasksDocs>();
    for (const st of subtasksDocs) {
      const tid = st.taskId.toString();
      const bucket = subtasksByTaskId.get(tid) ?? [];
      bucket.push(st);
      subtasksByTaskId.set(tid, bucket);
    }

    const depsByTaskId = new Map<string, string[]>();
    for (const dep of depDocs) {
      const tid = dep.taskId.toString();
      const depKey = taskKeyMap.get(dep.dependsOnTaskId.toString());
      if (depKey) {
        const arr = depsByTaskId.get(tid) ?? [];
        arr.push(depKey);
        depsByTaskId.set(tid, arr);
      }
    }

    const spaceAnchor = space.createdAt ?? new Date();
    const tasks: IProjectTemplateTask[] = includedTasks.map((t, idx) => {
      const tid = t._id.toString();
      const rawSubs = subtasksByTaskId.get(tid) ?? [];
      const subKeyMap = new Map<string, string>();
      rawSubs.forEach((st, sIdx) => {
        subKeyMap.set(st._id.toString(), `sub_${sIdx + 1}`);
      });

      const templateSubtasks = sortSubtasksTopologically(
        rawSubs.slice(0, 50).map((st, sIdx) => ({
          key: subKeyMap.get(st._id.toString())!,
          parentKey: st.parentSubtaskId
            ? (subKeyMap.get(st.parentSubtaskId.toString()) ?? null)
            : null,
          title: st.title,
          completed: false,
          assigneeId: input.includeAssignees ? (st.assigneeId ?? null) : null,
          dueOffsetDays: diffDays(spaceAnchor, st.dueDate),
          order: st.order ?? sIdx,
        }))
      );

      return {
        key: taskKeyMap.get(tid)!,
        listKey: listKeyMap.get(t.listId.toString())!,
        title: t.title,
        description: t.description,
        priority: t.priority,
        statusKey: statusKeyMap.get(t.statusId.toString()) ?? null,
        tags: [...t.tags],
        estimatedMinutes: t.estimatedMinutes ?? null,
        storyPoints: t.storyPoints ?? null,
        startOffsetDays: diffDays(spaceAnchor, t.startDate),
        dueOffsetDays: diffDays(spaceAnchor, t.dueDate),
        assigneeIds: input.includeAssignees ? [...t.assigneeIds] : [],
        order: t.order ?? idx,
        subtasks: templateSubtasks,
        checklistItems: input.includeChecklists
          ? (t.checklists ?? []).map((cl, cIdx) => ({
              title: cl.title,
              completed: false,
              order: cl.order ?? cIdx,
            }))
          : [],
        customFieldValues: input.includeCustomFields
          ? (t.customFieldValues ?? [])
              .map((cfv) => {
                const fieldKey = fieldKeyMap.get(cfv.fieldId.toString());
                return fieldKey
                  ? { fieldKey, value: cfv.value ?? null }
                  : null;
              })
              .filter(
                (v): v is { fieldKey: string; value: string | number | boolean | null } =>
                  v !== null
              )
          : [],
        dependsOnTaskKeys: depsByTaskId.get(tid) ?? [],
      };
    });

    const spaceDefaultView = input.includeViews ? space.defaultView : "LIST";
    const spaceEnabledViews = input.includeViews
      ? Array.from(
          new Set([
            spaceDefaultView,
            ...(space.enabledViews?.length
              ? space.enabledViews
              : (["LIST", "BOARD", "CALENDAR", "TIMELINE"] as const)),
          ])
        )
      : (["LIST"] as const);

    const created = await templateRepository.createProjectTemplate({
      workspaceId: new mongoose.Types.ObjectId(workspaceId),
      createdById: new mongoose.Types.ObjectId(actorId),
      visibility: input.visibility ?? "WORKSPACE",
      name: input.name,
      description: input.description ?? "",
      category: input.category ?? "General",
      tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
      sourceSpaceId: space._id,
      spaceConfig: {
        name: space.name,
        description: space.description,
        color: space.color,
        icon: space.icon,
        defaultView: spaceDefaultView,
        enabledViews: [...spaceEnabledViews],
      },
      customStatuses,
      customFields,
      folders,
      lists,
      tasks,
    });

    await recordActivity({
      workspaceId,
      actorId,
      action: "PROJECT_TEMPLATE_CREATED_FROM_SPACE",
      entityType: "PROJECT_TEMPLATE",
      entityId: created._id.toString(),
      summary: `Saved space "${space.name}" as project template "${created.name}"`,
      metadata: { sourceSpaceId: spaceId },
    });

    const dto = toProjectTemplateDto(created);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      actorId,
      "template:created",
      { kind: "PROJECT", template: dto }
    );
    return dto;
  }

  async updateProjectTemplate(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string,
    input: UpdateProjectTemplateDto
  ): Promise<ProjectTemplateDto> {
    const existing = await templateRepository.findProjectTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!existing) {
      throw AppError.notFound("Project template not found.");
    }
    this.assertCanModifyProjectTemplate(existing, actorId, perms);

    const nextStatuses = input.customStatuses ?? existing.customStatuses;
    const nextFields = input.customFields ?? existing.customFields;
    const nextFolders = input.folders ?? existing.folders;
    const nextLists = input.lists ?? existing.lists;
    const nextTasks = input.tasks ?? existing.tasks;

    const normalizedTasks = await this.validateProjectBlueprint(workspaceId, {
      customStatuses: nextStatuses,
      customFields: nextFields,
      folders: nextFolders,
      lists: nextLists,
      tasks: nextTasks,
    });

    const setFields: Record<string, unknown> = {};
    if (input.name !== undefined) setFields.name = input.name;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.category !== undefined) setFields.category = input.category;
    if (input.tags !== undefined) {
      setFields.tags = Array.from(
        new Set(input.tags.map((t) => t.trim()).filter(Boolean))
      );
    }
    if (input.visibility !== undefined) setFields.visibility = input.visibility;
    if (input.spaceConfig !== undefined) {
      setFields.spaceConfig = {
        ...input.spaceConfig,
        enabledViews: Array.from(
          new Set([
            input.spaceConfig.defaultView ?? "LIST",
            ...(input.spaceConfig.enabledViews ?? [
              "LIST",
              "BOARD",
              "CALENDAR",
              "TIMELINE",
            ]),
          ])
        ),
      };
    }
    if (input.customStatuses !== undefined) setFields.customStatuses = nextStatuses;
    if (input.customFields !== undefined) setFields.customFields = nextFields;
    if (input.folders !== undefined) setFields.folders = nextFolders;
    if (input.lists !== undefined) setFields.lists = nextLists;
    if (
      input.tasks !== undefined ||
      input.customStatuses !== undefined ||
      input.customFields !== undefined ||
      input.folders !== undefined ||
      input.lists !== undefined
    ) {
      setFields.tasks = normalizedTasks;
    }

    const updated = await templateRepository.updateProjectTemplateById(
      workspaceId,
      templateId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Project template not found.");
    }

    await recordActivity({
      workspaceId,
      actorId,
      action: "PROJECT_TEMPLATE_UPDATED",
      entityType: "PROJECT_TEMPLATE",
      entityId: updated._id.toString(),
      summary: `Updated project template "${updated.name}"`,
    });

    const dto = toProjectTemplateDto(updated);
    if (existing.visibility === "WORKSPACE" && dto.visibility === "PRIVATE") {
      emitToWorkspace(workspaceId, "template:deleted", {
        kind: "PROJECT",
        templateId: dto.id,
      });
    }
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      updated.createdById.toString(),
      "template:updated",
      { kind: "PROJECT", template: dto }
    );
    return dto;
  }

  async duplicateProjectTemplate(
    workspaceId: string,
    actorId: string,
    templateId: string
  ): Promise<ProjectTemplateDto> {
    const existing = await templateRepository.findProjectTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!existing) {
      throw AppError.notFound("Project template not found.");
    }
    this.assertCanViewTemplate(existing, actorId);

    const copyName = `${existing.name} (Copy)`.slice(0, 120);
    const created = await templateRepository.createProjectTemplate({
      workspaceId: new mongoose.Types.ObjectId(workspaceId),
      createdById: new mongoose.Types.ObjectId(actorId),
      visibility: existing.visibility,
      name: copyName,
      description: existing.description,
      category: existing.category,
      tags: [...existing.tags],
      sourceSpaceId: existing.sourceSpaceId ?? null,
      spaceConfig: {
        ...existing.spaceConfig,
        enabledViews: [...existing.spaceConfig.enabledViews],
      },
      customStatuses: existing.customStatuses.map((s) => ({ ...s })),
      customFields: existing.customFields.map((cf) => ({
        ...cf,
        options: [...cf.options],
      })),
      folders: existing.folders.map((f) => ({ ...f })),
      lists: existing.lists.map((l) => ({
        ...l,
        enabledViews: [...l.enabledViews],
        statusKeys: [...l.statusKeys],
      })),
      tasks: existing.tasks.map((t) => ({
        ...t,
        tags: [...t.tags],
        assigneeIds: [...t.assigneeIds],
        subtasks: t.subtasks.map((st) => ({ ...st })),
        checklistItems: t.checklistItems.map((cl) => ({ ...cl })),
        customFieldValues: t.customFieldValues.map((cfv) => ({ ...cfv })),
        dependsOnTaskKeys: [...t.dependsOnTaskKeys],
      })),
    });

    await recordActivity({
      workspaceId,
      actorId,
      action: "PROJECT_TEMPLATE_DUPLICATED",
      entityType: "PROJECT_TEMPLATE",
      entityId: created._id.toString(),
      summary: `Duplicated project template "${existing.name}" as "${created.name}"`,
    });

    const dto = toProjectTemplateDto(created);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      actorId,
      "template:created",
      { kind: "PROJECT", template: dto }
    );
    return dto;
  }

  async setProjectTemplateArchived(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string,
    archive: boolean
  ): Promise<ProjectTemplateDto> {
    const existing = await templateRepository.findProjectTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!existing) {
      throw AppError.notFound("Project template not found.");
    }
    this.assertCanModifyProjectTemplate(existing, actorId, perms);

    const updated = await templateRepository.updateProjectTemplateById(
      workspaceId,
      templateId,
      {
        $set: {
          isArchived: archive,
          archivedAt: archive ? new Date() : null,
        },
      }
    );
    if (!updated) {
      throw AppError.notFound("Project template not found.");
    }

    await recordActivity({
      workspaceId,
      actorId,
      action: archive
        ? "PROJECT_TEMPLATE_ARCHIVED"
        : "PROJECT_TEMPLATE_RESTORED",
      entityType: "PROJECT_TEMPLATE",
      entityId: updated._id.toString(),
      summary: `${archive ? "Archived" : "Restored"} project template "${updated.name}"`,
    });

    const dto = toProjectTemplateDto(updated);
    this.emitTemplateRealtime(
      workspaceId,
      dto.visibility,
      updated.createdById.toString(),
      "template:updated",
      { kind: "PROJECT", template: dto }
    );
    return dto;
  }

  async deleteProjectTemplate(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string
  ): Promise<void> {
    const existing = await templateRepository.findProjectTemplateByIdInWorkspace(
      workspaceId,
      templateId
    );
    if (!existing) {
      throw AppError.notFound("Project template not found.");
    }
    this.assertCanDeleteProjectTemplate(existing, actorId, perms);

    await templateRepository.deleteProjectTemplateById(workspaceId, templateId);

    await recordActivity({
      workspaceId,
      actorId,
      action: "PROJECT_TEMPLATE_DELETED",
      entityType: "PROJECT_TEMPLATE",
      entityId: templateId,
      summary: `Deleted project template "${existing.name}"`,
    });

    this.emitTemplateRealtime(
      workspaceId,
      existing.visibility,
      existing.createdById.toString(),
      "template:deleted",
      { kind: "PROJECT", templateId }
    );
  }

  async applyProjectTemplate(
    workspaceId: string,
    actorId: string,
    perms: TemplateActorPermissions,
    templateId: string,
    input: ApplyProjectTemplateDto
  ): Promise<ApplyProjectTemplateResultDto> {
    const templateDoc =
      await templateRepository.findProjectTemplateByIdInWorkspace(
        workspaceId,
        templateId
      );
    if (!templateDoc) {
      throw AppError.notFound("Project template not found.");
    }
    this.assertCanViewTemplate(templateDoc, actorId);
    if (templateDoc.isArchived) {
      throw AppError.badRequest(
        "Archived project templates must be restored before applying."
      );
    }

    // Strict RBAC enforcement — applying a project template never bypasses underlying module permissions
    const missingPerms: Permission[] = [];
    if (!perms.canCreateSpaces) missingPerms.push("space:create");
    if (
      input.includeFolders &&
      templateDoc.folders.length > 0 &&
      !perms.canCreateFolders
    ) {
      missingPerms.push("folder:create");
    }
    if (
      input.includeLists &&
      templateDoc.lists.length > 0 &&
      !perms.canCreateLists
    ) {
      missingPerms.push("list:create");
    }
    if (
      input.includeLists &&
      input.includeTasks &&
      templateDoc.tasks.length > 0 &&
      !perms.canCreateTasks
    ) {
      missingPerms.push("task:create");
    }
    if (
      input.includeLists &&
      input.includeTasks &&
      input.includeAssignees &&
      templateDoc.tasks.some(
        (t) =>
          t.assigneeIds.length > 0 ||
          t.subtasks.some((st) => Boolean(st.assigneeId))
      ) &&
      !perms.canAssignTasks
    ) {
      missingPerms.push("task:assign");
    }
    if (
      ((input.includeCustomStatuses && templateDoc.customStatuses.length > 0) ||
        (input.includeCustomFields && templateDoc.customFields.length > 0)) &&
      !perms.canUpdateSpaces &&
      !perms.canManageSettings
    ) {
      missingPerms.push("space:update");
    }

    if (missingPerms.length > 0) {
      throw AppError.forbidden(
        `Missing required permissions to apply this project template: ${missingPerms.join(", ")}.`
      );
    }

    const memberIds = input.isPrivate
      ? Array.from(new Set([actorId, ...(input.memberIds ?? [])]))
      : [];
    if (memberIds.length > 500) {
      throw AppError.validation("A space cannot exceed 500 members.");
    }
    await this.validateActiveWorkspaceUsers(workspaceId, memberIds);

    const activeMembers = await membershipRepository.findAllActiveInWorkspace(
      workspaceId
    );
    const activeMemberIds = new Set(
      activeMembers.map((m) => m.userId.toString())
    );

    const anchor = input.anchorDate ?? new Date();
    const spaceConfig = templateDoc.spaceConfig;
    const defaultView = input.includeViews ? spaceConfig.defaultView : "LIST";
    const enabledViews = input.includeViews
      ? Array.from(new Set([defaultView, ...(spaceConfig.enabledViews ?? [])]))
      : (["LIST"] as typeof spaceConfig.enabledViews);

    const result = await withTransaction(async (session) => {
      const spaceId = new mongoose.Types.ObjectId();

      // 1. Custom Statuses (newly created space-scoped OR fallback to workspace defaults)
      const statusIdByKey = new Map<string, string>();
      const createdStatuses: CustomStatusDto[] = [];
      let spaceStatusIds: string[];

      if (input.includeCustomStatuses && templateDoc.customStatuses.length > 0) {
        const docsToCreate = templateDoc.customStatuses.map((s, idx) => ({
          workspaceId,
          spaceId: spaceId.toString(),
          name: s.name,
          color: s.color,
          category: s.category,
          order: s.order ?? idx,
          isDefault: Boolean(s.isDefault),
        }));
        const createdStatusDocs = await customStatusRepository.createMany(
          docsToCreate,
          session
        );
        templateDoc.customStatuses.forEach((s, idx) => {
          const doc = createdStatusDocs[idx];
          if (doc) {
            statusIdByKey.set(s.key, doc._id.toString());
            createdStatuses.push(toCustomStatusDto(doc));
          }
        });
        spaceStatusIds = createdStatusDocs.map((d) => d._id.toString());
      } else {
        const existingStatuses = await customStatusRepository.findAllInWorkspace(
          workspaceId,
          session
        );
        if (existingStatuses.length === 0) {
          throw AppError.badRequest(
            "No custom statuses configured in this workspace."
          );
        }
        spaceStatusIds = existingStatuses.slice(0, 25).map((s) => s._id.toString());
      }

      // 2. Custom Fields
      const fieldIdByKey = new Map<string, string>();
      const createdCustomFields: CustomFieldDto[] = [];
      if (input.includeCustomFields && templateDoc.customFields.length > 0) {
        for (const cf of templateDoc.customFields) {
          const fieldDoc = await customFieldRepository.create(
            {
              workspaceId,
              spaceId: spaceId.toString(),
              name: cf.name,
              type: cf.type,
              description: cf.description,
              required: cf.required,
              options: cf.type === "DROPDOWN" ? cf.options : [],
            },
            session
          );
          fieldIdByKey.set(cf.key, fieldDoc._id.toString());
          createdCustomFields.push(toCustomFieldDto(fieldDoc));
        }
      }

      // 3. Create Space with generated _id matching scoped statuses/fields
      const spaceOrder = await spaceRepository.countInWorkspace(
        workspaceId,
        session
      );
      const [createdSpaceDoc] = await mongoose.models.Space.create(
        [
          {
            _id: spaceId,
            workspaceId,
            name: input.name,
            description: input.description ?? spaceConfig.description ?? "",
            color: input.color ?? spaceConfig.color ?? "#6366F1",
            icon: input.icon ?? spaceConfig.icon ?? "Layers",
            isPrivate: Boolean(input.isPrivate),
            memberIds,
            defaultView,
            enabledViews,
            statusIds: spaceStatusIds,
            order: spaceOrder,
            createdById: actorId,
          },
        ],
        { session }
      );

      // 4. Folders
      const folderIdByKey = new Map<string, string>();
      const createdFolders: FolderDto[] = [];
      if (input.includeFolders && templateDoc.folders.length > 0) {
        const sortedFolders = [...templateDoc.folders].sort(
          (a, b) => a.order - b.order
        );
        for (const [idx, folderTpl] of sortedFolders.entries()) {
          const folderDoc = await folderRepository.create(
            {
              workspaceId,
              spaceId: spaceId.toString(),
              name: folderTpl.name,
              description: folderTpl.description,
              color: folderTpl.color ?? "#6366F1",
              isCollapsed: Boolean(folderTpl.isCollapsed),
              order: folderTpl.order ?? idx,
              createdById: actorId,
            },
            session
          );
          folderIdByKey.set(folderTpl.key, folderDoc._id.toString());
          createdFolders.push(toFolderDto(folderDoc));
        }
      }

      // 5. Lists
      const listIdByKey = new Map<string, string>();
      const listStatusIdsByKey = new Map<string, string[]>();
      const createdLists: ListDto[] = [];
      if (input.includeLists && templateDoc.lists.length > 0) {
        const sortedLists = [...templateDoc.lists].sort(
          (a, b) => a.order - b.order
        );
        for (const [idx, listTpl] of sortedLists.entries()) {
          const resolvedFolderId =
            input.includeFolders && listTpl.folderKey
              ? (folderIdByKey.get(listTpl.folderKey) ?? null)
              : null;

          const mappedStatusIds = listTpl.statusKeys
            .map((k) => statusIdByKey.get(k))
            .filter((id): id is string => Boolean(id));
          const listStatusIds =
            mappedStatusIds.length > 0 ? mappedStatusIds : spaceStatusIds;

          const listDefaultView = input.includeViews
            ? listTpl.defaultView
            : "LIST";
          const listEnabledViews = input.includeViews
            ? Array.from(
                new Set([listDefaultView, ...(listTpl.enabledViews ?? [])])
              )
            : (["LIST"] as typeof listTpl.enabledViews);

          const listDoc = await listRepository.create(
            {
              workspaceId,
              spaceId: spaceId.toString(),
              folderId: resolvedFolderId,
              name: listTpl.name,
              description: listTpl.description,
              color: listTpl.color ?? input.color ?? spaceConfig.color,
              defaultView: listDefaultView,
              enabledViews: listEnabledViews,
              statusIds: listStatusIds,
              order: listTpl.order ?? idx,
              createdById: actorId,
            },
            session
          );
          listIdByKey.set(listTpl.key, listDoc._id.toString());
          listStatusIdsByKey.set(listTpl.key, listStatusIds);
          createdLists.push(toListDto(listDoc));
        }
      }

      // 6. Tasks + Nested Subtasks + Dependencies
      const taskIdByKey = new Map<string, string>();
      let tasksCreatedCount = 0;
      let subtasksCreatedCount = 0;
      let dependenciesCreatedCount = 0;

      if (
        input.includeLists &&
        input.includeTasks &&
        templateDoc.tasks.length > 0
      ) {
        const sortedTasks = [...templateDoc.tasks].sort(
          (a, b) => a.order - b.order
        );
        const listCounts = new Map<string, number>();

        for (const taskTpl of sortedTasks) {
          const newListId = listIdByKey.get(taskTpl.listKey);
          if (!newListId) continue;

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

          const listStatuses =
            listStatusIdsByKey.get(taskTpl.listKey) ?? spaceStatusIds;
          const statusId =
            (taskTpl.statusKey ? statusIdByKey.get(taskTpl.statusKey) : undefined) ??
            listStatuses[0];

          const mappedCustomFieldValues: ITaskCustomFieldValue[] =
            input.includeCustomFields
              ? taskTpl.customFieldValues
                  .map((cfv) => {
                    const newFieldId = fieldIdByKey.get(cfv.fieldKey);
                    return newFieldId
                      ? {
                          fieldId: new mongoose.Types.ObjectId(newFieldId),
                          value: cfv.value ?? null,
                        }
                      : null;
                  })
                  .filter(
                    (v): v is ITaskCustomFieldValue => v !== null
                  )
              : [];

          const assignees = input.includeAssignees
            ? taskTpl.assigneeIds
                .map((id) => id.toString())
                .filter((id) => activeMemberIds.has(id))
            : [];

          const createdList = createdLists.find((l) => l.id === newListId);
          const taskDoc = await taskRepository.create(
            {
              key,
              workspaceId,
              spaceId: spaceId.toString(),
              folderId: createdList?.folderId ?? null,
              listId: newListId,
              title: taskTpl.title,
              description: taskTpl.description,
              statusId,
              priority: taskTpl.priority,
              assigneeIds: assignees,
              watcherIds: [],
              reporterId: actorId,
              tags: [...taskTpl.tags],
              startDate: addOffsetDays(anchor, taskTpl.startOffsetDays),
              dueDate: addOffsetDays(anchor, taskTpl.dueOffsetDays),
              estimatedMinutes: taskTpl.estimatedMinutes ?? undefined,
              storyPoints: taskTpl.storyPoints ?? undefined,
              customFieldValues: mappedCustomFieldValues,
              checklists: input.includeChecklists
                ? taskTpl.checklistItems.map((cl, idx) => ({
                    id: crypto.randomUUID(),
                    title: cl.title,
                    completed: false,
                    order: cl.order ?? idx,
                  }))
                : [],
              order: taskTpl.order,
            },
            session
          );

          tasksCreatedCount += 1;
          taskIdByKey.set(taskTpl.key, taskDoc._id.toString());

          listCounts.set(newListId, (listCounts.get(newListId) ?? 0) + 1);

          // Subtasks for this task
          if (input.includeSubtasks && taskTpl.subtasks.length > 0) {
            const sortedSubs = sortSubtasksTopologically(taskTpl.subtasks);
            const subIdByKey = new Map<string, mongoose.Types.ObjectId>();
            for (const [sIdx, st] of sortedSubs.entries()) {
              const parentSubId = st.parentKey
                ? (subIdByKey.get(st.parentKey) ?? null)
                : null;
              const stAssignee =
                input.includeAssignees &&
                st.assigneeId &&
                activeMemberIds.has(st.assigneeId.toString())
                  ? st.assigneeId
                  : null;
              const [subDoc] = await SubtaskModel.create(
                [
                  {
                    workspaceId,
                    taskId: taskDoc._id,
                    parentSubtaskId: parentSubId,
                    title: st.title,
                    completed: false,
                    assigneeId: stAssignee,
                    dueDate: addOffsetDays(anchor, st.dueOffsetDays) ?? null,
                    order: st.order ?? sIdx,
                  },
                ],
                { session }
              );
              subIdByKey.set(st.key, subDoc._id);
              subtasksCreatedCount += 1;
            }
          }
        }

        // Increment taskCount per list cleanly
        for (const [lId, count] of listCounts.entries()) {
          await taskRepository.incrementListTaskCount(
            workspaceId,
            lId,
            count,
            session
          );
        }

        // Dependencies remapped via taskIdByKey + cycle guarded
        if (input.includeDependencies) {
          const edges: Array<{ taskId: string; dependsOnTaskId: string }> = [];
          const depDocsToInsert: Array<{
            workspaceId: string;
            taskId: string;
            dependsOnTaskId: string;
            type: "BLOCKS";
            createdById: string;
          }> = [];

          for (const taskTpl of sortedTasks) {
            const newTaskId = taskIdByKey.get(taskTpl.key);
            if (!newTaskId) continue;

            for (const depKey of taskTpl.dependsOnTaskKeys) {
              const newDepTaskId = taskIdByKey.get(depKey);
              if (!newDepTaskId) continue;
              if (wouldCreateDependencyCycle(edges, newTaskId, newDepTaskId)) {
                continue;
              }
              edges.push({ taskId: newTaskId, dependsOnTaskId: newDepTaskId });
              depDocsToInsert.push({
                workspaceId,
                taskId: newTaskId,
                dependsOnTaskId: newDepTaskId,
                type: "BLOCKS",
                createdById: actorId,
              });
            }
          }

          if (depDocsToInsert.length > 0) {
            await TaskDependencyModel.create(depDocsToInsert, {
              session,
              ordered: true,
            });
            dependenciesCreatedCount = depDocsToInsert.length;
          }
        }
      }

      await templateRepository.updateProjectTemplateById(
        workspaceId,
        templateId,
        { $inc: { usageCount: 1 } },
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "PROJECT_CREATED_FROM_TEMPLATE",
        entityType: "SPACE",
        entityId: spaceId.toString(),
        summary: `Created space "${input.name}" from project template "${templateDoc.name}"`,
        metadata: {
          templateId,
          tasksCreatedCount,
          subtasksCreatedCount,
          dependenciesCreatedCount,
        },
        session,
      });

      return {
        spaceDoc: createdSpaceDoc,
        statuses: createdStatuses,
        customFields: createdCustomFields,
        folders: createdFolders,
        lists: createdLists.map((l) => ({
          ...l,
          taskCount:
            templateDoc.tasks.filter((t) => listIdByKey.get(t.listKey) === l.id)
              .length,
        })),
        tasksCreatedCount,
        subtasksCreatedCount,
        dependenciesCreatedCount,
      };
    });

    await invalidateWorkspaceCache(workspaceId);
    const spaceDto = toSpaceDto(result.spaceDoc);

    await this.emitSpaceRealtime(
      workspaceId,
      result.spaceDoc,
      "space:created",
      spaceDto
    );

    return {
      space: spaceDto,
      statuses: result.statuses,
      customFields: result.customFields,
      folders: result.folders,
      lists: result.lists,
      tasksCreatedCount: result.tasksCreatedCount,
      subtasksCreatedCount: result.subtasksCreatedCount,
      dependenciesCreatedCount: result.dependenciesCreatedCount,
    };
  }
}

export { canAccessSpace };
export const templateService = new TemplateService();
