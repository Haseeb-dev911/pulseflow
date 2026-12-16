import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { VIEW_TYPES } from "../spaces/space.model.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const listCollectionParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema.optional(),
});

export const listItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema.optional(),
  listId: objectIdSchema,
});

export const listListsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  folderId: z.union([objectIdSchema, z.literal("null")]).optional(),
  isArchived: booleanStringSchema.optional(),
});

export const createListSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    folderId: objectIdSchema.nullable().optional(),
    name: z
      .string()
      .trim()
      .min(2, "List name must be at least 2 characters.")
      .max(64, "List name cannot exceed 64 characters."),
    description: z.string().trim().max(500).optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "List color must be a valid hex color.")
      .optional(),
    defaultView: z.enum(VIEW_TYPES).optional(),
    enabledViews: z.array(z.enum(VIEW_TYPES)).min(1).max(5).optional(),
    statusIds: z.array(objectIdSchema).max(25).optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict();

export const updateListSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    folderId: objectIdSchema.nullable().optional(),
    name: z
      .string()
      .trim()
      .min(2, "List name must be at least 2 characters.")
      .max(64, "List name cannot exceed 64 characters.")
      .optional(),
    description: z.string().trim().max(500).nullable().optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "List color must be a valid hex color.")
      .nullable()
      .optional(),
    defaultView: z.enum(VIEW_TYPES).optional(),
    enabledViews: z.array(z.enum(VIEW_TYPES)).min(1).max(5).optional(),
    statusIds: z.array(objectIdSchema).max(25).optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type ListCollectionParamsDto = z.infer<typeof listCollectionParamsSchema>;
export type ListItemParamsDto = z.infer<typeof listItemParamsSchema>;
export type ListListsQueryDto = z.infer<typeof listListsQuerySchema>;
export type CreateListDto = z.infer<typeof createListSchema>;
export type UpdateListDto = z.infer<typeof updateListSchema>;
