import type { ClientSession } from "mongoose";
import {
  ProjectTemplateModel,
  TaskTemplateModel,
  type IProjectTemplate,
  type ITaskTemplate,
  type ProjectTemplateDocument,
  type TaskTemplateDocument,
  type TemplateVisibility,
} from "./template.model.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSortSpec(sort?: string): Record<string, 1 | -1> {
  switch (sort) {
    case "name":
      return { name: 1, createdAt: -1 };
    case "-name":
      return { name: -1, createdAt: -1 };
    case "createdAt":
      return { createdAt: 1 };
    case "-createdAt":
      return { createdAt: -1 };
    case "usageCount":
      return { usageCount: 1, updatedAt: -1 };
    case "-usageCount":
      return { usageCount: -1, updatedAt: -1 };
    case "updatedAt":
      return { updatedAt: 1 };
    case "-updatedAt":
    default:
      return { updatedAt: -1, createdAt: -1 };
  }
}

function buildVisibleTemplateFilter(
  workspaceId: string,
  userId: string,
  options: {
    search?: string;
    visibility?: TemplateVisibility;
    category?: string;
    isArchived?: boolean;
  }
): Record<string, unknown> {
  const andConditions: Record<string, unknown>[] = [{ workspaceId }];

  if (options.visibility === "PRIVATE") {
    andConditions.push({ visibility: "PRIVATE", createdById: userId });
  } else if (options.visibility === "WORKSPACE") {
    andConditions.push({ visibility: "WORKSPACE" });
  } else {
    andConditions.push({
      $or: [
        { visibility: "WORKSPACE" },
        { visibility: "PRIVATE", createdById: userId },
      ],
    });
  }

  andConditions.push({ isArchived: options.isArchived ?? false });

  if (options.category) {
    andConditions.push({
      category: new RegExp(`^${escapeRegex(options.category)}$`, "i"),
    });
  }

  if (options.search) {
    const regex = new RegExp(escapeRegex(options.search), "i");
    andConditions.push({
      $or: [
        { name: regex },
        { description: regex },
        { category: regex },
        { tags: regex },
      ],
    });
  }

  return andConditions.length === 1
    ? andConditions[0]
    : { $and: andConditions };
}

export class TemplateRepository {
  /* ------------------------------ Task Templates --------------------------- */

  async listTaskTemplatesPaginated(
    workspaceId: string,
    userId: string,
    filter: {
      search?: string;
      visibility?: TemplateVisibility;
      category?: string;
      isArchived?: boolean;
    },
    sort: string | undefined,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: TaskTemplateDocument[]; total: number }> {
    const mongoFilter = buildVisibleTemplateFilter(workspaceId, userId, filter);
    const [items, total] = await Promise.all([
      TaskTemplateModel.find(mongoFilter)
        .sort(buildSortSpec(sort))
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      TaskTemplateModel.countDocuments(mongoFilter).exec(),
    ]);
    return { items, total };
  }

  async findTaskTemplateByIdInWorkspace(
    workspaceId: string,
    templateId: string,
    options?: { session?: ClientSession; includeStorageKey?: boolean }
  ): Promise<TaskTemplateDocument | null> {
    const query = TaskTemplateModel.findOne({ _id: templateId, workspaceId });
    if (options?.includeStorageKey) {
      query.select("+template.attachments.storageKey");
    }
    if (options?.session) query.session(options.session);
    return query.exec();
  }

  async createTaskTemplate(
    input: Omit<ITaskTemplate, "createdAt" | "updatedAt" | "usageCount" | "isArchived" | "archivedAt">,
    session?: ClientSession
  ): Promise<TaskTemplateDocument> {
    const [created] = await TaskTemplateModel.create(
      [{ ...input, usageCount: 0, isArchived: false, archivedAt: null }],
      session ? { session } : undefined
    );
    return created;
  }

  async updateTaskTemplateById(
    workspaceId: string,
    templateId: string,
    update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
    session?: ClientSession
  ): Promise<TaskTemplateDocument | null> {
    const query = TaskTemplateModel.findOneAndUpdate(
      { _id: templateId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteTaskTemplateById(
    workspaceId: string,
    templateId: string,
    session?: ClientSession
  ): Promise<TaskTemplateDocument | null> {
    const query = TaskTemplateModel.findOneAndDelete({
      _id: templateId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  /* ---------------------------- Project Templates -------------------------- */

  async listProjectTemplatesPaginated(
    workspaceId: string,
    userId: string,
    filter: {
      search?: string;
      visibility?: TemplateVisibility;
      category?: string;
      isArchived?: boolean;
    },
    sort: string | undefined,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: ProjectTemplateDocument[]; total: number }> {
    const mongoFilter = buildVisibleTemplateFilter(workspaceId, userId, filter);
    const [items, total] = await Promise.all([
      ProjectTemplateModel.find(mongoFilter)
        .sort(buildSortSpec(sort))
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      ProjectTemplateModel.countDocuments(mongoFilter).exec(),
    ]);
    return { items, total };
  }

  async findProjectTemplateByIdInWorkspace(
    workspaceId: string,
    templateId: string,
    session?: ClientSession
  ): Promise<ProjectTemplateDocument | null> {
    const query = ProjectTemplateModel.findOne({ _id: templateId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async createProjectTemplate(
    input: Omit<IProjectTemplate, "createdAt" | "updatedAt" | "usageCount" | "isArchived" | "archivedAt">,
    session?: ClientSession
  ): Promise<ProjectTemplateDocument> {
    const [created] = await ProjectTemplateModel.create(
      [{ ...input, usageCount: 0, isArchived: false, archivedAt: null }],
      session ? { session } : undefined
    );
    return created;
  }

  async updateProjectTemplateById(
    workspaceId: string,
    templateId: string,
    update: { $set?: Record<string, unknown>; $inc?: Record<string, number> },
    session?: ClientSession
  ): Promise<ProjectTemplateDocument | null> {
    const query = ProjectTemplateModel.findOneAndUpdate(
      { _id: templateId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteProjectTemplateById(
    workspaceId: string,
    templateId: string,
    session?: ClientSession
  ): Promise<ProjectTemplateDocument | null> {
    const query = ProjectTemplateModel.findOneAndDelete({
      _id: templateId,
      workspaceId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteAllInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      TaskTemplateModel.deleteMany({ workspaceId }, opts).exec(),
      ProjectTemplateModel.deleteMany({ workspaceId }, opts).exec(),
    ]);
  }
}

export const templateRepository = new TemplateRepository();
