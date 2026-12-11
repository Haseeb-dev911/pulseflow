import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const teamParamsSchema = z.object({
  workspaceId: objectIdSchema,
  teamId: objectIdSchema,
});

export const createTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Team name must be at least 2 characters.")
      .max(64, "Team name cannot exceed 64 characters."),
    description: z
      .string()
      .trim()
      .max(300, "Description cannot exceed 300 characters.")
      .optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Team color must be a valid hex color.")
      .optional(),
    leadId: objectIdSchema,
    memberIds: z.array(objectIdSchema).max(200).optional().default([]),
  })
  .strict();

export const updateTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Team name must be at least 2 characters.")
      .max(64, "Team name cannot exceed 64 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(300, "Description cannot exceed 300 characters.")
      .optional(),
    color: z
      .string()
      .trim()
      .regex(hexColorRegex, "Team color must be a valid hex color.")
      .optional(),
    leadId: objectIdSchema.optional(),
    memberIds: z.array(objectIdSchema).max(200).optional(),
  })
  .strict();

export type CreateTeamDto = z.infer<typeof createTeamSchema>;
export type UpdateTeamDto = z.infer<typeof updateTeamSchema>;
