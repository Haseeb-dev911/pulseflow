import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { VIEW_TYPES } from "./space.model.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const spaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema,
});

export const spaceMemberParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema,
  userId: objectIdSchema,
});

export const listSpacesQuerySchema = z.object({
  isArchived: booleanStringSchema.optional(),
});

export const createSpaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Space name must be at least 2 characters.")
      .max(64, "Space name cannot exceed 64 characters."),
    description: z.string().trim().max(500).optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Space color must be a valid hex color.")
      .optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    isPrivate: z.boolean().optional().default(false),
    memberIds: z.array(objectIdSchema).max(500).optional().default([]),
    defaultView: z.enum(VIEW_TYPES).optional().default("LIST"),
    enabledViews: z.array(z.enum(VIEW_TYPES)).min(1).max(5).optional(),
    statusIds: z.array(objectIdSchema).max(25).optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict();

export const updateSpaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Space name must be at least 2 characters.")
      .max(64, "Space name cannot exceed 64 characters.")
      .optional(),
    description: z.string().trim().max(500).optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Space color must be a valid hex color.")
      .optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    isPrivate: z.boolean().optional(),
    memberIds: z.array(objectIdSchema).max(500).optional(),
    defaultView: z.enum(VIEW_TYPES).optional(),
    enabledViews: z.array(z.enum(VIEW_TYPES)).min(1).max(5).optional(),
    statusIds: z.array(objectIdSchema).max(25).optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const addSpaceMemberSchema = z
  .object({
    userId: objectIdSchema,
  })
  .strict();

export type ListSpacesQueryDto = z.infer<typeof listSpacesQuerySchema>;
export type CreateSpaceDto = z.infer<typeof createSpaceSchema>;
export type UpdateSpaceDto = z.infer<typeof updateSpaceSchema>;
export type AddSpaceMemberDto = z.infer<typeof addSpaceMemberSchema>;
