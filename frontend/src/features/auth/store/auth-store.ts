"use client";

import { create } from "zustand";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { apiClient } from "@/lib/api-client";
import type { User } from "@/types";
import * as authService from "../services/auth-service";
import type {
  AcceptInvitationPayload,
  AuthActionResult,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  LoginPayload,
  ResetPasswordPayload,
  SignupPayload,
  UpdateProfilePayload,
  VerifyEmailPayload,
} from "../types";

export interface AuthStoreState {
  user: User | null;
  isAuthenticated: boolean;
  hasCompletedOnboarding: boolean;
  isLoading: boolean;
  isBootstrapping: boolean;
  error: string | null;
  pendingVerificationEmail: string | null;
  pendingInvitationCount: number;
  sessionExpired: boolean;
  hasHydrated: boolean;

  bootstrapSession: (force?: boolean) => Promise<void>;
  login: (payload: LoginPayload) => Promise<AuthActionResult>;
  signup: (payload: SignupPayload) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<AuthActionResult>;
  completeOnboarding: (
    updates?: Partial<Pick<User, "name" | "title" | "department">>
  ) => void;
  forgotPassword: (payload: ForgotPasswordPayload) => Promise<AuthActionResult>;
  resetPassword: (payload: ResetPasswordPayload) => Promise<AuthActionResult>;
  verifyEmail: (payload: VerifyEmailPayload) => Promise<AuthActionResult>;
  resendVerification: (email: string) => Promise<AuthActionResult>;
  changePassword: (payload: ChangePasswordPayload) => Promise<AuthActionResult>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<AuthActionResult>;
  acceptInvitation: (
    payload: AcceptInvitationPayload
  ) => Promise<AuthActionResult>;
  clearSessionExpired: () => void;
  clearError: () => void;
  setHasHydrated: (hydrated: boolean) => void;
}

let bootstrapInFlight: Promise<void> | null = null;

export const useAuthStore = create<AuthStoreState>()((set, get) => ({
  user: null,
  isAuthenticated: false,
  hasCompletedOnboarding: false,
  isLoading: false,
  isBootstrapping: false,
  error: null,
  pendingVerificationEmail: null,
  pendingInvitationCount: 0,
  sessionExpired: false,
  hasHydrated: false,

  bootstrapSession: async (force = false) => {
    if (!force && get().hasHydrated) {
      return;
    }
    if (bootstrapInFlight) {
      return bootstrapInFlight;
    }

    set({ isBootstrapping: true });
    bootstrapInFlight = (async () => {
      try {
        const me = await authService.getMe();
        if (!me) {
          set({
            user: null,
            isAuthenticated: false,
            hasCompletedOnboarding: false,
            pendingInvitationCount: 0,
            isBootstrapping: false,
            hasHydrated: true,
          });
          return;
        }

        apiClient.resetSessionExpiredFlag();
        set({
          user: me.user,
          isAuthenticated: true,
          hasCompletedOnboarding: me.user.hasCompletedOnboarding,
          pendingVerificationEmail: me.user.emailVerified
            ? null
            : me.user.email,
          pendingInvitationCount: me.pendingInvitationCount ?? 0,
          sessionExpired: false,
          isBootstrapping: false,
          hasHydrated: true,
          error: null,
        });
      } catch (err) {
        set({
          user: null,
          isAuthenticated: false,
          hasCompletedOnboarding: false,
          pendingInvitationCount: 0,
          isBootstrapping: false,
          hasHydrated: true,
          error:
            err instanceof Error
              ? err.message
              : "Failed to restore session.",
        });
      } finally {
        bootstrapInFlight = null;
      }
    })();

    return bootstrapInFlight;
  },

  login: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.login(payload);
    if (!result.success || !result.user) {
      set({
        isLoading: false,
        error: result.error ?? "Login failed.",
        pendingVerificationEmail:
          result.code === "EMAIL_NOT_VERIFIED"
            ? payload.email.trim().toLowerCase()
            : get().pendingVerificationEmail,
      });
      return result;
    }

    set({
      user: result.user,
      isAuthenticated: true,
      hasCompletedOnboarding: result.user.hasCompletedOnboarding,
      pendingVerificationEmail: result.user.emailVerified
        ? null
        : result.user.email,
      sessionExpired: false,
      hasHydrated: true,
      isLoading: false,
      error: null,
    });
    return result;
  },

  signup: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.signup(payload);
    if (!result.success || !result.user) {
      set({ isLoading: false, error: result.error ?? "Signup failed." });
      return result;
    }

    set({
      user: result.user,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
      pendingVerificationEmail: result.user.email,
      sessionExpired: false,
      isLoading: false,
      error: null,
    });
    return result;
  },

  logout: async () => {
    set({ isLoading: true, error: null });
    await authService.logout();
    useWorkspaceStore.getState().resetWorkspaceState();
    set({
      user: null,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
      pendingVerificationEmail: null,
      pendingInvitationCount: 0,
      sessionExpired: false,
      hasHydrated: true,
      isLoading: false,
      error: null,
    });
  },

  logoutAll: async () => {
    set({ isLoading: true, error: null });
    const result = await authService.logoutAll();
    if (!result.success) {
      set({
        isLoading: false,
        error: result.error ?? "Failed to sign out all sessions.",
      });
      return result;
    }

    useWorkspaceStore.getState().resetWorkspaceState();
    set({
      user: null,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
      pendingVerificationEmail: null,
      pendingInvitationCount: 0,
      sessionExpired: false,
      hasHydrated: true,
      isLoading: false,
      error: null,
    });
    return result;
  },

  completeOnboarding: (updates) => {
    const current = get().user;
    if (!current) {
      set({ hasCompletedOnboarding: true });
      return;
    }

    set({
      user: {
        ...current,
        ...updates,
        hasCompletedOnboarding: true,
        lastActiveAt: new Date().toISOString(),
      },
      hasCompletedOnboarding: true,
    });

    if (updates && Object.keys(updates).length > 0) {
      void authService.updateProfile(updates).then((res) => {
        if (res.success && res.user) {
          set({
            user: res.user,
            hasCompletedOnboarding: res.user.hasCompletedOnboarding,
          });
        }
      });
    }
  },

  forgotPassword: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.forgotPassword(payload);
    set({
      isLoading: false,
      error: result.success ? null : (result.error ?? "Request failed."),
    });
    return result;
  },

  resetPassword: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.resetPassword(payload);
    set({
      isLoading: false,
      error: result.success ? null : (result.error ?? "Reset failed."),
    });
    return result;
  },

  verifyEmail: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.verifyEmail(payload, get().user);
    if (!result.success || !result.user) {
      set({
        isLoading: false,
        error: result.error ?? "Verification failed.",
      });
      return result;
    }

    set({
      user: result.user,
      isAuthenticated: true,
      hasCompletedOnboarding: result.user.hasCompletedOnboarding,
      pendingVerificationEmail: null,
      sessionExpired: false,
      hasHydrated: true,
      isLoading: false,
      error: null,
    });
    return result;
  },

  resendVerification: async (email) => {
    set({ isLoading: true, error: null });
    const result = await authService.resendVerification(email);
    set({
      isLoading: false,
      error: result.success
        ? null
        : (result.error ?? "Failed to resend verification email."),
    });
    return result;
  },

  changePassword: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.changePassword(payload);
    set({
      isLoading: false,
      error: result.success ? null : (result.error ?? "Failed to change password."),
    });
    return result;
  },

  updateProfile: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.updateProfile(payload);
    if (!result.success || !result.user) {
      set({
        isLoading: false,
        error: result.error ?? "Failed to update profile.",
      });
      return result;
    }

    set({
      user: result.user,
      isLoading: false,
      error: null,
    });
    return result;
  },

  acceptInvitation: async (payload) => {
    set({ isLoading: true, error: null });
    const result = await authService.acceptInvitation(payload);
    if (!result.success || !result.user) {
      set({
        isLoading: false,
        error: result.error ?? "Could not accept invitation.",
      });
      return result;
    }

    set({
      user: result.user,
      isAuthenticated: true,
      hasCompletedOnboarding: result.user.hasCompletedOnboarding,
      pendingVerificationEmail: null,
      sessionExpired: false,
      hasHydrated: true,
      isLoading: false,
      error: null,
    });
    return result;
  },

  clearSessionExpired: () => set({ sessionExpired: false }),
  clearError: () => set({ error: null }),
  setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
}));

apiClient.setOnSessionExpired(() => {
  useWorkspaceStore.getState().resetWorkspaceState();
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    hasCompletedOnboarding: false,
    pendingVerificationEmail: null,
    pendingInvitationCount: 0,
    sessionExpired: true,
    isLoading: false,
    isBootstrapping: false,
    hasHydrated: true,
  });
});
