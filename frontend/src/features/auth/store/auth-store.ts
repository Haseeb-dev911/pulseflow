"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { Role, User } from "@/types";
import * as authService from "../services/auth-service";
import type {
  AcceptInvitationPayload,
  AuthActionResult,
  ForgotPasswordPayload,
  LoginPayload,
  ResetPasswordPayload,
  SignupPayload,
  VerifyEmailPayload,
} from "../types";

/**
 * MOCK DEV-ONLY AUTH SESSION STORE.
 *
 * Persists the active mock user and onboarding flag in browser `localStorage`
 * purely for client-side prototyping and role switching. Do NOT treat this as
 * real authentication or security enforcement.
 */

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function getDevLocalStorage(): StateStorage {
  if (typeof window === "undefined") {
    return noopStorage;
  }
  return window.localStorage;
}

export interface AuthStoreState {
  user: User | null;
  isAuthenticated: boolean;
  hasCompletedOnboarding: boolean;
  isLoading: boolean;
  error: string | null;
  pendingVerificationEmail: string | null;
  hasHydrated: boolean;

  login: (payload: LoginPayload) => Promise<AuthActionResult>;
  signup: (payload: SignupPayload) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  switchDevUser: (userIdOrRole: string | Role) => User | null;
  completeOnboarding: (updates?: Partial<Pick<User, "name" | "title" | "department">>) => void;
  forgotPassword: (payload: ForgotPasswordPayload) => Promise<AuthActionResult>;
  resetPassword: (payload: ResetPasswordPayload) => Promise<AuthActionResult>;
  verifyEmail: (payload: VerifyEmailPayload) => Promise<AuthActionResult>;
  acceptInvitation: (payload: AcceptInvitationPayload) => Promise<AuthActionResult>;
  clearError: () => void;
  setHasHydrated: (hydrated: boolean) => void;
}

export const useAuthStore = create<AuthStoreState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
      isLoading: false,
      error: null,
      pendingVerificationEmail: null,
      hasHydrated: false,

      login: async (payload) => {
        set({ isLoading: true, error: null });
        const result = await authService.login(payload);
        if (!result.success || !result.user) {
          set({ isLoading: false, error: result.error ?? "Login failed." });
          return result;
        }

        set({
          user: result.user,
          isAuthenticated: true,
          hasCompletedOnboarding: result.user.hasCompletedOnboarding,
          pendingVerificationEmail: result.user.emailVerified
            ? null
            : result.user.email,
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
          isAuthenticated: true,
          hasCompletedOnboarding: false,
          pendingVerificationEmail: result.user.email,
          isLoading: false,
          error: null,
        });
        return result;
      },

      logout: async () => {
        set({ isLoading: true, error: null });
        await authService.logout();
        set({
          user: null,
          isAuthenticated: false,
          hasCompletedOnboarding: false,
          pendingVerificationEmail: null,
          isLoading: false,
          error: null,
        });
      },

      switchDevUser: (userIdOrRole) => {
        const nextUser = authService.getDevUserByIdOrRole(userIdOrRole);
        if (!nextUser) {
          set({ error: `Mock user "${userIdOrRole}" was not found.` });
          return null;
        }

        set({
          user: nextUser,
          isAuthenticated: true,
          hasCompletedOnboarding: nextUser.hasCompletedOnboarding,
          pendingVerificationEmail: null,
          error: null,
        });
        return nextUser;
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
          isLoading: false,
          error: null,
        });
        return result;
      },

      clearError: () => set({ error: null }),
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
    }),
    {
      name: "pulseflow-dev-auth-session",
      storage: createJSONStorage(getDevLocalStorage),
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        pendingVerificationEmail: state.pendingVerificationEmail,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
