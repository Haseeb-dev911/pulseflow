import * as React from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { AcceptInvitationCard } from "@/features/auth/components/accept-invitation-card";

export const metadata: Metadata = {
  title: "Accept invitation — PulseFlow",
  description: "Join an existing PulseFlow workspace via team invitation.",
};

export default function AcceptInvitationPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-10 w-full" />
        </div>
      }
    >
      <AcceptInvitationCard />
    </React.Suspense>
  );
}
