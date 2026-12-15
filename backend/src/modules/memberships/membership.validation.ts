import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { ALL_PERMISSIONS, ALL_ROLES } from "../../shared/constants/rbac.js";

export const customPermissionsSchema = z
  .object({
    grant: z.array(z.enum(ALL_PERMISSIONS)).max(ALL_PERMISSIONS.length).default([]),
    deny: z.array(z.enum(ALL_PERMISSIONS)).max(ALL_PERMISSIONS.length).default([]),
  })
  .strict();

export const memberParamsSchema = z.object({
  workspaceId: objectIdSchema,
  memberId: objectIdSchema,
});

export const listMembersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  role: z.enum(ALL_ROLES).optional(),
  inviteStatus: z.enum(["ACTIVE", "PENDING", "DEACTIVATED"]).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateMemberSchema = z
  .object({
    role: z.enum(ALL_ROLES).optional(),
    inviteStatus: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
    customTagId: objectIdSchema.nullable().optional(),
    customPermissions: customPermissionsSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.role !== undefined ||
      data.inviteStatus !== undefined ||
      data.customTagId !== undefined ||
      data.customPermissions !== undefined,
    {
      message:
        "Provide at least role, inviteStatus, customTagId, or customPermissions to update.",
    }
  );

export type ListMembersQueryDto = z.infer<typeof listMembersQuerySchema>;
export type UpdateMemberDto = z.infer<typeof updateMemberSchema>;
