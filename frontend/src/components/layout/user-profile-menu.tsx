"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  ChevronDown,
  LogOut,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { DevRoleSwitcherMenu } from "@/features/navigation/components/dev-role-switcher-menu";
import { ROLE_LABELS, useRole } from "@/features/permissions";

export function UserProfileMenu() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const effectiveRole = useRole() ?? user?.role ?? "MEMBER";

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out");
    router.replace("/login");
  };

  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-2 rounded-full pl-1 pr-2 hover:bg-muted/80"
          aria-label="Open user profile menu"
        >
          <Avatar className="size-6">
            <AvatarFallback
              className="text-[11px] font-semibold text-white"
              style={{ backgroundColor: user.avatarColor }}
            >
              {user.initials}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-28 truncate text-xs font-medium text-foreground sm:inline">
            {user.name}
          </span>
          <Badge
            variant="outline"
            className="hidden h-4 px-1 font-mono text-[9.5px] md:inline-flex"
          >
            {effectiveRole}
          </Badge>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-72 p-1.5">
        <DropdownMenuLabel className="px-2 py-1.5 font-normal">
          <div className="flex items-center gap-2.5">
            <Avatar className="size-9 shrink-0">
              <AvatarFallback
                className="text-xs font-semibold text-white"
                style={{ backgroundColor: user.avatarColor }}
              >
                {user.initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-semibold text-foreground">
                  {user.name}
                </p>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-primary">
                {ROLE_LABELS[effectiveRole]}
              </p>
            </div>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/my-tasks" className="flex items-center gap-2">
            <CheckSquare className="size-3.5 text-muted-foreground" />
            <span>My Tasks</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/settings" className="flex items-center gap-2">
            <Settings className="size-3.5 text-muted-foreground" />
            <span>Workspace settings</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DevRoleSwitcherMenu />

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          onClick={handleLogout}
          className="cursor-pointer"
        >
          <LogOut className="size-3.5" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
