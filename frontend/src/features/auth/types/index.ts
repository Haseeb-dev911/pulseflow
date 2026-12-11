import type { Role, User } from "@/types";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  title?: string;
  department?: string;
  timezone?: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
  password?: string;
}

export interface VerifyEmailPayload {
  email?: string;
  code?: string;
  token?: string;
}

export interface ResendVerificationPayload {
  email: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfilePayload {
  name?: string;
  title?: string;
  department?: string;
  timezone?: string;
  avatarColor?: string;
}

export interface AcceptInvitationPayload {
  token?: string;
  invitationId?: string;
  name?: string;
  password?: string;
  role?: Role;
}

export interface DeclineInvitationPayload {
  token?: string;
  invitationId?: string;
}

export interface AuthActionResult {
  success: boolean;
  user?: User;
  message?: string;
  error?: string;
  code?: string;
}
