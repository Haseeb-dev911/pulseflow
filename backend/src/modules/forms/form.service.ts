import crypto from "node:crypto";
import path from "node:path";
import mongoose, { type ClientSession } from "mongoose";
import { invalidateWorkspaceCache } from "../../infrastructure/cache/index.js";
import {
  emitToWorkspace,
  getSocketServer,
} from "../../infrastructure/socket/socket.server.js";
import { getStorageProvider } from "../../infrastructure/storage/index.js";
import { AppError, ErrorCode, type ErrorDetail } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
import { buildPaginationMeta, parsePagination } from "../../shared/utils/pagination.js";
import { generateInitials } from "../../shared/utils/slug.js";
import { withTransaction } from "../../shared/utils/transaction.js";
import { recordActivity } from "../activity-logs/activity-log.service.js";
import { domainEventBus } from "../automations/events/domain-event-bus.js";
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
  type FormSubmissionSource,
  type IFormSubmissionAnswer,
} from "./form-submission.model.js";
import {
  toFormUploadDto,
  type FormUploadDocument,
  type FormUploadDto,
} from "./form-upload.model.js";
import {
  toFormDto,
  toPublicFormDto,
  type FormDocument,
  type FormDto,
  type IFormField,
  type PublicFormDto,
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
const PHONE_REGEX = /^[+0-9()\s.-]{6,24}$/;

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "form"}-${suffix}`;
}

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "upload");
  const cleaned = base.replace(/[\r\n\0/\\"]+/g, "_").trim();
  return (cleaned || "upload").slice(0, 255);
}

function escapeCsvCell(value: unknown): string {
  const raw =
    typeof value === "object" && value !== null
      ? JSON.stringify(value)
      : String(value ?? "");
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export class FormService {
  private buildFields(fields: readonly FormFieldInputDto[]): IFormField[] {
    return fields.map((field) => ({
      id: field.id ?? `fld-${crypto.randomUUID()}`,
      label: field.label,
      ...(field.description !== undefined
        ? { description: field.description }
        : {}),
      type: field.type,
      required: field.required ?? false,
      ...(field.placeholder !== undefined
        ? { placeholder: field.placeholder }
        : {}),
      ...(field.options !== undefined ? { options: field.options } : {}),
      ...(field.validation !== undefined
        ? { validation: field.validation }
        : {}),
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
      throw AppError.badRequest("No default status found for target list.");
    }
    return workspaceStatuses[0]._id.toString();
  }

  private emitFormRealtime(
    form: FormDto,
    event: "form:created" | "form:updated" | "form:deleted"
  ): void {
    const io = getSocketServer();
    if (!io) return;
    emitToWorkspace(form.workspaceId, event, { form });
  }

  private async validateAndNormalizeSubmission(
    form: FormDocument,
    input: SubmitFormDto
  ): Promise<{
    normalizedAnswers: IFormSubmissionAnswer[];
    taskTitle: string;
    taskDescription: string;
    mappedPriority: TaskPriority;
    mappedDueDate: Date | undefined;
    dedupedTags: string[];
    submitterEmail?: string;
  }> {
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
    let inferredEmail = input.submitterEmail;

    for (const field of form.fields) {
      const rawValue = answerByFieldId.get(field.id);
      const isMissing =
        rawValue === undefined ||
        rawValue === null ||
        (typeof rawValue === "string" && rawValue.trim() === "") ||
        (Array.isArray(rawValue) && rawValue.length === 0);

      if (field.required) {
        if (
          isMissing ||
          ((field.type === "CHECKBOX" || field.type === "YES_NO") &&
            rawValue !== true &&
            rawValue !== "true" &&
            rawValue !== "Yes" &&
            rawValue !== false)
        ) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} is required.`,
          });
          continue;
        }
        if (field.type === "CHECKBOX" && rawValue !== true) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} is required.`,
          });
          continue;
        }
      }

      if (isMissing) continue;

      let storedValue: unknown = rawValue;

      if (field.type === "EMAIL") {
        if (typeof rawValue !== "string" || !EMAIL_REGEX.test(rawValue.trim())) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid email address.`,
          });
          continue;
        }
        storedValue = rawValue.trim();
        if (!inferredEmail) inferredEmail = storedValue as string;
      } else if (field.type === "URL") {
        try {
          const parsedUrl = new URL(String(rawValue).trim());
          if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            throw new Error("Protocol");
          }
          storedValue = parsedUrl.toString();
        } catch {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid http(s) URL.`,
          });
          continue;
        }
      } else if (field.type === "PHONE") {
        const phoneStr = String(rawValue).trim();
        if (!PHONE_REGEX.test(phoneStr)) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid phone number.`,
          });
          continue;
        }
        storedValue = phoneStr;
      } else if (field.type === "NUMBER") {
        const num = Number(rawValue);
        if (!Number.isFinite(num)) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid number.`,
          });
          continue;
        }
        if (
          field.validation?.min !== undefined &&
          num < field.validation.min
        ) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be at least ${field.validation.min}.`,
          });
          continue;
        }
        if (
          field.validation?.max !== undefined &&
          num > field.validation.max
        ) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} cannot exceed ${field.validation.max}.`,
          });
          continue;
        }
        storedValue = num;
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
        (field.type === "SELECT" ||
          field.type === "DROPDOWN" ||
          field.type === "RADIO") &&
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
      } else if (field.type === "MULTI_SELECT") {
        const selections = Array.isArray(rawValue)
          ? rawValue.map(String)
          : String(rawValue)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
        if (field.options && field.options.length > 0) {
          const invalid = selections.some((s) => !field.options!.includes(s));
          if (invalid) {
            validationErrors.push({
              field: field.id,
              message: `${field.label} contains an invalid selection.`,
            });
            continue;
          }
        }
        storedValue = selections;
      } else if (field.type === "PRIORITY") {
        const upper = String(rawValue).trim().toUpperCase();
        if (!TASK_PRIORITIES.includes(upper as TaskPriority)) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be a valid priority (URGENT, HIGH, NORMAL, LOW).`,
          });
          continue;
        }
      } else if (field.type === "FILE_UPLOAD") {
        const uploadId =
          typeof rawValue === "object" &&
          rawValue !== null &&
          typeof (rawValue as { uploadId?: unknown }).uploadId === "string"
            ? (rawValue as { uploadId: string }).uploadId
            : typeof rawValue === "string"
              ? rawValue
              : "";
        if (!mongoose.Types.ObjectId.isValid(uploadId)) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} requires a valid uploaded file reference.`,
          });
          continue;
        }
        const uploadRecord = await formRepository.findUploadById(
          form.workspaceId.toString(),
          form._id.toString(),
          uploadId
        );
        if (!uploadRecord) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} uploaded file could not be verified.`,
          });
          continue;
        }
        storedValue = {
          uploadId: uploadRecord._id.toString(),
          name: uploadRecord.name,
          mimeType: uploadRecord.mimeType,
          sizeBytes: uploadRecord.sizeBytes,
          url: uploadRecord.url,
        };
      }

      if (
        (field.type === "SHORT_TEXT" || field.type === "LONG_TEXT") &&
        typeof storedValue === "string"
      ) {
        if (
          field.validation?.minLength !== undefined &&
          storedValue.trim().length < field.validation.minLength
        ) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} must be at least ${field.validation.minLength} characters.`,
          });
          continue;
        }
        if (
          field.validation?.maxLength !== undefined &&
          storedValue.trim().length > field.validation.maxLength
        ) {
          validationErrors.push({
            field: field.id,
            message: `${field.label} cannot exceed ${field.validation.maxLength} characters.`,
          });
          continue;
        }
        if (field.validation?.pattern) {
          try {
            const re = new RegExp(field.validation.pattern);
            if (!re.test(storedValue)) {
              validationErrors.push({
                field: field.id,
                message: `${field.label} does not match required format.`,
              });
              continue;
            }
          } catch {
            // Ignore malformed regex defined by admin
          }
        }
      }

      normalizedAnswers.push({
        fieldId: field.id,
        label: field.label,
        value: storedValue,
      });

      switch (field.mapsToTaskProperty) {
        case "title": {
          const text = String(storedValue).trim();
          if (text) mappedTitle = text.slice(0, 200);
          break;
        }
        case "description": {
          const text = String(storedValue).trim();
          if (text) mappedDescription = text.slice(0, 20000);
          break;
        }
        case "priority": {
          const upper = String(storedValue).trim().toUpperCase();
          if (TASK_PRIORITIES.includes(upper as TaskPriority)) {
            mappedPriority = upper as TaskPriority;
          }
          break;
        }
        case "dueDate": {
          const parsed = new Date(String(storedValue));
          if (!Number.isNaN(parsed.getTime())) {
            mappedDueDate = parsed;
          }
          break;
        }
        case "tags": {
          if (Array.isArray(storedValue)) {
            for (const item of storedValue) {
              const tag = String(item).trim();
              if (tag) mappedTags.push(tag.slice(0, 50));
            }
          } else {
            for (const part of String(storedValue).split(",")) {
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

    const fallbackSummary = normalizedAnswers
      .map((a) => `${a.label}: ${typeof a.value === "object" ? JSON.stringify(a.value) : String(a.value)}`)
      .join("\n");

    return {
      normalizedAnswers,
      taskTitle: mappedTitle ?? form.title,
      taskDescription: mappedDescription ?? fallbackSummary.slice(0, 20000),
      mappedPriority,
      mappedDueDate,
      dedupedTags: Array.from(new Set(mappedTags)).slice(0, 25),
      submitterEmail: inferredEmail,
    };
  }

  private async createTaskForFormSubmission(params: {
    workspaceId: string;
    targetListId: string;
    actorId: string;
    title: string;
    description: string;
    priority: TaskPriority;
    dueDate?: Date;
    tags: string[];
    session?: ClientSession;
  }): Promise<TaskDto> {
    const targetList = await listRepository.findByIdInWorkspace(
      params.workspaceId,
      params.targetListId,
      params.session
    );
    if (!targetList) {
      throw AppError.badRequest(
        "Target list for this form no longer exists.",
        ErrorCode.CROSS_TENANT_REFERENCE
      );
    }

    const statusId = await this.resolveDefaultStatusId(
      params.workspaceId,
      targetList.statusIds,
      params.session
    );

    const workspace = await taskRepository.incrementWorkspaceTaskSeq(
      params.workspaceId,
      params.session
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
      params.workspaceId,
      targetList._id.toString(),
      params.session
    );

    const task = await taskRepository.create(
      {
        key,
        workspaceId: params.workspaceId,
        spaceId: targetList.spaceId.toString(),
        folderId: targetList.folderId ? targetList.folderId.toString() : null,
        listId: targetList._id.toString(),
        title: params.title,
        description: params.description,
        statusId,
        priority: params.priority,
        assigneeIds: [],
        reporterId: params.actorId,
        tags: params.tags,
        dueDate: params.dueDate,
        customFieldValues: [],
        order,
      },
      params.session
    );

    await taskRepository.incrementListTaskCount(
      params.workspaceId,
      targetList._id.toString(),
      1,
      params.session
    );

    return toTaskDto(task, { subtasks: [], dependencyTaskIds: [] });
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
        isArchived: query.isArchived,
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

    const publicSlug = input.publicSlug ?? slugifyTitle(input.title);
    if (await formRepository.existsSlug(publicSlug)) {
      throw AppError.conflict(
        "A form with this public URL slug already exists."
      );
    }

    const created = await formRepository.create({
      workspaceId,
      spaceId: input.spaceId,
      targetListId: input.targetListId,
      title: input.title,
      description: input.description ?? "",
      publicSlug,
      isActive: input.isActive ?? true,
      isPublished: input.isPublished ?? false,
      isArchived: false,
      autoCreateTask: input.autoCreateTask ?? true,
      confirmationMessage:
        input.confirmationMessage ??
        "Thank you! Your submission has been received.",
      accentColor: input.accentColor ?? "#6366f1",
      fields: this.buildFields(input.fields ?? []),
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

    const dto = toFormDto(created);
    this.emitFormRealtime(dto, "form:created");
    return dto;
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
    const nextListId = input.targetListId ?? existing.targetListId.toString();

    if (input.spaceId !== undefined || input.targetListId !== undefined) {
      await this.validateSpaceAndTargetList(
        workspaceId,
        nextSpaceId,
        nextListId,
        actorId,
        canManageWorkspace
      );
    }

    if (input.publicSlug && input.publicSlug !== existing.publicSlug) {
      if (await formRepository.existsSlug(input.publicSlug, formId)) {
        throw AppError.conflict(
          "A form with this public URL slug already exists."
        );
      }
    }

    const setFields: Record<string, unknown> = {};
    if (input.spaceId !== undefined) setFields.spaceId = input.spaceId;
    if (input.targetListId !== undefined) {
      setFields.targetListId = input.targetListId;
    }
    if (input.title !== undefined) setFields.title = input.title;
    if (input.description !== undefined) setFields.description = input.description;
    if (input.publicSlug !== undefined) setFields.publicSlug = input.publicSlug;
    if (input.isActive !== undefined) setFields.isActive = input.isActive;
    if (input.isPublished !== undefined) setFields.isPublished = input.isPublished;
    if (input.isArchived !== undefined) setFields.isArchived = input.isArchived;
    if (input.autoCreateTask !== undefined) {
      setFields.autoCreateTask = input.autoCreateTask;
    }
    if (input.confirmationMessage !== undefined) {
      setFields.confirmationMessage = input.confirmationMessage;
    }
    if (input.accentColor !== undefined) setFields.accentColor = input.accentColor;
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

    const dto = toFormDto(updated);
    this.emitFormRealtime(dto, "form:updated");
    return dto;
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

    const uploads = await formRepository.findUploadsByForm(workspaceId, formId);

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

    const storage = getStorageProvider();
    await Promise.allSettled(
      uploads.map((u) => storage.delete(u.storageKey))
    );

    await invalidateWorkspaceCache(workspaceId);
    this.emitFormRealtime(toFormDto(existing), "form:deleted");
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
      { skip: pagination.skip, limit: pagination.limit },
      { search: query.search, hasTask: query.hasTask }
    );

    return {
      items: items.map((doc) => toFormSubmissionDto(doc)),
      meta: buildPaginationMeta(pagination.page, pagination.limit, total),
    };
  }

  async exportSubmissionsCsv(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    formId: string
  ): Promise<{ filename: string; csv: string }> {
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

    const submissions = await formRepository.listAllSubmissionsForExport(
      workspaceId,
      formId
    );
    const headers = [
      "Submission ID",
      "Submitted At",
      "Source",
      "Submitter Name",
      "Submitter Email",
      "Created Task ID",
      ...form.fields.map((f) => f.label),
    ];

    const rows = submissions.map((sub) => {
      const answerMap = new Map(
        sub.answers.map((a) => [a.fieldId, a.value])
      );
      return [
        sub._id.toString(),
        sub.createdAt.toISOString(),
        sub.source ?? "WORKSPACE",
        sub.submitterName ?? "",
        sub.submitterEmail ?? "",
        sub.createdTaskId?.toString() ?? "",
        ...form.fields.map((f) => answerMap.get(f.id) ?? ""),
      ].map(escapeCsvCell);
    });

    const csv = [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    return {
      filename: `${form.publicSlug || form._id.toString()}-submissions.csv`,
      csv,
    };
  }

  private async executeSubmission(params: {
    form: FormDocument;
    actorId: string;
    submittedById: string | null;
    source: FormSubmissionSource;
    input: SubmitFormDto;
  }): Promise<{ submission: FormSubmissionDto; task: TaskDto | null }> {
    const workspaceId = params.form.workspaceId.toString();
    const formId = params.form._id.toString();

    const parsed = await this.validateAndNormalizeSubmission(
      params.form,
      params.input
    );

    const shouldCreateTask = params.form.autoCreateTask ?? true;

    const result = await withTransaction(async (session) => {
      let createdTask: TaskDto | null = null;
      if (shouldCreateTask) {
        createdTask = await this.createTaskForFormSubmission({
          workspaceId,
          targetListId: params.form.targetListId.toString(),
          actorId: params.actorId,
          title: parsed.taskTitle,
          description: parsed.taskDescription,
          priority: parsed.mappedPriority,
          dueDate: parsed.mappedDueDate,
          tags: parsed.dedupedTags,
          session,
        });
      }

      const submission = await formRepository.createSubmission(
        {
          workspaceId,
          formId,
          submittedById: params.submittedById,
          submitterName: params.input.submitterName,
          submitterEmail: parsed.submitterEmail,
          source: params.source,
          answers: parsed.normalizedAnswers,
          createdTaskId: createdTask?.id ?? null,
        },
        session
      );

      await formRepository.updateByIdInWorkspace(
        workspaceId,
        formId,
        { $inc: { submissionCount: 1 } },
        session
      );

      await recordActivity({
        workspaceId,
        actorId: params.actorId,
        action: "FORM_SUBMITTED",
        entityType: "FORM",
        entityId: formId,
        summary: createdTask
          ? `Submitted form "${params.form.title}" (created ${createdTask.key})`
          : `Received submission for form "${params.form.title}"`,
        metadata: {
          submissionId: submission._id.toString(),
          ...(createdTask
            ? { taskId: createdTask.id, taskKey: createdTask.key }
            : {}),
          source: params.source,
        },
        session,
      });

      return {
        submission: toFormSubmissionDto(submission),
        task: createdTask,
      };
    });

    await invalidateWorkspaceCache(workspaceId);

    const io = getSocketServer();
    if (io) {
      if (result.task) {
        emitToWorkspace(workspaceId, "task:created", { task: result.task });
      }
      emitToWorkspace(workspaceId, "form:submission", {
        formId,
        formTitle: params.form.title,
        submissionId: result.submission.id,
        source: params.source,
        createdTaskId: result.task?.id,
      });
    }

    const answerMap: Record<string, unknown> = {};
    for (const ans of result.submission.answers) {
      answerMap[ans.fieldId] = ans.value;
    }
    domainEventBus.publish({
      type: "form.submitted",
      eventId: `form.submitted:${result.submission.id}`,
      workspaceId,
      actorId: params.actorId,
      occurredAt: new Date().toISOString(),
      payload: {
        formId,
        formTitle: params.form.title,
        publicSlug: params.form.publicSlug,
        submissionId: result.submission.id,
        source: params.source,
        answers: answerMap,
        createdTaskId: result.task?.id,
        listId: params.form.targetListId.toString(),
        spaceId: params.form.spaceId.toString(),
      },
    });

    return result;
  }

  async submitForm(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    formId: string,
    input: SubmitFormDto
  ): Promise<{ submission: FormSubmissionDto; task: TaskDto | null }> {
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

    if (!form.isActive || form.isArchived) {
      throw AppError.badRequest(
        "This form is inactive and no longer accepting submissions."
      );
    }

    return this.executeSubmission({
      form,
      actorId,
      submittedById: actorId,
      source: "WORKSPACE",
      input,
    });
  }

  async getPublicForm(slugOrId: string): Promise<PublicFormDto> {
    const form = await formRepository.findPublicBySlugOrId(slugOrId);
    if (!form) {
      throw AppError.notFound("Form not found or is not published.");
    }
    return toPublicFormDto(form);
  }

  async submitPublicForm(
    slugOrId: string,
    input: SubmitFormDto
  ): Promise<{
    submissionId: string;
    confirmationMessage: string;
    taskKey?: string;
  }> {
    const form = await formRepository.findPublicBySlugOrId(slugOrId);
    if (!form) {
      throw AppError.notFound("Form not found or is not published.");
    }

    const result = await this.executeSubmission({
      form,
      actorId: form.createdById.toString(),
      submittedById: null,
      source: "PUBLIC",
      input,
    });

    return {
      submissionId: result.submission.id,
      confirmationMessage:
        form.confirmationMessage ||
        "Thank you! Your submission has been received.",
      ...(result.task ? { taskKey: result.task.key } : {}),
    };
  }

  async uploadFormFile(params: {
    form: FormDocument;
    file: Express.Multer.File;
    uploaderId: string | null;
  }): Promise<FormUploadDto> {
    const workspaceId = params.form.workspaceId.toString();
    const formId = params.form._id.toString();
    const safeName = sanitizeFilename(params.file.originalname);
    const extension = path.extname(params.file.originalname).toLowerCase();
    const storage = getStorageProvider();

    const uploadResult = await storage.upload({
      workspaceId,
      buffer: params.file.buffer,
      mimeType: params.file.mimetype,
      extension,
    });

    const uploadId = new mongoose.Types.ObjectId();
    const url = `/api/v1/workspaces/${workspaceId}/forms/${formId}/uploads/${uploadId.toString()}`;

    const created = await formRepository.createUpload({
      _id: uploadId,
      workspaceId,
      formId,
      name: safeName,
      mimeType: params.file.mimetype,
      sizeBytes: params.file.size,
      storageKey: uploadResult.storageKey,
      storageProvider: uploadResult.provider,
      url,
      uploadedById: params.uploaderId,
    });

    return toFormUploadDto(created);
  }

  async uploadPublicFormFile(
    slugOrId: string,
    file: Express.Multer.File
  ): Promise<FormUploadDto> {
    const form = await formRepository.findPublicBySlugOrId(slugOrId);
    if (!form) {
      throw AppError.notFound("Form not found or is not published.");
    }
    return this.uploadFormFile({ form, file, uploaderId: null });
  }

  async uploadWorkspaceFormFile(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    formId: string,
    file: Express.Multer.File
  ): Promise<FormUploadDto> {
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
    return this.uploadFormFile({ form, file, uploaderId: actorId });
  }

  async getFormUploadStream(
    workspaceId: string,
    userId: string,
    canManageWorkspace: boolean,
    formId: string,
    uploadId: string
  ): Promise<{ upload: FormUploadDocument; stream: NodeJS.ReadableStream }> {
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
    const upload = await formRepository.findUploadById(
      workspaceId,
      formId,
      uploadId
    );
    if (!upload) {
      throw AppError.notFound("Form upload not found.");
    }
    const stream = await getStorageProvider().getStream(upload.storageKey);
    return { upload, stream };
  }

  async convertSubmissionToTask(
    workspaceId: string,
    actorId: string,
    canManageWorkspace: boolean,
    formId: string,
    submissionId: string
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

    const existingSub = await formRepository.findSubmissionById(
      workspaceId,
      formId,
      submissionId
    );
    if (!existingSub) {
      throw AppError.notFound("Form submission not found.");
    }
    if (existingSub.createdTaskId) {
      throw AppError.conflict(
        "A task has already been created for this submission."
      );
    }

    const fieldMap = new Map(form.fields.map((f) => [f.id, f]));
    let title: string | undefined;
    let description: string | undefined;
    let priority: TaskPriority = "NORMAL";
    let dueDate: Date | undefined;
    const tags: string[] = [];

    for (const ans of existingSub.answers) {
      const f = fieldMap.get(ans.fieldId);
      if (!f?.mapsToTaskProperty) continue;
      switch (f.mapsToTaskProperty) {
        case "title":
          if (String(ans.value).trim()) {
            title = String(ans.value).trim().slice(0, 200);
          }
          break;
        case "description":
          if (String(ans.value).trim()) {
            description = String(ans.value).trim().slice(0, 20000);
          }
          break;
        case "priority": {
          const upper = String(ans.value).trim().toUpperCase();
          if (TASK_PRIORITIES.includes(upper as TaskPriority)) {
            priority = upper as TaskPriority;
          }
          break;
        }
        case "dueDate": {
          const d = new Date(String(ans.value));
          if (!Number.isNaN(d.getTime())) dueDate = d;
          break;
        }
        case "tags":
          if (Array.isArray(ans.value)) {
            tags.push(...ans.value.map(String));
          } else {
            tags.push(
              ...String(ans.value)
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            );
          }
          break;
      }
    }

    const fallbackSummary = existingSub.answers
      .map(
        (a) =>
          `${a.label}: ${typeof a.value === "object" ? JSON.stringify(a.value) : String(a.value)}`
      )
      .join("\n");

    const result = await withTransaction(async (session) => {
      const task = await this.createTaskForFormSubmission({
        workspaceId,
        targetListId: form.targetListId.toString(),
        actorId,
        title: title ?? form.title,
        description: description ?? fallbackSummary.slice(0, 20000),
        priority,
        dueDate,
        tags: Array.from(new Set(tags)).slice(0, 25),
        session,
      });

      const updatedSub = await formRepository.setSubmissionCreatedTaskId(
        workspaceId,
        submissionId,
        task.id,
        session
      );
      if (!updatedSub) {
        throw AppError.conflict(
          "Submission was already converted into a task."
        );
      }

      return {
        submission: toFormSubmissionDto(updatedSub),
        task,
      };
    });

    await invalidateWorkspaceCache(workspaceId);
    emitToWorkspace(workspaceId, "task:created", { task: result.task });

    const convertedAnswerMap: Record<string, unknown> = {};
    for (const ans of result.submission.answers) {
      convertedAnswerMap[ans.fieldId] = ans.value;
    }
    domainEventBus.publish({
      type: "form.submission_updated",
      eventId: `form.submission_updated:${result.submission.id}:${Date.now()}`,
      workspaceId,
      actorId,
      occurredAt: new Date().toISOString(),
      payload: {
        formId,
        submissionId: result.submission.id,
        convertedTaskId: result.task.id,
        answers: convertedAnswerMap,
      },
    });

    return result;
  }
}

export const formService = new FormService();
