import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const workspaceIdParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const createWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Workspace name must be at least 2 characters.")
      .max(64, "Workspace name cannot exceed 64 characters."),
    slug: z
      .string()
      .trim()
      .min(2, "Slug must be at least 2 characters.")
      .max(64, "Slug cannot exceed 64 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description cannot exceed 500 characters.")
      .optional(),
    logoColor: z
      .string()
      .trim()
      .regex(hexColorRegex, "Logo color must be a valid hex color.")
      .optional(),
    plan: z.enum(["FREE", "PRO", "BUSINESS", "ENTERPRISE"]).optional(),
    initialSpace: z
      .object({
        name: z.string().trim().min(1).max(64).optional(),
        color: z.string().trim().regex(hexColorRegex).optional(),
        icon: z.string().trim().min(1).max(40).optional(),
      })
      .strict()
      .optional(),
    initialList: z
      .object({
        name: z.string().trim().min(1).max(64).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Workspace name must be at least 2 characters.")
      .max(64, "Workspace name cannot exceed 64 characters.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description cannot exceed 500 characters.")
      .optional(),
    logoColor: z
      .string()
      .trim()
      .regex(hexColorRegex, "Logo color must be a valid hex color.")
      .optional(),
    plan: z.enum(["FREE", "PRO", "BUSINESS", "ENTERPRISE"]).optional(),
  })
  .strict();

export const transferOwnershipSchema = z
  .object({
    targetUserId: objectIdSchema.optional(),
    targetMemberId: objectIdSchema.optional(),
    memberId: objectIdSchema.optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.targetUserId ?? data.targetMemberId ?? data.memberId),
    {
      message: "targetUserId is required.",
      path: ["targetUserId"],
    }
  );

export type CreateWorkspaceDto = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceDto = z.infer<typeof updateWorkspaceSchema>;
export type TransferOwnershipDto = z.infer<typeof transferOwnershipSchema>;
