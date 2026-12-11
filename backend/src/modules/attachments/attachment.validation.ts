import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

export const taskAttachmentsParamsSchema = z.object({
  workspaceId: objectIdSchema,
  taskId: objectIdSchema,
});

export const attachmentItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  attachmentId: objectIdSchema,
});

export type TaskAttachmentsParamsDto = z.infer<
  typeof taskAttachmentsParamsSchema
>;
export type AttachmentItemParamsDto = z.infer<
  typeof attachmentItemParamsSchema
>;
