import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

const dateInputSchema = z.coerce.date();

export const timeEntryWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const timeEntryItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  entryId: objectIdSchema,
});

export const listTimeEntriesQuerySchema = z.object({
  userId: objectIdSchema.optional(),
  taskId: objectIdSchema.optional(),
  from: dateInputSchema.optional(),
  to: dateInputSchema.optional(),
  billable: booleanStringSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const startTimerSchema = z
  .object({
    taskId: objectIdSchema,
    description: z.string().trim().max(500).optional(),
    billable: z.boolean().optional(),
  })
  .strict();

export const createManualTimeEntrySchema = z
  .object({
    taskId: objectIdSchema,
    description: z.string().trim().max(500).optional(),
    startedAt: dateInputSchema.optional(),
    endedAt: dateInputSchema.optional(),
    durationMinutes: z.number().int().min(1).max(10080).optional(),
    billable: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      (data.startedAt !== undefined && data.endedAt !== undefined) ||
      data.durationMinutes !== undefined,
    {
      message: "Provide both startedAt and endedAt, or durationMinutes.",
    }
  );

export const updateTimeEntrySchema = z
  .object({
    description: z.string().trim().max(500).optional(),
    startedAt: dateInputSchema.optional(),
    endedAt: dateInputSchema.optional(),
    durationMinutes: z.number().int().min(1).max(10080).optional(),
    billable: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type TimeEntryWorkspaceParamsDto = z.infer<
  typeof timeEntryWorkspaceParamsSchema
>;
export type TimeEntryItemParamsDto = z.infer<typeof timeEntryItemParamsSchema>;
export type ListTimeEntriesQueryDto = z.infer<
  typeof listTimeEntriesQuerySchema
>;
export type StartTimerDto = z.infer<typeof startTimerSchema>;
export type CreateManualTimeEntryDto = z.infer<
  typeof createManualTimeEntrySchema
>;
export type UpdateTimeEntryDto = z.infer<typeof updateTimeEntrySchema>;
