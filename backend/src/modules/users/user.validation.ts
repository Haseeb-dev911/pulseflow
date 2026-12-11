import { z } from "zod";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const updateMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters.")
      .optional(),
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty.")
      .max(100, "Title cannot exceed 100 characters.")
      .optional(),
    department: z
      .string()
      .trim()
      .max(100, "Department cannot exceed 100 characters.")
      .optional(),
    timezone: z
      .string()
      .trim()
      .min(1, "Timezone cannot be empty.")
      .max(64, "Timezone cannot exceed 64 characters.")
      .optional(),
    avatarColor: z
      .string()
      .trim()
      .regex(hexColorRegex, "Avatar color must be a valid hex color.")
      .optional(),
  })
  .strict();

export type UpdateMeDto = z.infer<typeof updateMeSchema>;
