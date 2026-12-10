import { MOCK_USERS } from "@/mock-data";
import type { Role, User } from "@/types";
import type {
  AcceptInvitationPayload,
  AuthActionResult,
  DevUserPreset,
  ForgotPasswordPayload,
  LoginPayload,
  ResetPasswordPayload,
  SignupPayload,
  VerifyEmailPayload,
} from "../types";

/**
 * MOCK DEV-ONLY AUTHENTICATION SERVICE.
 *
 * This module simulates authentication flows against local mock users so UI,
 * onboarding, and role-based workflows can operate without a backend yet.
 * It does NOT provide real cryptographic verification or server-side security.
 */

const registeredMockUsers: User[] = MOCK_USERS.map((u) => ({ ...u }));

function buildInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getDevUsers(): DevUserPreset[] {
  return registeredMockUsers.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    title: u.title,
    initials: u.initials,
    avatarColor: u.avatarColor,
  }));
}

export function getDevUserByIdOrRole(idOrRole: string): User | null {
  const byId = registeredMockUsers.find((u) => u.id === idOrRole);
  if (byId) return { ...byId };

  const upper = idOrRole.toUpperCase() as Role;
  const byRole = registeredMockUsers.find((u) => u.role === upper);
  return byRole ? { ...byRole } : null;
}

export async function login(payload: LoginPayload): Promise<AuthActionResult> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (!normalizedEmail || !payload.password.trim()) {
    return {
      success: false,
      error: "Email and password are required.",
    };
  }

  const matched = registeredMockUsers.find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );

  if (matched) {
    const updatedUser: User = {
      ...matched,
      lastActiveAt: new Date().toISOString(),
    };
    return {
      success: true,
      user: updatedUser,
      message: `Signed in as ${updatedUser.name} (dev mock session).`,
    };
  }

  // Allow any valid-looking email in dev mode by creating a transient mock session user
  const displayName = normalizedEmail
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const devSessionUser: User = {
    id: `usr-dev-${Date.now()}`,
    name: displayName || "PulseFlow Developer",
    email: normalizedEmail,
    role: "OWNER",
    title: "Workspace Member",
    avatarColor: "#6366F1",
    initials: buildInitials(displayName || "PD"),
    timezone: "UTC",
    status: "ACTIVE",
    emailVerified: true,
    hasCompletedOnboarding: true,
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
  };

  return {
    success: true,
    user: devSessionUser,
    message: "Signed in with dev mock session.",
  };
}

export async function signup(payload: SignupPayload): Promise<AuthActionResult> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const trimmedName = payload.name.trim();

  if (!trimmedName || !normalizedEmail || payload.password.length < 6) {
    return {
      success: false,
      error: "Name, email, and a password of at least 6 characters are required.",
    };
  }

  const existing = registeredMockUsers.find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );
  if (existing) {
    return {
      success: false,
      error: "An account with this email already exists in the mock directory.",
    };
  }

  const now = new Date().toISOString();
  const newUser: User = {
    id: `usr-${Date.now()}`,
    name: trimmedName,
    email: normalizedEmail,
    role: "OWNER",
    title: payload.title?.trim() || "Workspace Creator",
    avatarColor: "#6366F1",
    initials: buildInitials(trimmedName),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    status: "ACTIVE",
    emailVerified: false,
    hasCompletedOnboarding: false,
    createdAt: now,
    lastActiveAt: now,
  };

  registeredMockUsers.push(newUser);

  return {
    success: true,
    user: { ...newUser },
    message: "Mock account created. Proceed to email verification.",
  };
}

export async function logout(): Promise<AuthActionResult> {
  return {
    success: true,
    message: "Signed out of dev mock session.",
  };
}

export async function forgotPassword(
  payload: ForgotPasswordPayload
): Promise<AuthActionResult> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (!normalizedEmail) {
    return {
      success: false,
      error: "Please enter your account email address.",
    };
  }

  return {
    success: true,
    message: `Mock reset link prepared for ${normalizedEmail}.`,
  };
}

export async function resetPassword(
  payload: ResetPasswordPayload
): Promise<AuthActionResult> {
  if (!payload.token.trim() || payload.newPassword.length < 6) {
    return {
      success: false,
      error: "Valid reset token and password (6+ characters) are required.",
    };
  }

  return {
    success: true,
    message: "Mock password updated. You can sign in now.",
  };
}

export async function verifyEmail(
  payload: VerifyEmailPayload,
  currentUser: User | null
): Promise<AuthActionResult> {
  if (!payload.code.trim() || payload.code.trim().length < 4) {
    return {
      success: false,
      error: "Enter a valid 4+ character verification code (any mock code works).",
    };
  }

  const target =
    currentUser ??
    registeredMockUsers.find(
      (u) => u.email.toLowerCase() === payload.email.trim().toLowerCase()
    ) ??
    null;

  if (!target) {
    return {
      success: false,
      error: "No matching user found to verify.",
    };
  }

  const verifiedUser: User = {
    ...target,
    emailVerified: true,
    lastActiveAt: new Date().toISOString(),
  };

  const idx = registeredMockUsers.findIndex((u) => u.id === verifiedUser.id);
  if (idx >= 0) {
    registeredMockUsers[idx] = verifiedUser;
  }

  return {
    success: true,
    user: verifiedUser,
    message: "Email verified (mock dev flow).",
  };
}

export async function acceptInvitation(
  payload: AcceptInvitationPayload
): Promise<AuthActionResult> {
  if (!payload.token.trim() || !payload.name.trim() || payload.password.length < 6) {
    return {
      success: false,
      error: "Invitation token, full name, and a 6+ character password are required.",
    };
  }

  const now = new Date().toISOString();
  const invitedUser: User = {
    id: `usr-inv-${Date.now()}`,
    name: payload.name.trim(),
    email: `${payload.name.trim().toLowerCase().replace(/\s+/g, ".")}@pulseflow.dev`,
    role: payload.role ?? "MEMBER",
    title: "Invited Team Member",
    avatarColor: "#10B981",
    initials: buildInitials(payload.name),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    status: "ACTIVE",
    emailVerified: true,
    hasCompletedOnboarding: true,
    createdAt: now,
    lastActiveAt: now,
  };

  registeredMockUsers.push(invitedUser);

  return {
    success: true,
    user: invitedUser,
    message: "Workspace invitation accepted (mock dev session).",
  };
}
