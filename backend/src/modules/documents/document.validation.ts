import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { DOC_VISIBILITIES } from "./document.model.js";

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

export const documentVersionParamsSchema = z.object({
  workspaceId: objectIdSchema,
  docId: objectIdSchema,
  versionId: objectIdSchema,
});

export const documentCommentParamsSchema = z.object({
  workspaceId: objectIdSchema,
  docId: objectIdSchema,
  commentId: objectIdSchema,
});

export const documentMediaParamsSchema = z.object({
  workspaceId: objectIdSchema,
  docId: objectIdSchema,
  mediaId: objectIdSchema,
});

export const listDocumentsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  parentDocId: z.union([objectIdSchema, z.literal("null")]).optional(),
  isPinned: booleanStringSchema.optional(),
  isPublished: booleanStringSchema.optional(),
  isArchived: booleanStringSchema.optional(),
  sharedWithMe: booleanStringSchema.optional(),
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
    content: z.string().max(500000).optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    collaboratorIds: z.array(objectIdSchema).max(100).optional(),
    linkedTaskIds: z.array(objectIdSchema).max(100).optional(),
    visibility: z.enum(DOC_VISIBILITIES).optional(),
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
    content: z.string().max(500000).optional(),
    icon: z.string().trim().min(1).max(64).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    collaboratorIds: z.array(objectIdSchema).max(100).optional(),
    linkedTaskIds: z.array(objectIdSchema).max(100).optional(),
    visibility: z.enum(DOC_VISIBILITIES).optional(),
    isPinned: z.boolean().optional(),
    isPublished: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    saveVersion: z.boolean().optional(),
    changeSummary: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const createDocumentCommentSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Comment text is required.")
      .max(10000, "Comment cannot exceed 10000 characters."),
    quote: z.string().trim().max(500).optional(),
    mentions: z.array(objectIdSchema).max(25).optional(),
  })
  .strict();

export const updateDocumentCommentSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Comment text is required.")
      .max(10000, "Comment cannot exceed 10000 characters.")
      .optional(),
    resolved: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export type DocumentWorkspaceParamsDto = z.infer<
  typeof documentWorkspaceParamsSchema
>;
export type DocumentItemParamsDto = z.infer<typeof documentItemParamsSchema>;
export type DocumentVersionParamsDto = z.infer<
  typeof documentVersionParamsSchema
>;
export type DocumentCommentParamsDto = z.infer<
  typeof documentCommentParamsSchema
>;
export type DocumentMediaParamsDto = z.infer<typeof documentMediaParamsSchema>;
export type ListDocumentsQueryDto = z.infer<typeof listDocumentsQuerySchema>;
export type CreateDocumentDto = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentDto = z.infer<typeof updateDocumentSchema>;
export type CreateDocumentCommentDto = z.infer<
  typeof createDocumentCommentSchema
>;
export type UpdateDocumentCommentDto = z.infer<
  typeof updateDocumentCommentSchema
>;
