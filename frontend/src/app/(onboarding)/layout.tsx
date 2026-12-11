"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AuthThemeToggle,
  PulseFlowBrand,
} from "@/features/auth/components/auth-ui-primitives";
import { useAuthStore } from "@/features/auth/store/auth-store";

export default function OnboardingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const router = useRouter();
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const sessionExpired = useAuthStore((s) => s.sessionExpired);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);
  const clearSessionExpired = useAuthStore((s) => s.clearSessionExpired);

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
      params.set("next", "/onboarding");
      router.replace(`/login?${params.toString()}`);
      return;
    }

    if (!user.emailVerified) {
      router.replace(
        `/verify-email?email=${encodeURIComponent(user.email)}`
      );
    }
  }, [
    hasHydrated,
    isBootstrapping,
    isAuthenticated,
    sessionExpired,
    user,
    router,
    clearSessionExpired,
  ]);

  async function handleSignOut() {
    await logout();
    toast.success("Signed out");
    router.replace("/login");
  }

  if (
    !hasHydrated ||
    isBootstrapping ||
    !isAuthenticated ||
    !user ||
    !user.emailVerified
  ) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <header className="flex h-14 items-center justify-between border-b border-border bg-card px-6">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-8 w-24" />
        </header>
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-2xl space-y-4 rounded-xl border border-border bg-card p-6">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-80" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-8">
        <PulseFlowBrand href="/onboarding" size="sm" />

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1 sm:flex">
            <Avatar size="sm">
              <AvatarFallback
                style={{ backgroundColor: user.avatarColor }}
                className="text-white"
              >
                {user.initials}
              </AvatarFallback>
            </Avatar>
            <div className="leading-tight">
              <p className="text-xs font-medium text-foreground">{user.name}</p>
              <p className="text-[11px] text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <AuthThemeToggle />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="size-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </Button>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-2xl">{children}</div>
      </main>
    </div>
  );
}
