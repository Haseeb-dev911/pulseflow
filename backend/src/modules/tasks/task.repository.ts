import type { ClientSession } from "mongoose";
import { ListModel } from "../lists/list.model.js";
import { WorkspaceModel, type WorkspaceDocument } from "../workspaces/workspace.model.js";
import {
  TaskDependencyModel,
  type DependencyEdge,
  type TaskDependencyDocument,
} from "./task-dependency.model.js";
import {
  TaskModel,
  type ITaskCustomFieldValue,
  type TaskDocument,
  type TaskPriority,
} from "./task.model.js";

export interface CreateTaskRepoInput {
  key: string;
  workspaceId: string;
  spaceId: string;
  folderId: string | null;
  listId: string;
  title: string;
  description: string;
  statusId: string;
  priority: TaskPriority;
  assigneeIds: string[];
  reporterId: string;
  tags: string[];
  dueDate?: Date;
  startDate?: Date;
  estimatedMinutes?: number;
  storyPoints?: number;
  customFieldValues: ITaskCustomFieldValue[];
  order: number;
}

export interface ListTasksFilter {
  spaceId?: string;
  folderId?: string | null;
  listId?: string;
  statusId?: string;
  priority?: TaskPriority;
  assigneeId?: string;
  reporterId?: string;
  includeAssignedForUserId?: string;
  tag?: string;
  isArchived?: boolean;
  search?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSortSpec(sort?: string): Record<string, 1 | -1> {
  switch (sort) {
    case "createdAt":
      return { createdAt: 1, _id: 1 };
    case "-createdAt":
      return { createdAt: -1, _id: -1 };
    case "updatedAt":
      return { updatedAt: 1, _id: 1 };
    case "-updatedAt":
      return { updatedAt: -1, _id: -1 };
    case "dueDate":
      return { dueDate: 1, order: 1 };
    case "-dueDate":
      return { dueDate: -1, order: 1 };
    case "priority":
      return { priority: 1, order: 1 };
    case "-priority":
      return { priority: -1, order: 1 };
    case "order":
    default:
      return { order: 1, createdAt: -1 };
  }
}

export class TaskRepository {
  async findByIdInWorkspace(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<TaskDocument | null> {
    const query = TaskModel.findOne({ _id: taskId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async listPaginated(
    workspaceId: string,
    visibleSpaceIds: readonly string[],
    filter: ListTasksFilter,
    sort: string | undefined,
    pagination: { skip: number; limit: number }
  ): Promise<{ items: TaskDocument[]; total: number }> {
    if (
      !filter.spaceId &&
      visibleSpaceIds.length === 0 &&
      !filter.includeAssignedForUserId
    ) {
      return { items: [], total: 0 };
    }

    const andClauses: Record<string, unknown>[] = [{ workspaceId }];

    if (filter.spaceId) {
      andClauses.push({ spaceId: filter.spaceId });
    } else if (filter.includeAssignedForUserId) {
      if (visibleSpaceIds.length > 0) {
        andClauses.push({
          $or: [
            { spaceId: { $in: visibleSpaceIds } },
            { assigneeIds: filter.includeAssignedForUserId },
            { reporterId: filter.includeAssignedForUserId },
          ],
        });
      } else {
        andClauses.push({
          $or: [
            { assigneeIds: filter.includeAssignedForUserId },
            { reporterId: filter.includeAssignedForUserId },
          ],
        });
      }
    } else {
      andClauses.push({ spaceId: { $in: visibleSpaceIds } });
    }

    if (filter.folderId !== undefined) {
      andClauses.push({ folderId: filter.folderId });
    }
    if (filter.listId) {
      andClauses.push({ listId: filter.listId });
    }
    if (filter.statusId) {
      andClauses.push({ statusId: filter.statusId });
    }
    if (filter.priority) {
      andClauses.push({ priority: filter.priority });
    }
    if (filter.assigneeId) {
      andClauses.push({ assigneeIds: filter.assigneeId });
    }
    if (filter.reporterId) {
      andClauses.push({ reporterId: filter.reporterId });
    }
    if (filter.tag) {
      andClauses.push({ tags: filter.tag });
    }
    if (filter.isArchived !== undefined) {
      andClauses.push({ isArchived: filter.isArchived });
    }
    if (filter.search) {
      const regex = new RegExp(escapeRegex(filter.search), "i");
      andClauses.push({
        $or: [{ title: regex }, { key: regex }, { tags: regex }],
      });
    }

    const mongoFilter =
      andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

    const sortSpec = buildSortSpec(sort);

    const [items, total] = await Promise.all([
      TaskModel.find(mongoFilter)
        .sort(sortSpec)
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),
      TaskModel.countDocuments(mongoFilter).exec(),
    ]);

    return { items, total };
  }

  async countInList(
    workspaceId: string,
    listId: string,
    session?: ClientSession
  ): Promise<number> {
    const query = TaskModel.countDocuments({ workspaceId, listId });
    if (session) query.session(session);
    return query.exec();
  }

  async incrementWorkspaceTaskSeq(
    workspaceId: string,
    session?: ClientSession
  ): Promise<WorkspaceDocument | null> {
    const query = WorkspaceModel.findOneAndUpdate(
      { _id: workspaceId, isArchived: false },
      { $inc: { taskSeq: 1 } },
      { new: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async incrementListTaskCount(
    workspaceId: string,
    listId: string,
    delta: number,
    session?: ClientSession
  ): Promise<void> {
    const filter: Record<string, unknown> = { _id: listId, workspaceId };
    if (delta < 0) {
      filter.taskCount = { $gte: Math.abs(delta) };
    }
    const query = ListModel.updateOne(filter, { $inc: { taskCount: delta } });
    if (session) query.session(session);
    await query.exec();
  }

  async create(
    input: CreateTaskRepoInput,
    session?: ClientSession
  ): Promise<TaskDocument> {
    const [created] = await TaskModel.create(
      [input],
      session ? { session } : undefined
    );
    return created;
  }

  async updateByIdInWorkspace(
    workspaceId: string,
    taskId: string,
    update: {
      $set?: Record<string, unknown>;
      $unset?: Record<string, 1>;
    },
    session?: ClientSession
  ): Promise<TaskDocument | null> {
    const query = TaskModel.findOneAndUpdate(
      { _id: taskId, workspaceId },
      update,
      { new: true, runValidators: true }
    );
    if (session) query.session(session);
    return query.exec();
  }

  async deleteByIdInWorkspace(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<TaskDocument | null> {
    const query = TaskModel.findOneAndDelete({ _id: taskId, workspaceId });
    if (session) query.session(session);
    return query.exec();
  }

  async findDependenciesByTaskIds(
    workspaceId: string,
    taskIds: readonly string[],
    session?: ClientSession
  ): Promise<TaskDependencyDocument[]> {
    if (taskIds.length === 0) return [];
    const query = TaskDependencyModel.find({
      workspaceId,
      taskId: { $in: taskIds },
    }).sort({ createdAt: 1 });
    if (session) query.session(session);
    return query.exec();
  }

  async findAllDependencyEdgesInWorkspace(
    workspaceId: string,
    session?: ClientSession
  ): Promise<DependencyEdge[]> {
    const query = TaskDependencyModel.find(
      { workspaceId },
      { taskId: 1, dependsOnTaskId: 1 }
    ).lean();
    if (session) query.session(session);
    const docs = await query.exec();
    return docs.map((d) => ({
      taskId: d.taskId.toString(),
      dependsOnTaskId: d.dependsOnTaskId.toString(),
    }));
  }

  async findDependency(
    workspaceId: string,
    taskId: string,
    dependsOnTaskId: string,
    session?: ClientSession
  ): Promise<TaskDependencyDocument | null> {
    const query = TaskDependencyModel.findOne({
      workspaceId,
      taskId,
      dependsOnTaskId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async createDependency(
    input: {
      workspaceId: string;
      taskId: string;
      dependsOnTaskId: string;
      createdById: string;
    },
    session?: ClientSession
  ): Promise<TaskDependencyDocument> {
    const [created] = await TaskDependencyModel.create(
      [
        {
          ...input,
          type: "BLOCKS",
        },
      ],
      session ? { session } : undefined
    );
    return created;
  }

  async deleteDependency(
    workspaceId: string,
    taskId: string,
    dependsOnTaskId: string,
    session?: ClientSession
  ): Promise<TaskDependencyDocument | null> {
    const query = TaskDependencyModel.findOneAndDelete({
      workspaceId,
      taskId,
      dependsOnTaskId,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async deleteDependenciesForTask(
    workspaceId: string,
    taskId: string,
    session?: ClientSession
  ): Promise<void> {
    const query = TaskDependencyModel.deleteMany({
      workspaceId,
      $or: [{ taskId }, { dependsOnTaskId: taskId }],
    });
    if (session) query.session(session);
    await query.exec();
  }
}

export const taskRepository = new TaskRepository();
