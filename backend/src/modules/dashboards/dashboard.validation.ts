import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { DASHBOARD_WIDGET_TYPES } from "./dashboard.model.js";

export const dashboardWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const dashboardItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  dashboardId: objectIdSchema,
});

export const dashboardWidgetParamsSchema = z.object({
  workspaceId: objectIdSchema,
  dashboardId: objectIdSchema,
  widgetId: z.string().trim().min(1).max(64),
});

const widgetLayoutSchema = z
  .object({
    colSpan: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
    ]),
    rowSpan: z.union([z.literal(1), z.literal(2)]),
    order: z.number().int().min(0).max(1000),
  })
  .strict();

const widgetConfigSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    listId: objectIdSchema.nullable().optional(),
    dateRangeDays: z.number().int().min(1).max(365).nullable().optional(),
    showCompleted: z.boolean().optional(),
    metricLabel: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

export const createWidgetSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Widget title is required.")
      .max(100, "Widget title cannot exceed 100 characters."),
    type: z.enum(DASHBOARD_WIDGET_TYPES),
    layout: widgetLayoutSchema.optional(),
    config: widgetConfigSchema.optional(),
  })
  .strict();

export const updateWidgetSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Widget title is required.")
      .max(100, "Widget title cannot exceed 100 characters.")
      .optional(),
    type: z.enum(DASHBOARD_WIDGET_TYPES).optional(),
    layout: widgetLayoutSchema.optional(),
    config: widgetConfigSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one widget field to update.",
  });

export const createDashboardSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Dashboard name must be at least 2 characters.")
      .max(100, "Dashboard name cannot exceed 100 characters."),
    description: z.string().trim().max(500).optional(),
    isShared: z.boolean().optional(),
    isPinned: z.boolean().optional(),
    widgets: z.array(createWidgetSchema).max(30).optional(),
  })
  .strict();

export const updateDashboardSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Dashboard name must be at least 2 characters.")
      .max(100, "Dashboard name cannot exceed 100 characters.")
      .optional(),
    description: z.string().trim().max(500).optional(),
    isShared: z.boolean().optional(),
    isPinned: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type DashboardWorkspaceParamsDto = z.infer<
  typeof dashboardWorkspaceParamsSchema
>;
export type DashboardItemParamsDto = z.infer<typeof dashboardItemParamsSchema>;
export type DashboardWidgetParamsDto = z.infer<
  typeof dashboardWidgetParamsSchema
>;
export type CreateDashboardDto = z.infer<typeof createDashboardSchema>;
export type UpdateDashboardDto = z.infer<typeof updateDashboardSchema>;
export type CreateWidgetDto = z.infer<typeof createWidgetSchema>;
export type UpdateWidgetDto = z.infer<typeof updateWidgetSchema>;
