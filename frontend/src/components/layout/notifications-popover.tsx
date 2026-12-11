"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Loader2,
  X,
} from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Notification } from "@/types";

type NotificationWithMeta = Notification & {
  metadata?: {
    invitationId?: string;
    role?: string;
  };
};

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
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const notifications = useWorkspaceStore((state) => state.notifications);
  const members = useWorkspaceStore((state) => state.members);
  const pendingInvitations = useWorkspaceStore(
    (state) => state.pendingInvitations
  );
  const fetchPendingInvitations = useWorkspaceStore(
    (state) => state.fetchPendingInvitations
  );
  const acceptPendingInvitation = useWorkspaceStore(
    (state) => state.acceptPendingInvitation
  );
  const declinePendingInvitation = useWorkspaceStore(
    (state) => state.declinePendingInvitation
  );
  const markNotificationRead = useWorkspaceStore(
    (state) => state.markNotificationRead
  );
  const markAllNotificationsRead = useWorkspaceStore(
    (state) => state.markAllNotificationsRead
  );

  const [open, setOpen] = React.useState(false);
  const [processingInvite, setProcessingInvite] = React.useState<{
    id: string;
    action: "accept" | "decline";
  } | null>(null);

  const userNotifications = React.useMemo(
    () =>
      user
        ? notifications.filter((n) => n.recipientId === user.id)
        : notifications,
    [notifications, user]
  );

  const unreadCount = userNotifications.filter((n) => !n.isRead).length;

  React.useEffect(() => {
    if (
      open &&
      userNotifications.some((n) => n.type === "WORKSPACE_INVITE")
    ) {
      void fetchPendingInvitations().catch(() => {});
    }
  }, [open, userNotifications, fetchPendingInvitations]);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      toast.success("Notification marked as read");
    } catch {
      toast.error("Failed to mark notification as read");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead(user?.id);
      toast.success("All notifications marked as read");
    } catch {
      toast.error("Failed to mark notifications as read");
    }
  };

  const handleAcceptInvite = async (
    invitationId: string,
    workspaceName: string
  ) => {
    setProcessingInvite({ id: invitationId, action: "accept" });
    try {
      await acceptPendingInvitation(invitationId);
      toast.success(`Joined ${workspaceName}`);
      setOpen(false);
      router.push("/home");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not accept invitation."
      );
    } finally {
      setProcessingInvite(null);
    }
  };

  const handleDeclineInvite = async (
    invitationId: string,
    workspaceName: string
  ) => {
    setProcessingInvite({ id: invitationId, action: "decline" });
    try {
      await declinePendingInvitation(invitationId);
      toast.info(`Declined invitation to ${workspaceName}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not decline invitation."
      );
    } finally {
      setProcessingInvite(null);
    }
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
                <Badge
                  variant="secondary"
                  className="h-5 px-1.5 font-mono text-[10.5px]"
                >
                  {unreadCount} new
                </Badge>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void handleMarkAllRead()}
              disabled={
                userNotifications.every((n) => n.isRead) ||
                userNotifications.length === 0
              }
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="size-3.5" />
              <span>Mark all read</span>
            </Button>
          </div>

          <div className="flex items-center justify-between border-b border-border bg-muted/30 px-3.5 py-1.5">
            <span className="text-xs font-medium text-foreground">
              For you ({userNotifications.length})
            </span>
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {userNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-foreground">
                  No notifications here
                </p>
                <p className="mt-1 text-[11.5px] text-muted-foreground">
                  Mentions, task assignments, and status updates appear here.
                </p>
              </div>
            ) : (
              userNotifications.map((rawItem) => {
                const item = rawItem as NotificationWithMeta;
                const actor = members.find(
                  (m) => m.userId === item.actorId
                )?.user;
                const actorName = actor?.name ?? "System";
                const actorInitials = actor?.initials ?? "PF";
                const invitationId =
                  typeof item.metadata?.invitationId === "string"
                    ? item.metadata.invitationId
                    : undefined;
                const matchingInvite =
                  item.type === "WORKSPACE_INVITE" && invitationId
                    ? pendingInvitations.find((inv) => inv.id === invitationId)
                    : undefined;
                const isAccepting =
                  matchingInvite &&
                  processingInvite?.id === matchingInvite.id &&
                  processingInvite.action === "accept";
                const isDeclining =
                  matchingInvite &&
                  processingInvite?.id === matchingInvite.id &&
                  processingInvite.action === "decline";

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-start justify-between gap-2.5 px-3.5 py-2.5 transition-colors",
                      !item.isRead && "bg-accent/35"
                    )}
                  >
                    <Avatar className="mt-0.5 size-6 shrink-0">
                      <AvatarFallback
                        className="text-[10px] font-semibold text-white"
                        style={{
                          backgroundColor: actor?.avatarColor ?? "#6366F1",
                        }}
                      >
                        {actorInitials}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1 space-y-1">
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

                      {item.type === "WORKSPACE_INVITE" && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {matchingInvite ? (
                            <>
                              <Button
                                type="button"
                                size="xs"
                                disabled={processingInvite !== null}
                                onClick={() =>
                                  void handleAcceptInvite(
                                    matchingInvite.id,
                                    matchingInvite.workspaceName
                                  )
                                }
                                className="h-6 px-2 text-[11px]"
                              >
                                {isAccepting ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <Check className="size-3" />
                                )}
                                <span>Accept</span>
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={processingInvite !== null}
                                onClick={() =>
                                  void handleDeclineInvite(
                                    matchingInvite.id,
                                    matchingInvite.workspaceName
                                  )
                                }
                                className="h-6 px-2 text-[11px]"
                              >
                                {isDeclining ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <X className="size-3" />
                                )}
                                <span>Decline</span>
                              </Button>
                            </>
                          ) : (
                            <Link
                              href="/inbox"
                              onClick={() => setOpen(false)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                            >
                              <span>View invitation in Inbox</span>
                              <ArrowRight className="size-3" />
                            </Link>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-0.5 text-[10.5px] text-muted-foreground">
                        <span>{actorName}</span>
                        <span>{formatRelativeTime(item.createdAt)}</span>
                      </div>
                    </div>

                    {!item.isRead && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleMarkRead(item.id)}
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
