import { ApiError, apiClient } from "@/lib/api-client";
import type { User } from "@/types";
import type {
  AcceptInvitationPayload,
  AuthActionResult,
  ChangePasswordPayload,
  DeclineInvitationPayload,
  ForgotPasswordPayload,
  LoginPayload,
  ResendVerificationPayload,
  ResetPasswordPayload,
  SignupPayload,
  UpdateProfilePayload,
  VerifyEmailPayload,
} from "../types";

function toAuthError(err: unknown, fallback: string): AuthActionResult {
  if (err instanceof ApiError) {
    return {
      success: false,
      error: err.message,
      code: err.code,
    };
  }
  return {
    success: false,
    error: err instanceof Error ? err.message : fallback,
  };
}

export async function getCsrf(): Promise<string | null> {
  const data = await apiClient.get<{ csrfToken: string }>("/auth/csrf", {
    skipRefresh: true,
    skipSessionExpiredHandler: true,
  });
  if (data.csrfToken) {
    apiClient.setCsrfToken(data.csrfToken);
    return data.csrfToken;
  }
  return null;
}

export async function getMe(): Promise<{
  user: User;
  pendingInvitationCount: number;
} | null> {
  try {
    return await apiClient.get<{ user: User; pendingInvitationCount: number }>(
      "/auth/me",
      {
        skipSessionExpiredHandler: true,
      }
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export async function login(payload: LoginPayload): Promise<AuthActionResult> {
  const email = payload.email.trim().toLowerCase();
  if (!email || !payload.password) {
    return {
      success: false,
      error: "Email and password are required.",
    };
  }

  try {
    const data = await apiClient.post<{ user: User; csrfToken: string }>(
      "/auth/login",
      {
        email,
        password: payload.password,
      },
      {
        skipRefresh: true,
        skipSessionExpiredHandler: true,
      }
    );

    if (data.csrfToken) {
      apiClient.setCsrfToken(data.csrfToken);
    }
    apiClient.resetSessionExpiredFlag();

    return {
      success: true,
      user: data.user,
      message: `Signed in as ${data.user.name}.`,
    };
  } catch (err) {
    return toAuthError(err, "Unable to sign in.");
  }
}

export async function signup(payload: SignupPayload): Promise<AuthActionResult> {
  const name = payload.name.trim();
  const email = payload.email.trim().toLowerCase();
  if (!name || !email || payload.password.length < 6) {
    return {
      success: false,
      error: "Name, email, and a password of at least 6 characters are required.",
    };
  }

  const body: Record<string, string> = {
    name,
    email,
    password: payload.password,
  };
  if (payload.title?.trim()) {
    body.title = payload.title.trim();
  }
  if (payload.department?.trim()) {
    body.department = payload.department.trim();
  }
  if (payload.timezone?.trim()) {
    body.timezone = payload.timezone.trim();
  }

  try {
    const data = await apiClient.post<{ user: User }>("/auth/signup", body, {
      skipRefresh: true,
      skipSessionExpiredHandler: true,
    });
    return {
      success: true,
      user: data.user,
      message: "Account created. Please verify your email.",
    };
  } catch (err) {
    return toAuthError(err, "Unable to create account.");
  }
}

export async function verifyEmail(
  payload: VerifyEmailPayload,
  currentUser?: User | null
): Promise<AuthActionResult> {
  void currentUser;
  const body: Record<string, string> = {};
  if (payload.token?.trim()) {
    body.token = payload.token.trim();
  } else {
    if (payload.email?.trim()) {
      body.email = payload.email.trim().toLowerCase();
    }
    if (payload.code?.trim()) {
      body.code = payload.code.trim();
    }
  }

  if (!body.token && (!body.email || !body.code)) {
    return {
      success: false,
      error: "Provide a verification token or both email and 6-digit code.",
    };
  }

  try {
    const data = await apiClient.post<{ user: User; csrfToken: string }>(
      "/auth/verify-email",
      body,
      {
        skipRefresh: true,
        skipSessionExpiredHandler: true,
      }
    );

    if (data.csrfToken) {
      apiClient.setCsrfToken(data.csrfToken);
    }
    apiClient.resetSessionExpiredFlag();

    return {
      success: true,
      user: data.user,
      message: "Email verified successfully.",
    };
  } catch (err) {
    return toAuthError(err, "Email verification failed.");
  }
}

export async function resendVerification(
  payload: ResendVerificationPayload | string
): Promise<AuthActionResult> {
  const email = (
    typeof payload === "string" ? payload : payload.email
  )
    .trim()
    .toLowerCase();

  if (!email) {
    return {
      success: false,
      error: "Email address is required.",
    };
  }

  try {
    await apiClient.post<null>(
      "/auth/resend-verification",
      { email },
      {
        skipRefresh: true,
        skipSessionExpiredHandler: true,
      }
    );
    return {
      success: true,
      message:
        "If an unverified account exists for this email, a new verification message has been sent.",
    };
  } catch (err) {
    return toAuthError(err, "Failed to resend verification email.");
  }
}

export async function logout(): Promise<AuthActionResult> {
  try {
    await apiClient.post<null>("/auth/logout", undefined, {
      skipRefresh: true,
      skipSessionExpiredHandler: true,
    });
  } catch {
    // Always clear client session state even if server logout call fails
  } finally {
    apiClient.setCsrfToken(null);
  }
  return {
    success: true,
    message: "Signed out successfully.",
  };
}

export async function logoutAll(): Promise<AuthActionResult> {
  try {
    await apiClient.post<null>("/auth/logout-all");
    apiClient.setCsrfToken(null);
    return {
      success: true,
      message: "All active sessions have been signed out.",
    };
  } catch (err) {
    return toAuthError(err, "Failed to sign out all sessions.");
  }
}

export async function forgotPassword(
  payload: ForgotPasswordPayload
): Promise<AuthActionResult> {
  const email = payload.email.trim().toLowerCase();
  if (!email) {
    return {
      success: false,
      error: "Please enter your account email address.",
    };
  }

  try {
    await apiClient.post<null>(
      "/auth/forgot-password",
      { email },
      {
        skipRefresh: true,
        skipSessionExpiredHandler: true,
      }
    );
    return {
      success: true,
      message:
        "If an account exists for that email, password reset instructions have been sent.",
    };
  } catch (err) {
    return toAuthError(err, "Failed to request password reset.");
  }
}

export async function resetPassword(
  payload: ResetPasswordPayload
): Promise<AuthActionResult> {
  const token = payload.token.trim();
  const nextPassword = payload.newPassword || payload.password || "";
  if (!token || nextPassword.length < 6) {
    return {
      success: false,
      error: "Valid reset token and password (6+ characters) are required.",
    };
  }

  try {
    await apiClient.post<null>(
      "/auth/reset-password",
      {
        token,
        newPassword: nextPassword,
      },
      {
        skipRefresh: true,
        skipSessionExpiredHandler: true,
      }
    );
    return {
      success: true,
      message: "Password updated successfully. You can sign in now.",
    };
  } catch (err) {
    return toAuthError(err, "Failed to reset password.");
  }
}

export async function changePassword(
  payload: ChangePasswordPayload
): Promise<AuthActionResult> {
  try {
    await apiClient.post<null>("/auth/change-password", {
      currentPassword: payload.currentPassword,
      newPassword: payload.newPassword,
    });
    return {
      success: true,
      message: "Password changed successfully.",
    };
  } catch (err) {
    return toAuthError(err, "Failed to change password.");
  }
}

export async function updateProfile(
  payload: UpdateProfilePayload
): Promise<AuthActionResult> {
  const body: Record<string, string> = {};
  if (payload.name !== undefined) body.name = payload.name.trim();
  if (payload.title !== undefined) body.title = payload.title.trim();
  if (payload.department !== undefined) {
    body.department = payload.department.trim();
  }
  if (payload.timezone !== undefined) body.timezone = payload.timezone.trim();
  if (payload.avatarColor !== undefined) {
    body.avatarColor = payload.avatarColor.trim();
  }

  try {
    const data = await apiClient.patch<{ user: User }>("/users/me", body);
    return {
      success: true,
      user: data.user,
      message: "Profile updated successfully.",
    };
  } catch (err) {
    return toAuthError(err, "Failed to update profile.");
  }
}

export async function acceptInvitation(
  payload: AcceptInvitationPayload
): Promise<AuthActionResult> {
  // Never send `role` — backend Zod schema is .strict()
  const body: Record<string, string> = {};
  if (payload.token?.trim()) body.token = payload.token.trim();
  if (payload.invitationId?.trim()) {
    body.invitationId = payload.invitationId.trim();
  }
  if (payload.name?.trim()) body.name = payload.name.trim();
  if (payload.password) body.password = payload.password;

  if (!body.token && !body.invitationId) {
    return {
      success: false,
      error: "An invitation token or ID is required.",
    };
  }

  try {
    const data = await apiClient.post<{
      user: User;
      csrfToken?: string;
    }>("/invitations/accept", body, {
      skipSessionExpiredHandler: true,
    });

    if (data.csrfToken) {
      apiClient.setCsrfToken(data.csrfToken);
    }
    apiClient.resetSessionExpiredFlag();

    return {
      success: true,
      user: data.user,
      message: "Workspace invitation accepted.",
    };
  } catch (err) {
    return toAuthError(err, "Could not accept invitation.");
  }
}

export async function declineInvitation(
  payload: DeclineInvitationPayload
): Promise<AuthActionResult> {
  const body: Record<string, string> = {};
  if (payload.token?.trim()) body.token = payload.token.trim();
  if (payload.invitationId?.trim()) {
    body.invitationId = payload.invitationId.trim();
  }

  if (!body.token && !body.invitationId) {
    return {
      success: false,
      error: "An invitation token or ID is required.",
    };
  }

  try {
    await apiClient.post<null>("/invitations/decline", body, {
      skipSessionExpiredHandler: true,
    });
    return {
      success: true,
      message: "Invitation declined.",
    };
  } catch (err) {
    return toAuthError(err, "Could not decline invitation.");
  }
}
