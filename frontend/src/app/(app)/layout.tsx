"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShellLoadingSkeleton } from "@/components/common/loading-skeleton";
import { AppShell } from "@/components/layout/app-shell";
import { useAuthStore } from "@/features/auth/store/auth-store";

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isBootstrapping = useAuthStore((state) => state.isBootstrapping);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasCompletedOnboarding = useAuthStore(
    (state) => state.hasCompletedOnboarding
  );
  const sessionExpired = useAuthStore((state) => state.sessionExpired);
  const user = useAuthStore((state) => state.user);
  const bootstrapSession = useAuthStore((state) => state.bootstrapSession);
  const clearSessionExpired = useAuthStore(
    (state) => state.clearSessionExpired
  );

  React.useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  React.useEffect(() => {
    if (!hasHydrated || isBootstrapping) return;

    if (!isAuthenticated || !user) {
      const params = new URLSearchParams();
      if (sessionExpired) {
        params.set("reason", "session_expired");
        toast.error("Your session expired. Please sign in again.");
        clearSessionExpired();
      }
      if (pathname && pathname !== "/home") {
        const search =
          typeof window !== "undefined" ? window.location.search : "";
        params.set("next", `${pathname}${search}`);
      }
      const qs = params.toString();
      router.replace(qs ? `/login?${qs}` : "/login");
      return;
    }

    if (!user.emailVerified) {
      router.replace(
        `/verify-email?email=${encodeURIComponent(user.email)}`
      );
      return;
    }

    if (!hasCompletedOnboarding || !user.hasCompletedOnboarding) {
      router.replace("/onboarding");
    }
  }, [
    hasHydrated,
    isBootstrapping,
    isAuthenticated,
    hasCompletedOnboarding,
    sessionExpired,
    user,
    pathname,
    router,
    clearSessionExpired,
  ]);

  if (
    !hasHydrated ||
    isBootstrapping ||
    !isAuthenticated ||
    !user ||
    !user.emailVerified ||
    !hasCompletedOnboarding ||
    !user.hasCompletedOnboarding
  ) {
    return <ShellLoadingSkeleton />;
  }

  return <AppShell>{children}</AppShell>;
}
