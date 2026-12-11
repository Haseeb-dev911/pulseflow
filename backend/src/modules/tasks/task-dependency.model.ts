import mongoose, { Schema, type Document, type Model } from "mongoose";
import { serializeDocument } from "../../shared/utils/serializer.js";

export const DEPENDENCY_TYPES = ["BLOCKS"] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export interface ITaskDependency {
  workspaceId: mongoose.Types.ObjectId;
  taskId: mongoose.Types.ObjectId;
  dependsOnTaskId: mongoose.Types.ObjectId;
  type: DependencyType;
  createdById: mongoose.Types.ObjectId;
  createdAt: Date;
}

export interface TaskDependencyDocument extends ITaskDependency, Document {
  _id: mongoose.Types.ObjectId;
}

export interface TaskDependencyDto {
  id: string;
  workspaceId: string;
  taskId: string;
  dependsOnTaskId: string;
  type: DependencyType;
  createdById: string;
  createdAt: string;
}

export interface DependencyEdge {
  taskId: string;
  dependsOnTaskId: string;
}

/**
 * Pure graph cycle detector for task dependencies.
 * Edge (taskId -> dependsOnTaskId) means `taskId` is blocked by `dependsOnTaskId`.
 * Adding (taskId -> dependsOnTaskId) creates a cycle iff `taskId === dependsOnTaskId`
 * or `taskId` is reachable from `dependsOnTaskId` by following existing dependency edges.
 */
export function wouldCreateDependencyCycle(
  edges: readonly DependencyEdge[],
  taskId: string,
  dependsOnTaskId: string
): boolean {
  if (taskId === dependsOnTaskId) {
    return true;
  }

  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    let neighbors = adjacency.get(edge.taskId);
    if (!neighbors) {
      neighbors = [];
      adjacency.set(edge.taskId, neighbors);
    }
    neighbors.push(edge.dependsOnTaskId);
  }

  const visited = new Set<string>([dependsOnTaskId]);
  const queue: string[] = [dependsOnTaskId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === taskId) {
      return true;
    }

    const neighbors = adjacency.get(current);
    if (!neighbors) continue;

    for (const next of neighbors) {
      if (next === taskId) {
        return true;
      }
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return false;
}

const taskDependencySchema = new Schema<TaskDependencyDocument>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
    dependsOnTaskId: {
      type: Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
    type: {
      type: String,
      enum: DEPENDENCY_TYPES,
      default: "BLOCKS",
    },
    createdById: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "task_dependencies",
  }
);

taskDependencySchema.index(
  { workspaceId: 1, taskId: 1, dependsOnTaskId: 1 },
  { unique: true }
);
taskDependencySchema.index({ workspaceId: 1, dependsOnTaskId: 1 });

export const TaskDependencyModel: Model<TaskDependencyDocument> =
  (mongoose.models.TaskDependency as Model<TaskDependencyDocument> | undefined) ??
  mongoose.model<TaskDependencyDocument>("TaskDependency", taskDependencySchema);

export function toTaskDependencyDto(doc: unknown): TaskDependencyDto {
  return serializeDocument<TaskDependencyDto>(doc);
}
