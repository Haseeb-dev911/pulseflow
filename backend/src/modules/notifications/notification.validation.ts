import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const notificationParamsSchema = z.object({
  workspaceId: objectIdSchema,
  notificationId: objectIdSchema,
});

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  isRead: booleanStringSchema.optional(),
  isArchived: booleanStringSchema.optional(),
});

export type ListNotificationsQueryDto = z.infer<typeof listNotificationsQuerySchema>;
