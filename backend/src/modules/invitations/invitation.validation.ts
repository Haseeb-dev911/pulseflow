import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import { INVITABLE_ROLES } from "../../shared/constants/rbac.js";
import { customPermissionsSchema } from "../memberships/membership.validation.js";

export const invitationParamsSchema = z.object({
  workspaceId: objectIdSchema,
  invitationId: objectIdSchema,
});

export const createInvitationSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    role: z.enum(INVITABLE_ROLES),
    teamIds: z.array(objectIdSchema).max(20).optional().default([]),
    customTagId: objectIdSchema.nullable().optional().default(null),
    customPermissions: customPermissionsSchema
      .optional()
      .default({ grant: [], deny: [] }),
  })
  .strict();

export const previewInvitationQuerySchema = z.object({
  token: z.string().trim().min(1, "Invitation token is required."),
});

export const acceptInvitationSchema = z
  .object({
    token: z.string().trim().min(1).optional(),
    invitationId: objectIdSchema.optional(),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters.")
      .optional(),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .max(128, "Password cannot exceed 128 characters.")
      .optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.token) || Boolean(data.invitationId),
    {
      message: "Either token or invitationId is required.",
    }
  );

export const declineInvitationSchema = z
  .object({
    token: z.string().trim().min(1).optional(),
    invitationId: objectIdSchema.optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.token) || Boolean(data.invitationId),
    {
      message: "Either token or invitationId is required.",
    }
  );

export type CreateInvitationDto = z.infer<typeof createInvitationSchema>;
export type PreviewInvitationQueryDto = z.infer<
  typeof previewInvitationQuerySchema
>;
export type AcceptInvitationDto = z.infer<typeof acceptInvitationSchema>;
export type DeclineInvitationDto = z.infer<typeof declineInvitationSchema>;
