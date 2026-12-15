import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

export const automationWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const listAutomationExecutionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  ruleId: z.string().trim().max(120).optional(),
  status: z
    .enum([
      "RUNNING",
      "SUCCEEDED",
      "SKIPPED_LOOP",
      "RETRY_SCHEDULED",
      "DEAD_LETTER",
    ])
    .optional(),
});

export type ListAutomationExecutionsQueryDto = z.infer<
  typeof listAutomationExecutionsQuerySchema
>;
