import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const dateInputSchema = z.coerce.date();

export const subtaskCollectionParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

export const subtaskItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
  subtaskId: objectIdSchema,
});

export const createSubtaskSchema = z
  .object({
    parentSubtaskId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Subtask title is required.")
      .max(200, "Subtask title cannot exceed 200 characters."),
    completed: z.boolean().optional(),
    assigneeId: objectIdSchema.nullable().optional(),
    dueDate: dateInputSchema.nullable().optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict();

export const updateSubtaskSchema = z
  .object({
    parentSubtaskId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Subtask title is required.")
      .max(200, "Subtask title cannot exceed 200 characters.")
      .optional(),
    completed: z.boolean().optional(),
    assigneeId: objectIdSchema.nullable().optional(),
    dueDate: dateInputSchema.nullable().optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type SubtaskCollectionParamsDto = z.infer<
  typeof subtaskCollectionParamsSchema
>;
export type SubtaskItemParamsDto = z.infer<typeof subtaskItemParamsSchema>;
export type CreateSubtaskDto = z.infer<typeof createSubtaskSchema>;
export type UpdateSubtaskDto = z.infer<typeof updateSubtaskSchema>;
