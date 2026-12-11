import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { CUSTOM_FIELD_TYPES } from "./custom-field.model.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const customFieldOptionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(64),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Option color must be a valid hex color."),
  })
  .strict();

export const customFieldParamsSchema = z.object({
  workspaceId: objectIdSchema,
  fieldId: objectIdSchema,
});

export const listCustomFieldsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
});

export const createCustomFieldSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    name: z
      .string()
      .trim()
      .min(1, "Field name is required.")
      .max(64, "Field name cannot exceed 64 characters."),
    type: z.enum(CUSTOM_FIELD_TYPES),
    description: z.string().trim().max(500).optional(),
    required: z.boolean().optional().default(false),
    options: z.array(customFieldOptionSchema).max(50).optional().default([]),
  })
  .strict();

export const updateCustomFieldSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    name: z
      .string()
      .trim()
      .min(1, "Field name is required.")
      .max(64, "Field name cannot exceed 64 characters.")
      .optional(),
    type: z.enum(CUSTOM_FIELD_TYPES).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    required: z.boolean().optional(),
    options: z.array(customFieldOptionSchema).max(50).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type ListCustomFieldsQueryDto = z.infer<typeof listCustomFieldsQuerySchema>;
export type CreateCustomFieldDto = z.infer<typeof createCustomFieldSchema>;
export type UpdateCustomFieldDto = z.infer<typeof updateCustomFieldSchema>;
