"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Role } from "@/types";

const ROLE_BADGE_TONES: Record<Role, string> = {
  OWNER: "border-primary/30 bg-primary/10 text-primary",
  ADMIN: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  MANAGER:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  MEMBER:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  GUEST: "border-border bg-muted text-muted-foreground",
};

/**
 * Compact Development User Switcher panel for instant RBAC testing across
 * OWNER, ADMIN, MANAGER, MEMBER, and GUEST personas.
 */
export function DevUserSwitcher({ className }: { className?: string }) {
  const router = useRouter();
  const switchDevUser = useAuthStore((s) => s.switchDevUser);
  const activeUserId = useAuthStore((s) => s.user?.id);
  const initializeWorkspaces = useWorkspaceStore((s) => s.initializeWorkspaces);

  const presets = React.useMemo(() => getDevUsers(), []);

  async function handleSelectUser(userId: string) {
    const nextUser = switchDevUser(userId);
    if (!nextUser) {
      toast.error("Unable to switch to mock user.");
      return;
    }

    toast.success(`Signed in as ${nextUser.name}`, {
      description: `Active role: ${nextUser.role}`,
    });

    await initializeWorkspaces();
    router.push(nextUser.hasCompletedOnboarding ? "/home" : "/onboarding");
  }

  return (
    <section
      aria-label="Development user switcher"
      className={cn(
        "rounded-xl border border-border bg-card p-3.5 shadow-xs",
        className
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-primary" />
          <h2 className="text-xs font-semibold text-foreground">
            Development User Switcher
          </h2>
        </div>
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
          MOCK RBAC
        </span>
      </div>

      <div className="grid gap-1.5">
        {presets.map((preset) => {
          const isActive = activeUserId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => void handleSelectUser(preset.id)}
              className={cn(
                "group flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "border-primary/40 bg-primary/5"
                  : "border-transparent bg-background hover:border-border hover:bg-muted/50"
              )}
            >
              <Avatar size="sm">
                <AvatarFallback
                  style={{ backgroundColor: preset.avatarColor }}
                  className="text-white"
                >
                  {preset.initials}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-foreground">
                    {preset.name}
                  </span>
                  {isActive && (
                    <span className="text-[10px] font-medium text-primary">
                      Active
                    </span>
                  )}
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  {preset.email}
                </p>
              </div>

              <Badge
                variant="outline"
                className={cn(
                  "h-5 rounded-md px-1.5 font-mono text-[10px] font-medium",
                  ROLE_BADGE_TONES[preset.role]
                )}
              >
                {preset.role}
              </Badge>

              <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
