import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a 6-digit hex color code.");

export const memberTagWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const memberTagParamsSchema = z.object({
  workspaceId: objectIdSchema,
  tagId: objectIdSchema,
});

export const createMemberTagSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Tag name must be at least 2 characters.")
      .max(40, "Tag name cannot exceed 40 characters."),
    color: hexColorSchema.optional().default("#6366F1"),
    description: z
      .string()
      .trim()
      .max(160, "Description cannot exceed 160 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const updateMemberTagSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Tag name must be at least 2 characters.")
      .max(40, "Tag name cannot exceed 40 characters.")
      .optional(),
    color: hexColorSchema.optional(),
    description: z
      .string()
      .trim()
      .max(160, "Description cannot exceed 160 characters.")
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.color !== undefined ||
      data.description !== undefined,
    { message: "Provide at least one field to update." }
  );

export type CreateMemberTagDto = z.infer<typeof createMemberTagSchema>;
export type UpdateMemberTagDto = z.infer<typeof updateMemberTagSchema>;
