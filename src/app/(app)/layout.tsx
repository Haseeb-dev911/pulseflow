"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShellLoadingSkeleton } from "@/components/common/loading-skeleton";
import { AppShell } from "@/components/layout/app-shell";
import { useAuthStore } from "@/features/auth/store/auth-store";

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const setHasHydrated = useAuthStore((state) => state.setHasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasCompletedOnboarding = useAuthStore(
    (state) => state.hasCompletedOnboarding
  );
  const user = useAuthStore((state) => state.user);

  React.useEffect(() => {
    if (!hasHydrated && useAuthStore.persist?.hasHydrated()) {
      setHasHydrated(true);
    }
  }, [hasHydrated, setHasHydrated]);

  React.useEffect(() => {
    if (!hasHydrated) return;

    if (!isAuthenticated || !user) {
      router.replace("/login");
      return;
    }

    if (!hasCompletedOnboarding || !user.hasCompletedOnboarding) {
      router.replace("/onboarding");
    }
  }, [hasHydrated, isAuthenticated, hasCompletedOnboarding, user, router]);

  if (
    !hasHydrated ||
    !isAuthenticated ||
    !user ||
    !hasCompletedOnboarding ||
    !user.hasCompletedOnboarding
  ) {
    return <ShellLoadingSkeleton />;
  }

  return <AppShell>{children}</AppShell>;
}
