import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import type { ActivityEntityType } from "../workspaces/workspace-hooks.port.js";

const activityEntityTypeEnum = z.enum([
  "WORKSPACE",
  "MEMBER",
  "INVITATION",
  "TEAM",
  "SPACE",
  "FOLDER",
  "LIST",
  "TASK",
  "SUBTASK",
  "COMMENT",
  "ATTACHMENT",
  "TIME_ENTRY",
  "STATUS",
  "CUSTOM_FIELD",
  "DASHBOARD",
  "DOC",
  "GOAL",
  "FORM",
] as const satisfies readonly [ActivityEntityType, ...ActivityEntityType[]]);

export const listActivityLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  entityType: activityEntityTypeEnum.optional(),
  entityId: objectIdSchema.optional(),
});

export type ListActivityLogsQueryDto = z.infer<typeof listActivityLogsQuerySchema>;
