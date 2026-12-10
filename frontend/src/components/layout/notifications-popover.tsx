"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NotificationsPopover() {
  const user = useAuthStore((state) => state.user);
  const notifications = useWorkspaceStore((state) => state.notifications);
  const markNotificationRead = useWorkspaceStore(
    (state) => state.markNotificationRead
  );
  const markAllNotificationsRead = useWorkspaceStore(
    (state) => state.markAllNotificationsRead
  );

  const [open, setOpen] = React.useState(false);
  const [scope, setScope] = React.useState<"mine" | "all">("mine");

  const devUsers = React.useMemo(() => getDevUsers(), []);

  const userNotifications = React.useMemo(
    () =>
      user
        ? notifications.filter((n) => n.recipientId === user.id)
        : notifications,
    [notifications, user]
  );

  const displayedNotifications =
    scope === "mine" ? userNotifications : notifications;

  const unreadCount = userNotifications.filter((n) => !n.isRead).length;

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(id);
    toast.success("Notification marked as read");
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead(scope === "mine" ? user?.id : undefined);
    toast.success("All notifications marked as read");
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverPrimitive.Trigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative text-muted-foreground hover:text-foreground"
            >
              <Bell className="size-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-semibold text-primary-foreground">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </PopoverPrimitive.Trigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">Notifications</TooltipContent>
      </Tooltip>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          className="z-50 w-88 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="font-heading text-sm font-semibold">
                Notifications
              </span>
              {unreadCount > 0 && (
                <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10.5px]">
                  {unreadCount} new
                </Badge>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleMarkAllRead}
              disabled={
                displayedNotifications.every((n) => n.isRead) ||
                displayedNotifications.length === 0
              }
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="size-3.5" />
              <span>Mark all read</span>
            </Button>
          </div>

          <div className="flex items-center gap-1 border-b border-border bg-muted/30 px-3 py-1.5">
            <button
              type="button"
              onClick={() => setScope("mine")}
              className={cn(
                "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                scope === "mine"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              For you ({userNotifications.length})
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={cn(
                "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                scope === "all"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Workspace ({notifications.length})
            </button>
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {displayedNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-foreground">
                  No notifications here
                </p>
                <p className="mt-1 text-[11.5px] text-muted-foreground">
                  Mentions, task assignments, and status updates appear here.
                </p>
              </div>
            ) : (
              displayedNotifications.map((item) => {
                const actor = devUsers.find((u) => u.id === item.actorId);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-start justify-between gap-2.5 px-3.5 py-2.5 transition-colors",
                      !item.isRead && "bg-accent/35"
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {!item.isRead && (
                          <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                        )}
                        <p className="truncate text-xs font-medium text-foreground">
                          {item.title}
                        </p>
                      </div>
                      <p className="line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                        {item.message}
                      </p>
                      <div className="flex items-center gap-2 pt-0.5 text-[10.5px] text-muted-foreground">
                        <span>{actor?.name ?? "System"}</span>
                        <span>{formatRelativeTime(item.createdAt)}</span>
                      </div>
                    </div>
                    {!item.isRead && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleMarkRead(item.id)}
                        aria-label={`Mark "${item.title}" as read`}
                        className="shrink-0 text-muted-foreground hover:text-foreground"
                      >
                        <Check className="size-3.5" />
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-border bg-muted/30 px-3.5 py-2 text-right">
            <Link
              href="/inbox"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Open Inbox
            </Link>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
