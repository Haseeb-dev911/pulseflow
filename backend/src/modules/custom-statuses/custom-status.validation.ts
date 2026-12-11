import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { STATUS_CATEGORIES } from "./custom-status.model.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const customStatusParamsSchema = z.object({
  workspaceId: objectIdSchema,
  statusId: objectIdSchema,
});

export const listCustomStatusesQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
});

export const createCustomStatusSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    name: z
      .string()
      .trim()
      .min(1, "Status name is required.")
      .max(40, "Status name cannot exceed 40 characters."),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Status color must be a valid hex color."),
    category: z.enum(STATUS_CATEGORIES),
    order: z.number().int().min(0).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const updateCustomStatusSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    name: z
      .string()
      .trim()
      .min(1, "Status name is required.")
      .max(40, "Status name cannot exceed 40 characters.")
      .optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Status color must be a valid hex color.")
      .optional(),
    category: z.enum(STATUS_CATEGORIES).optional(),
    order: z.number().int().min(0).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type ListCustomStatusesQueryDto = z.infer<typeof listCustomStatusesQuerySchema>;
export type CreateCustomStatusDto = z.infer<typeof createCustomStatusSchema>;
export type UpdateCustomStatusDto = z.infer<typeof updateCustomStatusSchema>;
