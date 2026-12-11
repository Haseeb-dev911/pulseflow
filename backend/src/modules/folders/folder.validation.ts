import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const folderCollectionParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema.optional(),
});

export const folderItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  spaceId: objectIdSchema.optional(),
  folderId: objectIdSchema,
});

export const listFoldersQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  isArchived: booleanStringSchema.optional(),
});

export const deleteFolderQuerySchema = z.object({
  deleteLists: booleanStringSchema.optional().default(false),
});

export const createFolderSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    name: z
      .string()
      .trim()
      .min(2, "Folder name must be at least 2 characters.")
      .max(64, "Folder name cannot exceed 64 characters."),
    description: z.string().trim().max(500).optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Folder color must be a valid hex color.")
      .optional(),
    isCollapsed: z.boolean().optional().default(false),
    order: z.number().int().min(0).optional(),
  })
  .strict();

export const updateFolderSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Folder name must be at least 2 characters.")
      .max(64, "Folder name cannot exceed 64 characters.")
      .optional(),
    description: z.string().trim().max(500).nullable().optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Folder color must be a valid hex color.")
      .optional(),
    isCollapsed: z.boolean().optional(),
    order: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type FolderCollectionParamsDto = z.infer<typeof folderCollectionParamsSchema>;
export type FolderItemParamsDto = z.infer<typeof folderItemParamsSchema>;
export type ListFoldersQueryDto = z.infer<typeof listFoldersQuerySchema>;
export type DeleteFolderQueryDto = z.infer<typeof deleteFolderQuerySchema>;
export type CreateFolderDto = z.infer<typeof createFolderSchema>;
export type UpdateFolderDto = z.infer<typeof updateFolderSchema>;
