import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { TASK_PRIORITIES } from "./task.model.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

const dateInputSchema = z.coerce.date();

const customFieldValueItemSchema = z
  .object({
    fieldId: objectIdSchema,
    value: z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]),
  })
  .strict();

const checklistItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    title: z.string().trim().min(1).max(200),
    completed: z.boolean().default(false),
    order: z.number().int().min(0).default(0),
  })
  .strict();

export const taskWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const taskItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

export const taskDependencyParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
  dependsOnTaskId: objectIdSchema,
});

export const listTasksQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  folderId: z.union([objectIdSchema, z.literal("null")]).optional(),
  listId: objectIdSchema.optional(),
  statusId: objectIdSchema.optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: objectIdSchema.optional(),
  reporterId: objectIdSchema.optional(),
  tag: z.string().trim().min(1).max(50).optional(),
  isArchived: booleanStringSchema.optional(),
  search: z.string().trim().min(1).max(200).optional(),
  dueDateFrom: dateInputSchema.optional(),
  dueDateTo: dateInputSchema.optional(),
  startDateFrom: dateInputSchema.optional(),
  startDateTo: dateInputSchema.optional(),
  unscheduled: booleanStringSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sort: z
    .enum([
      "order",
      "statusOrder",
      "createdAt",
      "-createdAt",
      "updatedAt",
      "-updatedAt",
      "dueDate",
      "-dueDate",
      "startDate",
      "-startDate",
      "priority",
      "-priority",
    ])
    .optional(),
});

export const createTaskSchema = z
  .object({
    listId: objectIdSchema,
    spaceId: objectIdSchema.optional(),
    folderId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Task title is required.")
      .max(200, "Task title cannot exceed 200 characters."),
    description: z.string().max(20000).optional(),
    statusId: objectIdSchema.optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeIds: z.array(objectIdSchema).max(25).optional(),
    watcherIds: z.array(objectIdSchema).max(50).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(25).optional(),
    dueDate: dateInputSchema.optional(),
    startDate: dateInputSchema.optional(),
    estimatedMinutes: z.number().min(0).optional(),
    storyPoints: z.number().min(0).optional(),
    customFieldValues: z.array(customFieldValueItemSchema).max(50).optional(),
    checklists: z.array(checklistItemSchema).max(50).optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict();

export const updateTaskSchema = z
  .object({
    listId: objectIdSchema.optional(),
    spaceId: objectIdSchema.optional(),
    folderId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Task title is required.")
      .max(200, "Task title cannot exceed 200 characters.")
      .optional(),
    description: z.string().max(20000).optional(),
    statusId: objectIdSchema.optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeIds: z.array(objectIdSchema).max(25).optional(),
    watcherIds: z.array(objectIdSchema).max(50).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(25).optional(),
    dueDate: dateInputSchema.nullable().optional(),
    startDate: dateInputSchema.nullable().optional(),
    estimatedMinutes: z.number().min(0).nullable().optional(),
    storyPoints: z.number().min(0).nullable().optional(),
    customFieldValues: z.array(customFieldValueItemSchema).max(50).optional(),
    checklists: z.array(checklistItemSchema).max(50).optional(),
    order: z.number().int().min(0).optional(),
    isArchived: z.boolean().optional(),
    recurrenceEditScope: z
      .enum(["THIS_ONLY", "THIS_AND_FUTURE", "ENTIRE_SERIES"])
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const addTaskDependencySchema = z
  .object({
    dependsOnTaskId: objectIdSchema,
  })
  .strict();

export const reorderTasksSchema = z
  .object({
    taskId: objectIdSchema,
    targetStatusId: objectIdSchema.optional(),
    targetListId: objectIdSchema.optional(),
    orderedTaskIds: z.array(objectIdSchema).min(1).max(200),
  })
  .strict();

export type TaskWorkspaceParamsDto = z.infer<typeof taskWorkspaceParamsSchema>;
export type TaskItemParamsDto = z.infer<typeof taskItemParamsSchema>;
export type TaskDependencyParamsDto = z.infer<typeof taskDependencyParamsSchema>;
export type ListTasksQueryDto = z.infer<typeof listTasksQuerySchema>;
export type CreateTaskDto = z.infer<typeof createTaskSchema>;
export type UpdateTaskDto = z.infer<typeof updateTaskSchema>;
export type AddTaskDependencyDto = z.infer<typeof addTaskDependencySchema>;
export type ReorderTasksDto = z.infer<typeof reorderTasksSchema>;
