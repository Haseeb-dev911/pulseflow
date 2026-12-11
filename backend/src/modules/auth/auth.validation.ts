import { z } from "zod";

export const signupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .max(128, "Password cannot exceed 128 characters."),
    title: z.string().trim().max(100).optional(),
    department: z.string().trim().max(100).optional(),
    timezone: z.string().trim().max(64).optional(),
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(1).optional(),
    email: z.string().trim().email("Enter a valid email address.").optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Verification code must be 6 digits.")
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(data.token) || (Boolean(data.email) && Boolean(data.code)),
    {
      message: "Provide either a verification token or both email and 6-digit code.",
    }
  );

export const resendVerificationSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(1, "Password is required."),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Reset token is required."),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .max(128, "Password cannot exceed 128 characters.")
      .optional(),
    newPassword: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .max(128, "Password cannot exceed 128 characters.")
      .optional(),
  })
  .strict()
  .refine((data) => Boolean(data.password ?? data.newPassword), {
    message: "New password is required.",
    path: ["password"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(6, "New password must be at least 6 characters.")
      .max(128, "New password cannot exceed 128 characters."),
  })
  .strict();

export type SignupDto = z.infer<typeof signupSchema>;
export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationDto = z.infer<typeof resendVerificationSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
