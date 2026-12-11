import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { GOAL_STATUSES } from "./goal.model.js";

const dateInputSchema = z.coerce.date();

export const goalWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const goalItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  goalId: objectIdSchema,
});

export const listGoalsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  status: z.enum(GOAL_STATUSES).optional(),
  ownerId: objectIdSchema.optional(),
  teamId: objectIdSchema.optional(),
});

const goalKeyResultInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    title: z
      .string()
      .trim()
      .min(1, "Key result title is required.")
      .max(150, "Key result title cannot exceed 150 characters."),
    currentValue: z.number().finite().default(0),
    targetValue: z.number().finite(),
    unit: z.string().trim().min(1).max(30).optional(),
    ownerId: objectIdSchema.optional(),
  })
  .strict();

export const createGoalSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(2, "Goal title must be at least 2 characters.")
      .max(150, "Goal title cannot exceed 150 characters."),
    description: z.string().trim().max(1000).optional(),
    status: z.enum(GOAL_STATUSES).optional(),
    progressPercent: z.number().min(0).max(100).optional(),
    ownerId: objectIdSchema.optional(),
    teamId: objectIdSchema.nullable().optional(),
    dueDate: dateInputSchema,
    keyResults: z.array(goalKeyResultInputSchema).max(20).optional(),
    linkedTaskIds: z.array(objectIdSchema).max(50).optional(),
  })
  .strict();

export const updateGoalSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(2, "Goal title must be at least 2 characters.")
      .max(150, "Goal title cannot exceed 150 characters.")
      .optional(),
    description: z.string().trim().max(1000).optional(),
    status: z.enum(GOAL_STATUSES).optional(),
    progressPercent: z.number().min(0).max(100).optional(),
    ownerId: objectIdSchema.optional(),
    teamId: objectIdSchema.nullable().optional(),
    dueDate: dateInputSchema.optional(),
    keyResults: z.array(goalKeyResultInputSchema).max(20).optional(),
    linkedTaskIds: z.array(objectIdSchema).max(50).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type GoalWorkspaceParamsDto = z.infer<typeof goalWorkspaceParamsSchema>;
export type GoalItemParamsDto = z.infer<typeof goalItemParamsSchema>;
export type ListGoalsQueryDto = z.infer<typeof listGoalsQuerySchema>;
export type CreateGoalDto = z.infer<typeof createGoalSchema>;
export type UpdateGoalDto = z.infer<typeof updateGoalSchema>;
export type GoalKeyResultInputDto = z.infer<typeof goalKeyResultInputSchema>;
