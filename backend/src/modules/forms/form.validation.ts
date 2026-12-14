import { z } from "zod";
import { objectIdSchema } from "../../middleware/validate.js";
import {
  FORM_FIELD_TYPES,
  FORM_TASK_PROPERTY_MAPPINGS,
} from "./form.model.js";

const booleanStringSchema = z
  .enum(["true", "false"])
  .transform((val) => val === "true");

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const formWorkspaceParamsSchema = z.object({
  workspaceId: objectIdSchema,
});

export const formItemParamsSchema = z.object({
  workspaceId: objectIdSchema,
  formId: objectIdSchema,
});

export const formSubmissionParamsSchema = z.object({
  workspaceId: objectIdSchema,
  formId: objectIdSchema,
  submissionId: objectIdSchema,
});

export const formUploadParamsSchema = z.object({
  workspaceId: objectIdSchema,
  formId: objectIdSchema,
  uploadId: objectIdSchema,
});

export const publicFormParamsSchema = z.object({
  slugOrId: z.string().trim().min(2).max(120),
});

export const listFormsQuerySchema = z.object({
  spaceId: objectIdSchema.optional(),
  isActive: booleanStringSchema.optional(),
  isArchived: booleanStringSchema.optional(),
});

export const listFormSubmissionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(150).optional(),
  hasTask: booleanStringSchema.optional(),
});

const fieldValidationSchema = z
  .object({
    minLength: z.number().int().min(0).max(10000).optional(),
    maxLength: z.number().int().min(1).max(20000).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    pattern: z.string().trim().max(200).optional(),
  })
  .strict();

const formFieldInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    label: z
      .string()
      .trim()
      .min(1, "Field label is required.")
      .max(150, "Field label cannot exceed 150 characters."),
    description: z.string().trim().max(400).optional(),
    type: z.enum(FORM_FIELD_TYPES),
    required: z.boolean().optional().default(false),
    placeholder: z.string().trim().max(200).optional(),
    options: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    validation: fieldValidationSchema.optional(),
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
    publicSlug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, "Slug must contain lowercase letters, numbers, and hyphens only.")
      .min(3)
      .max(120)
      .optional(),
    isActive: z.boolean().optional(),
    isPublished: z.boolean().optional(),
    autoCreateTask: z.boolean().optional(),
    confirmationMessage: z.string().trim().max(400).optional(),
    accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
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
    publicSlug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(SLUG_REGEX, "Slug must contain lowercase letters, numbers, and hyphens only.")
      .min(3)
      .max(120)
      .optional(),
    isActive: z.boolean().optional(),
    isPublished: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    autoCreateTask: z.boolean().optional(),
    confirmationMessage: z.string().trim().max(400).optional(),
    accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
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
    submitterName: z.string().trim().max(120).optional(),
    submitterEmail: z.string().trim().email().max(160).optional(),
    answers: z.union([
      z.array(submissionAnswerItemSchema).max(50),
      z.record(z.string(), z.unknown()),
    ]),
  })
  .strict();

export type FormWorkspaceParamsDto = z.infer<typeof formWorkspaceParamsSchema>;
export type FormItemParamsDto = z.infer<typeof formItemParamsSchema>;
export type FormSubmissionParamsDto = z.infer<typeof formSubmissionParamsSchema>;
export type FormUploadParamsDto = z.infer<typeof formUploadParamsSchema>;
export type PublicFormParamsDto = z.infer<typeof publicFormParamsSchema>;
export type ListFormsQueryDto = z.infer<typeof listFormsQuerySchema>;
export type ListFormSubmissionsQueryDto = z.infer<
  typeof listFormSubmissionsQuerySchema
>;
export type FormFieldInputDto = z.infer<typeof formFieldInputSchema>;
export type CreateFormDto = z.infer<typeof createFormSchema>;
export type UpdateFormDto = z.infer<typeof updateFormSchema>;
export type SubmitFormDto = z.infer<typeof submitFormSchema>;
