import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

export const commentWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const commentTaskParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

export const commentItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema.optional(),
  commentId: objectIdSchema,
});

export const listWorkspaceCommentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createCommentSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Comment body is required.")
      .max(10000, "Comment cannot exceed 10000 characters."),
    mentions: z.array(objectIdSchema).max(25).optional(),
  })
  .strict();

export const updateCommentSchema = z
  .object({
    body: z
      .string()
      .trim()
      .min(1, "Comment body is required.")
      .max(10000, "Comment cannot exceed 10000 characters."),
    mentions: z.array(objectIdSchema).max(25).optional(),
  })
  .strict();

export type CommentWorkspaceParamsDto = z.infer<
  typeof commentWorkspaceParamsSchema
>;
export type CommentTaskParamsDto = z.infer<typeof commentTaskParamsSchema>;
export type CommentItemParamsDto = z.infer<typeof commentItemParamsSchema>;
export type ListWorkspaceCommentsQueryDto = z.infer<
  typeof listWorkspaceCommentsQuerySchema
>;
export type CreateCommentDto = z.infer<typeof createCommentSchema>;
export type UpdateCommentDto = z.infer<typeof updateCommentSchema>;
