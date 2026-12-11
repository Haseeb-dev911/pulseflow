import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

export const chatWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const chatRoomParamsSchema = z.object({
  workspaceId: objectIdSchema,
  roomId: objectIdSchema,
});

export const createDirectRoomSchema = z
  .object({
    targetUserId: objectIdSchema,
  })
  .strict();

export const sendChatMessageSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Message cannot be empty.")
      .max(4000, "Message cannot exceed 4000 characters."),
  })
  .strict();

export const listChatMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type ChatWorkspaceParamsDto = z.infer<typeof chatWorkspaceParamsSchema>;
export type ChatRoomParamsDto = z.infer<typeof chatRoomParamsSchema>;
export type CreateDirectRoomDto = z.infer<typeof createDirectRoomSchema>;
export type SendChatMessageDto = z.infer<typeof sendChatMessageSchema>;
export type ListChatMessagesQueryDto = z.infer<typeof listChatMessagesQuerySchema>;
