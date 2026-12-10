"use client";

import * as React from "react";
import { Check, Shield } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { ROLE_LABELS } from "@/features/permissions";
import { cn } from "@/lib/utils";

export interface DevRoleSwitcherMenuProps {
  onSwitched?: () => void;
}

export function DevRoleSwitcherMenu({ onSwitched }: DevRoleSwitcherMenuProps) {
  const currentUser = useAuthStore((state) => state.user);
  const switchDevUser = useAuthStore((state) => state.switchDevUser);
  const devUsers = React.useMemo(() => getDevUsers(), []);

  const handleSwitch = (userId: string) => {
    const switched = switchDevUser(userId);
    if (switched) {
      toast.success(`Switched to ${switched.name}`, {
        description: `Active role: ${ROLE_LABELS[switched.role]}`,
      });
      onSwitched?.();
    }
  };

  return (
    <div className="space-y-0.5">
      <DropdownMenuLabel className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Shield className="size-3 text-primary" />
          <span>Dev role switcher</span>
        </span>
        <span className="font-mono text-[10px] text-muted-foreground/80">
          Mock RBAC
        </span>
      </DropdownMenuLabel>

      {devUsers.map((preset) => {
        const isActive =
          currentUser?.id === preset.id ||
          (currentUser?.role === preset.role &&
            currentUser?.email === preset.email);

        return (
          <DropdownMenuItem
            key={preset.id}
            onClick={() => handleSwitch(preset.id)}
            className={cn(
              "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 cursor-pointer",
              isActive && "bg-accent/70"
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Avatar className="size-6 shrink-0">
                <AvatarFallback
                  className="text-[10px] font-semibold text-white"
                  style={{ backgroundColor: preset.avatarColor }}
                >
                  {preset.initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-foreground">
                  {preset.name}
                </div>
                <div className="truncate text-[10.5px] text-muted-foreground">
                  {preset.title}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Badge
                variant={isActive ? "default" : "outline"}
                className="h-4 px-1.5 font-mono text-[10px]"
              >
                {preset.role}
              </Badge>
              {isActive && <Check className="size-3.5 text-primary" />}
            </div>
          </DropdownMenuItem>
        );
      })}
    </div>
  );
}
