import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import {
  GOAL_STATUSES,
  GOAL_TARGET_TYPES,
  GOAL_VISIBILITIES,
} from "./goal.model.js";

const dateInputSchema = z.coerce.date();
const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const goalWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const goalItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  goalId: objectIdSchema,
});

export const goalTargetParamsSchema = z.object({
  workspaceId: objectIdSchema,
  goalId: objectIdSchema,
  targetId: z.string().trim().min(1).max(64),
});

export const listGoalsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  status: z.enum(GOAL_STATUSES).optional(),
  visibility: z.enum(GOAL_VISIBILITIES).optional(),
  ownerId: objectIdSchema.optional(),
  teamId: objectIdSchema.optional(),
  isArchived: booleanStringSchema.optional(),
});

const goalKeyResultInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    title: z
      .string()
      .trim()
      .min(1, "Key result title is required.")
      .max(150, "Key result title cannot exceed 150 characters."),
    targetType: z.enum(GOAL_TARGET_TYPES).optional(),
    startValue: z.number().finite().default(0),
    currentValue: z.number().finite().default(0),
    targetValue: z.number().finite(),
    unit: z.string().trim().min(1).max(30).optional(),
    currencyCode: z.string().trim().min(1).max(8).optional(),
    linkedTaskIds: z.array(objectIdSchema).max(50).optional(),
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
    visibility: z.enum(GOAL_VISIBILITIES).optional(),
    ownerId: objectIdSchema.optional(),
    memberIds: z.array(objectIdSchema).max(50).optional(),
    teamId: objectIdSchema.nullable().optional(),
    startDate: dateInputSchema.nullable().optional(),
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
    visibility: z.enum(GOAL_VISIBILITIES).optional(),
    ownerId: objectIdSchema.optional(),
    memberIds: z.array(objectIdSchema).max(50).optional(),
    teamId: objectIdSchema.nullable().optional(),
    startDate: dateInputSchema.nullable().optional(),
    dueDate: dateInputSchema.optional(),
    isArchived: z.boolean().optional(),
    keyResults: z.array(goalKeyResultInputSchema).max(20).optional(),
    linkedTaskIds: z.array(objectIdSchema).max(50).optional(),
    progressNote: z.string().trim().max(300).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const updateGoalTargetProgressSchema = z
  .object({
    currentValue: z.number().finite(),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

export type GoalWorkspaceParamsDto = z.infer<typeof goalWorkspaceParamsSchema>;
export type GoalItemParamsDto = z.infer<typeof goalItemParamsSchema>;
export type GoalTargetParamsDto = z.infer<typeof goalTargetParamsSchema>;
export type ListGoalsQueryDto = z.infer<typeof listGoalsQuerySchema>;
export type CreateGoalDto = z.infer<typeof createGoalSchema>;
export type UpdateGoalDto = z.infer<typeof updateGoalSchema>;
export type UpdateGoalTargetProgressDto = z.infer<
  typeof updateGoalTargetProgressSchema
>;
export type GoalKeyResultInputDto = z.infer<typeof goalKeyResultInputSchema>;
