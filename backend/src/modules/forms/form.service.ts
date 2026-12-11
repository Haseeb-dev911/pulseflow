import crypto from "node:crypto";
import type { ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import { AppError, ErrorCode, type ErrorDetail } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { customStatusRepository } from "../custom-statuses/custom-status.repository.js";
import { listRepository } from "../lists/list.repository.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../spaces/space.service.js";
import {
  TASK_PRIORITIES,
  toTaskDto,
  type TaskDto,
  type TaskPriority,
} from "../tasks/task.model.js";
import { taskRepository } from "../tasks/task.repository.js";
import {
  toFormSubmissionDto,
  type FormSubmissionDto,
  type IFormSubmissionAnswer,
} from "./form-submission.model.js";
import {
  toFormDto,
  type FormDto,
  type IFormField,
} from "./form.model.js";
import { formRepository } from "./form.repository.js";
import type {
  CreateFormDto,
  FormFieldInputDto,
  ListFormSubmissionsQueryDto,
  ListFormsQueryDto,
  SubmitFormDto,
  UpdateFormDto,
} from "./form.validation.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class FormService {
  private buildFields(fields: readonly FormFieldInputDto[]): IFormField[] {
    return fields.map((field) => ({
      id: field.id ?? `fld-${crypto.randomUUID()}`,
      label: field.label,
      type: field.type,
      required: field.required ?? false,
      ...(field.placeholder !== undefined
        ? { placeholder: field.placeholder }
        : {}),
      ...(field.options !== undefined ? { options: field.options } : {}),
      ...(field.mapsToTaskProperty !== undefined
        ? { mapsToTaskProperty: field.mapsToTaskProperty }
        : {}),
    }));
  }

  private async validateSpaceAndTargetList(
    workspaceId: string,
    spaceId: string,
    targetListId: string,
    actorId: string,
    canManageWorkspace: boolean
  ): Promise<void> {
    await assertSpaceAccess(workspaceId, spaceId, actorId, canManageWorkspace);

    const list = await listRepository.findByIdInWorkspace(
      workspaceId,
      targetListId
    );
    if (!list) {
      throw AppError.badRequest(
        "Referenced targetListId does not belong to this workspace.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    if (list.spaceId.toString() !== spaceId) {
      throw AppError.badRequest(
        "Target list does not belong to the specified spaceId.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }
  }

  private async resolveDefaultStatusId(
    workspaceId: string,
    listStatusIds: readonly { toString(): string }[],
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

  async listForms(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    query: ListFormsQueryDto
  ): Promise<FormDto[]> {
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

    const forms = await formRepository.findVisibleInWorkspace(
      workspaceId,
      visibleSpaceIds,
      {
        spaceId: query.spaceId,
        isActive: query.isActive,
      }
    );

    return forms.map((form) => toFormDto(form));
  }

  async createForm(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    input: CreateFormDto
  ): Promise<FormDto> {
    await this.validateSpaceAndTargetList(
      workspaceId,
      input.spaceId,
      input.targetListId,
      actorId,
      canManageWorkspace
    );

    const fields = this.buildFields(input.fields ?? []);

    const created = await formRepository.create({
      workspaceId,
      spaceId: input.spaceId,
      targetListId: input.targetListId,
      title: input.title,
      description: input.description ?? "",
      isActive: input.isActive ?? true,
      fields,
      createdById: actorId,
    });

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "FORM_CREATED",
      entityType: "FORM",
      entityId: created._id.toString(),
      summary: `Created form "${created.title}"`,
    });

    return toFormDto(created);
  }

  async updateForm(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    formId: string,
    input: UpdateFormDto
  ): Promise<FormDto> {
    const existing = await formRepository.findByIdInWorkspace(
      workspaceId,
      formId
    );
    if (!existing) {
      throw AppError.notFound("Form not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    const nextSpaceId = input.spaceId ?? existing.spaceId.toString();
    const nextTargetListId =
      input.targetListId ?? existing.targetListId.toString();

    if (input.spaceId !== undefined || input.targetListId !== undefined) {
      await this.validateSpaceAndTargetList(
        workspaceId,
        nextSpaceId,
        nextTargetListId,
        actorId,
        canManageWorkspace
      );
    }

    const setFields: Record<string, unknown> = {};
    if (input.spaceId !== undefined) setFields.spaceId = input.spaceId;
    if (input.targetListId !== undefined) {
      setFields.targetListId = input.targetListId;
    }
    if (input.title !== undefined) setFields.title = input.title;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.isActive !== undefined) setFields.isActive = input.isActive;
    if (input.fields !== undefined) {
      setFields.fields = this.buildFields(input.fields);
    }

    const updated = await formRepository.updateByIdInWorkspace(
      workspaceId,
      formId,
      { $set: setFields }
    );
    if (!updated) {
      throw AppError.notFound("Form not found.");
    }

    await invalidateWorkspaceCache(workspaceId);
    await recordActivity({
      workspaceId,
      actorId,
      action: "FORM_UPDATED",
      entityType: "FORM",
      entityId: updated._id.toString(),
      summary: `Updated form "${updated.title}"`,
    });

    return toFormDto(updated);
  }

  async deleteForm(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    formId: string
  ): Promise<void> {
    const existing = await formRepository.findByIdInWorkspace(
      workspaceId,
      formId
    );
    if (!existing) {
      throw AppError.notFound("Form not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      existing.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    await withTransaction(async (session) => {
      const deleted = await formRepository.deleteByIdInWorkspace(
        workspaceId,
        formId,
        session
      );
      if (!deleted) {
        throw AppError.notFound("Form not found.");
      }

      await formRepository.deleteSubmissionsByFormId(
        workspaceId,
        formId,
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "FORM_DELETED",
        entityType: "FORM",
        entityId: deleted._id.toString(),
        summary: `Deleted form "${deleted.title}"`,
        session,
      });
    });

    await invalidateWorkspaceCache(workspaceId);
  }

  async listSubmissions(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    formId: string,
    query: ListFormSubmissionsQueryDto
  ): Promise<{ items: FormSubmissionDto[]; meta: PaginationMeta }> {
    const form = await formRepository.findByIdInWorkspace(workspaceId, formId);
    if (!form) {
      throw AppError.notFound("Form not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      form.spaceId.toString(),
      userId,
      canManageWorkspace
    );

    const pagination = parsePagination(
      { page: query.page, limit: query.limit },
      20,
      100
    );

    const { items, total } = await formRepository.listSubmissionsPaginated(
      workspaceId,
      formId,
      { skip: pagination.skip, limit: pagination.limit }
    );

    return {
      items: items.map((doc) => toFormSubmissionDto(doc)),
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async submitForm(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    formId: string,
    input: SubmitFormDto
  ): Promise<{ submission: FormSubmissionDto; task: TaskDto }> {
    const form = await formRepository.findByIdInWorkspace(workspaceId, formId);
    if (!form) {
      throw AppError.notFound("Form not found.");
    }

    await assertSpaceAccess(
      workspaceId,
      form.spaceId.toString(),
      actorId,
      canManageWorkspace
    );

    if (!form.isActive) {
      throw AppError.badRequest(
        "This form is inactive and no longer accepting submissions."
      );
    }

    const answerByFieldId = new Map<string, unknown>();
    if (Array.isArray(input.answers)) {
      for (const item of input.answers) {
        answerByFieldId.set(item.fieldId, item.value);
      }
    } else {
      for (const [fieldId, val] of Object.entries(input.answers)) {
        answerByFieldId.set(fieldId, val);
      }
    }

    const validationErrors: ErrorDetail[] = [];
    const normalizedAnswers: IFormSubmissionAnswer[] = [];

    let mappedTitle: string | undefined;
    let mappedDescription: string | undefined;
    let mappedPriority: TaskPriority = "NORMAL";
    let mappedDueDate: Date | undefined;
    const mappedTags: string[] = [];

    for (const field of form.fields) {
      const rawValue = answerByFieldId.get(field.id);
      const isMissing =
        rawValue === undefined ||
        rawValue === null ||
        (typeof rawValue === "string" && rawValue.trim() === "") ||
        (Array.isArray(rawValue) && rawValue.length === 0);

      if (field.required) {
        if (isMissing || (field.type === "CHECKBOX" && rawValue !== true)) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} is required.`,
          });
          continue;
        }
      }

      if (isMissing) {
        continue;
      }

      if (field.type === "EMAIL") {
        if (typeof rawValue !== "string" || !EMAIL_REGEX.test(rawValue.trim())) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid email address.`,
          });
          continue;
        }
      } else if (field.type === "DATE") {
        const parsed = new Date(String(rawValue));
        if (Number.isNaN(parsed.getTime())) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid date.`,
          });
          continue;
        }
      } else if (
        field.type === "SELECT" &&
        field.options &&
        field.options.length > 0
      ) {
        if (!field.options.includes(String(rawValue))) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be one of the allowed options.`,
          });
          continue;
        }
      } else if (field.type === "PRIORITY") {
        const upper = String(rawValue).trim().toUpperCase();
        if (!TASK_PRIORITIES.includes(upper as TaskPriority)) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid priority (URGENT, HIGH, NORMAL, LOW).`,
          });
          continue;
        }
      }

      normalizedAnswers.push({
        fieldId: field.id,
        label: field.label,
        value: rawValue,
      });

      switch (field.mapsToTaskProperty) {
        case "title": {
          const text = String(rawValue).trim();
          if (text) mappedTitle = text.slice(0, 200);
          break;
        }
        case "description": {
          const text = String(rawValue).trim();
          if (text) mappedDescription = text.slice(0, 20000);
          break;
        }
        case "priority": {
          const upper = String(rawValue).trim().toUpperCase();
          if (TASK_PRIORITIES.includes(upper as TaskPriority)) {
            mappedPriority = upper as TaskPriority;
          }
          break;
        }
        case "dueDate": {
          const parsed = new Date(String(rawValue));
          if (!Number.isNaN(parsed.getTime())) {
            mappedDueDate = parsed;
          }
          break;
        }
        case "tags": {
          if (Array.isArray(rawValue)) {
            for (const item of rawValue) {
              const tag = String(item).trim();
              if (tag) mappedTags.push(tag.slice(0, 50));
            }
          } else {
            for (const part of String(rawValue).split(",")) {
              const tag = part.trim();
              if (tag) mappedTags.push(tag.slice(0, 50));
            }
          }
          break;
        }
        default:
          break;
      }
    }

    if (validationErrors.length > 0) {
      throw AppError.validation("Form validation failed.", validationErrors);
    }

    const taskTitle = mappedTitle ?? form.title;
    const taskDescription = mappedDescription ?? "";
    const dedupedTags = Array.from(new Set(mappedTags)).slice(0, 25);

    const result = await withTransaction(async (session) => {
      const targetList = await listRepository.findByIdInWorkspace(
        workspaceId,
        form.targetListId.toString(),
        session
      );
      if (!targetList) {
        throw AppError.badRequest(
          "Target list for this form no longer exists.",
          ErrorCode.CROSS_TENANT_REFERENCE
        );
      }

      const statusId = await this.resolveDefaultStatusId(
        workspaceId,
        targetList.statusIds,
        session
      );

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
        targetList._id.toString(),
        session
      );

      const task = await taskRepository.create(
        {
          key,
          workspaceId,
          spaceId: targetList.spaceId.toString(),
          folderId: targetList.folderId ? targetList.folderId.toString() : null,
          listId: targetList._id.toString(),
          title: taskTitle,
          description: taskDescription,
          statusId,
          priority: mappedPriority,
          assigneeIds: [],
          reporterId: actorId,
          tags: dedupedTags,
          dueDate: mappedDueDate,
          customFieldValues: [],
          order,
        },
        session
      );

      await taskRepository.incrementListTaskCount(
        workspaceId,
        targetList._id.toString(),
        1,
        session
      );

      const submission = await formRepository.createSubmission(
        {
          workspaceId,
          formId: form._id.toString(),
          submittedById: actorId,
          answers: normalizedAnswers,
          createdTaskId: task._id.toString(),
        },
        session
      );

      await formRepository.updateByIdInWorkspace(
        workspaceId,
        form._id.toString(),
        { $inc: { submissionCount: 1 } },
        session
      );

      await recordActivity({
        workspaceId,
        actorId,
        action: "FORM_SUBMITTED",
        entityType: "FORM",
        entityId: form._id.toString(),
        summary: `Submitted form "${form.title}" (created ${task.key})`,
        metadata: {
          submissionId: submission._id.toString(),
          taskId: task._id.toString(),
          taskKey: task.key,
        },
        session,
      });

      return {
        submission: toFormSubmissionDto(submission),
        task: toTaskDto(task, { subtasks: [], dependencyTaskIds: [] }),
      };
    });

    await invalidateWorkspaceCache(workspaceId);
    return result;
  }
}

export const formService = new FormService();
