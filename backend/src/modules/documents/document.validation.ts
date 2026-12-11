import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const documentWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const documentItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  docId: objectIdSchema,
});

export const listDocumentsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  parentDocId: z.union([objectIdSchema, z.literal("null")]).optional(),
  isPinned: booleanStringSchema.optional(),
  isPublished: booleanStringSchema.optional(),
  search: z.string().trim().max(200).optional(),
});

export const createDocumentSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    parentDocId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Document title is required.")
      .max(150, "Document title cannot exceed 150 characters."),
    excerpt: z.string().trim().max(400).optional(),
    content: z.string().max(100000).optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    collaboratorIds: z.array(objectIdSchema).max(100).optional(),
    isPinned: z.boolean().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict();

export const updateDocumentSchema = z
  .object({
    spaceId: objectIdSchema.nullable().optional(),
    parentDocId: objectIdSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(1, "Document title is required.")
      .max(150, "Document title cannot exceed 150 characters.")
      .optional(),
    excerpt: z.string().trim().max(400).optional(),
    content: z.string().max(100000).optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    collaboratorIds: z.array(objectIdSchema).max(100).optional(),
    isPinned: z.boolean().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type DocumentWorkspaceParamsDto = z.infer<
  typeof documentWorkspaceParamsSchema
>;
export type DocumentItemParamsDto = z.infer<typeof documentItemParamsSchema>;
export type ListDocumentsQueryDto = z.infer<typeof listDocumentsQuerySchema>;
export type CreateDocumentDto = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentDto = z.infer<typeof updateDocumentSchema>;
