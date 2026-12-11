import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

export const searchWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const searchQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(""),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export type SearchWorkspaceParamsDto = z.infer<
  typeof searchWorkspaceParamsSchema
>;
export type SearchQueryDto = z.infer<typeof searchQuerySchema>;
