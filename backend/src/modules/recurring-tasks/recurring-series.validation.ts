import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { TASK_PRIORITIES } from "../tasks/task.model.js";
import {
  RECURRENCE_CUSTOM_UNITS,
  RECURRENCE_END_TYPES,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_MONTHLY_MODES,
  RECURRENCE_STRATEGIES,
  isValidIanaTimezone,
} from "./recurrence-schedule.util.js";
import { RECURRENCE_SERIES_STATUSES } from "./recurring-series.model.js";

const dateInputSchema = z.coerce.date();

const customFieldValueItemSchema = z
  .object({
    fieldId: objectIdSchema,
    value: z.union([z.string().max(500), z.number(), z.boolean(), z.null()]),
  })
  .strict();

const subtaskTemplateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    assigneeId: objectIdSchema.nullable().optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict();

const recurrenceScheduleSchema = z
  .object({
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    customUnit: z.enum(RECURRENCE_CUSTOM_UNITS).nullable().optional(),
    interval: z.number().int().min(1).max(365).default(1),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional().default([]),
    monthlyMode: z.enum(RECURRENCE_MONTHLY_MODES).default("DAY_OF_MONTH"),
    daysOfMonth: z
      .array(z.number().int().min(1).max(31))
      .max(31)
      .optional()
      .default([]),
    yearlyMonth: z.number().int().min(1).max(12).nullable().optional(),
    yearlyDay: z.number().int().min(1).max(31).nullable().optional(),
    startDate: dateInputSchema,
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .default("UTC")
      .refine((tz) => isValidIanaTimezone(tz), {
        message: "Timezone must be a valid IANA timezone identifier.",
      }),
    endType: z.enum(RECURRENCE_END_TYPES).default("NEVER"),
    endDate: dateInputSchema.nullable().optional(),
    maxOccurrences: z.number().int().min(1).max(1000).nullable().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.frequency === "CUSTOM" && !val.customUnit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customUnit"],
        message: "customUnit (DAYS, WEEKS, or MONTHS) is required for CUSTOM frequency.",
      });
    }
    if (val.endType === "END_DATE") {
      if (!val.endDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "endDate is required when endType is END_DATE.",
        });
      } else if (val.endDate.getTime() < val.startDate.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: "endDate must be on or after startDate.",
        });
      }
    }
    if (val.endType === "AFTER_OCCURRENCES" && !val.maxOccurrences) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxOccurrences"],
        message: "maxOccurrences is required when endType is AFTER_OCCURRENCES.",
      });
    }
  });

const recurrenceGenerationSchema = z
  .object({
    strategy: z.enum(RECURRENCE_STRATEGIES).default("ON_SCHEDULE"),
    daysBeforeDue: z.number().int().min(1).max(365).nullable().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.strategy === "BEFORE_DUE_DATE" && !val.daysBeforeDue) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["daysBeforeDue"],
        message: "daysBeforeDue is required when strategy is BEFORE_DUE_DATE.",
      });
    }
  });

const recurrenceTemplateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000).optional().default(""),
    statusId: objectIdSchema.optional(),
    priority: z.enum(TASK_PRIORITIES).optional().default("NORMAL"),
    assigneeIds: z.array(objectIdSchema).max(25).optional().default([]),
    watcherIds: z.array(objectIdSchema).max(50).optional().default([]),
    tags: z.array(z.string().trim().min(1).max(50)).max(25).optional().default([]),
    estimatedMinutes: z.number().min(0).nullable().optional(),
    storyPoints: z.number().min(0).nullable().optional(),
    durationDays: z.number().int().min(0).max(365).nullable().optional(),
    customFieldValues: z.array(customFieldValueItemSchema).max(50).optional().default([]),
    copySubtasks: z.boolean().optional().default(true),
    subtaskTemplates: z.array(subtaskTemplateSchema).max(50).optional().default([]),
  })
  .strict();

export const recurringWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const recurringSeriesItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  seriesId: objectIdSchema,
});

export const listRecurringSeriesQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  listId: objectIdSchema.optional(),
  status: z.enum(RECURRENCE_SERIES_STATUSES).optional(),
  includeArchived: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export const calendarPreviewQuerySchema = z.object({
  from: dateInputSchema,
  to: dateInputSchema,
  spaceId: objectIdSchema.optional(),
  listId: objectIdSchema.optional(),
});

export const createRecurringSeriesSchema = z
  .object({
    listId: objectIdSchema,
    spaceId: objectIdSchema.optional(),
    folderId: objectIdSchema.nullable().optional(),
    sourceTaskId: objectIdSchema.optional(),
    createInitialOccurrence: z.boolean().optional().default(true),
    template: recurrenceTemplateSchema,
    schedule: recurrenceScheduleSchema,
    generation: recurrenceGenerationSchema.optional().default({
      strategy: "ON_SCHEDULE",
    }),
  })
  .strict();

export const RECURRENCE_EDIT_SCOPES = [
  "THIS_ONLY",
  "THIS_AND_FUTURE",
  "ENTIRE_SERIES",
] as const;
export type RecurrenceEditScope = (typeof RECURRENCE_EDIT_SCOPES)[number];

export const updateRecurringSeriesSchema = z
  .object({
    editScope: z.enum(RECURRENCE_EDIT_SCOPES).optional().default("ENTIRE_SERIES"),
    targetTaskId: objectIdSchema.optional(),
    template: recurrenceTemplateSchema.partial().optional(),
    schedule: recurrenceScheduleSchema.optional(),
    generation: recurrenceGenerationSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.template !== undefined ||
      data.schedule !== undefined ||
      data.generation !== undefined,
    {
      message: "Provide template, schedule, or generation updates.",
    }
  );

export const deleteRecurringSeriesQuerySchema = z.object({
  deleteOccurrences: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional()
    .default(false),
});

export type CreateRecurringSeriesDto = z.infer<typeof createRecurringSeriesSchema>;
export type UpdateRecurringSeriesDto = z.infer<typeof updateRecurringSeriesSchema>;
export type ListRecurringSeriesQueryDto = z.infer<typeof listRecurringSeriesQuerySchema>;
export type CalendarPreviewQueryDto = z.infer<typeof calendarPreviewQuerySchema>;
export type DeleteRecurringSeriesQueryDto = z.infer<typeof deleteRecurringSeriesQuerySchema>;
