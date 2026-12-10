import * as React from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { VerifyEmailCard } from "@/features/auth/components/verify-email-card";

export const metadata: Metadata = {
  title: "Verify email — PulseFlow",
  description: "Verify your email address to activate your PulseFlow workspace.",
};

export default function VerifyEmailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-10 w-full" />
        </div>
      }
    >
      <VerifyEmailCard />
    </React.Suspense>
  );
}
