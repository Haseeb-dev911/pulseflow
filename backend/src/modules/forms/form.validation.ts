import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import {
  FORM_FIELD_TYPES,
  FORM_TASK_PROPERTY_MAPPINGS,
} from "./form.model.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

export const formWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const formItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  formId: objectIdSchema,
});

export const listFormsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  isActive: booleanStringSchema.optional(),
});

export const listFormSubmissionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const formFieldInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    label: z
      .string()
      .trim()
      .min(1, "Field label is required.")
      .max(150, "Field label cannot exceed 150 characters."),
    type: z.enum(FORM_FIELD_TYPES),
    required: z.boolean().optional().default(false),
    placeholder: z.string().trim().max(200).optional(),
    options: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    mapsToTaskProperty: z.enum(FORM_TASK_PROPERTY_MAPPINGS).optional(),
  })
  .strict();

export const createFormSchema = z
  .object({
    spaceId: objectIdSchema,
    targetListId: objectIdSchema,
    title: z
      .string()
      .trim()
      .min(2, "Form title must be at least 2 characters.")
      .max(150, "Form title cannot exceed 150 characters."),
    description: z.string().trim().max(1000).optional(),
    isActive: z.boolean().optional(),
    fields: z.array(formFieldInputSchema).max(50).optional(),
  })
  .strict();

export const updateFormSchema = z
  .object({
    spaceId: objectIdSchema.optional(),
    targetListId: objectIdSchema.optional(),
    title: z
      .string()
      .trim()
      .min(2, "Form title must be at least 2 characters.")
      .max(150, "Form title cannot exceed 150 characters.")
      .optional(),
    description: z.string().trim().max(1000).optional(),
    isActive: z.boolean().optional(),
    fields: z.array(formFieldInputSchema).max(50).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

const submissionAnswerItemSchema = z
  .object({
    fieldId: z.string().trim().min(1).max(64),
    value: z.unknown(),
  })
  .strict();

export const submitFormSchema = z
  .object({
    answers: z.union([
      z.array(submissionAnswerItemSchema).max(50),
      z.record(z.string(), z.unknown()),
    ]),
  })
  .strict();

export type FormWorkspaceParamsDto = z.infer<typeof formWorkspaceParamsSchema>;
export type FormItemParamsDto = z.infer<typeof formItemParamsSchema>;
export type ListFormsQueryDto = z.infer<typeof listFormsQuerySchema>;
export type ListFormSubmissionsQueryDto = z.infer<
  typeof listFormSubmissionsQuerySchema
>;
export type FormFieldInputDto = z.infer<typeof formFieldInputSchema>;
export type CreateFormDto = z.infer<typeof createFormSchema>;
export type UpdateFormDto = z.infer<typeof updateFormSchema>;
export type SubmitFormDto = z.infer<typeof submitFormSchema>;
