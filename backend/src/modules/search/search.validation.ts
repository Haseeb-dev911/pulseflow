import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

export const SEARCH_ENTITY_TYPES = [
  "TASK",
  "SPACE",
  "FOLDER",
  "LIST",
  "DOC",
  "WHITEBOARD",
  "MEMBER",
] as const;

export type SearchEntityType = (typeof SEARCH_ENTITY_TYPES)[number];

const searchEntityTypeSchema = z.enum(SEARCH_ENTITY_TYPES);

const typesQuerySchema = z.preprocess((raw) => {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  const parts = Array.isArray(raw)
    ? raw.flatMap((v) => String(v).split(","))
    : String(raw).split(",");
  const cleaned = parts
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s.length > 0);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : undefined;
}, z.array(searchEntityTypeSchema).optional());

export const searchWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const searchQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(""),
  types: typesQuerySchema,
  page: z.coerce.number().int().min(1).max(100).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export type SearchWorkspaceParamsDto = z.infer<
  typeof searchWorkspaceParamsSchema
>;
export type SearchQueryDto = z.infer<typeof searchQuerySchema>;
