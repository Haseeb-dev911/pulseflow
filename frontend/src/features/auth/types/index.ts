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
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
}

export interface VerifyEmailPayload {
  email: string;
  code: string;
}

export interface AcceptInvitationPayload {
  token: string;
  name: string;
  password: string;
  role?: Role;
}

export interface DevUserPreset {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  initials: string;
  avatarColor: string;
}

export interface AuthActionResult {
  success: boolean;
  user?: User;
  message?: string;
  error?: string;
}
