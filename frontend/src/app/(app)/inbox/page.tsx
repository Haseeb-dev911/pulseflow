"use client";

import * as React from "react";
import { Check, CheckCheck, Inbox as InboxIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";

export default function InboxPage() {
  const user = useAuthStore((state) => state.user);
  const notifications = useWorkspaceStore((state) => state.notifications);
  const markNotificationRead = useWorkspaceStore(
    (state) => state.markNotificationRead
  );
  const markAllNotificationsRead = useWorkspaceStore(
    (state) => state.markAllNotificationsRead
  );

  const devUsers = React.useMemo(() => getDevUsers(), []);

  const userNotifications = React.useMemo(
    () =>
      user
        ? notifications.filter((n) => n.recipientId === user.id)
        : notifications,
    [notifications, user]
  );

  const unread = React.useMemo(
    () => userNotifications.filter((n) => !n.isRead),
    [userNotifications]
  );

  const renderList = (items: typeof userNotifications, emptyTitle: string) => {
    if (items.length === 0) {
      return (
        <EmptyState
          icon={InboxIcon}
          title={emptyTitle}
          description="Mentions, task assignments, and status updates routed to your account will appear here."
          actionLabel="Return to Home"
          actionHref="/home"
        />
      );
    }

    return (
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {items.map((item) => {
          const actor = devUsers.find((u) => u.id === item.actorId);
          return (
            <div
              key={item.id}
              className={cn(
                "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                !item.isRead && "bg-accent/25"
              )}
            >
              <div className="flex min-w-0 items-start gap-3">
                <Avatar className="mt-0.5 size-8 shrink-0">
                  <AvatarFallback
                    className="text-xs font-semibold text-white"
                    style={{ backgroundColor: actor?.avatarColor ?? "#6366F1" }}
                  >
                    {actor?.initials ?? "PF"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.isRead && (
                      <span className="size-2 shrink-0 rounded-full bg-primary" />
                    )}
                    <p className="text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {item.entityType}
                    </Badge>
                  </div>
                  <p className="text-[13px] text-muted-foreground">
                    {item.message}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {actor?.name ?? "System"} ·{" "}
                    {new Date(item.createdAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>

              {!item.isRead && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await markNotificationRead(item.id);
                    toast.success("Marked as read");
                  }}
                  className="shrink-0"
                >
                  <Check className="size-3.5" />
                  <span>Mark read</span>
                </Button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inbox"
        description="Mentions, task assignments, and status changes across your active workspace."
        icon={InboxIcon}
        badge="Module 14 · Preview"
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unread.length === 0}
            onClick={async () => {
              await markAllNotificationsRead(user?.id);
              toast.success("All notifications marked as read");
            }}
          >
            <CheckCheck className="size-3.5" />
            <span>Mark all read</span>
          </Button>
        }
      />

      <Tabs defaultValue="unread">
        <TabsList>
          <TabsTrigger value="unread">
            Unread ({unread.length})
          </TabsTrigger>
          <TabsTrigger value="all">
            All ({userNotifications.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="unread" className="mt-4">
          {renderList(unread, "You are caught up")}
        </TabsContent>
        <TabsContent value="all" className="mt-4">
          {renderList(userNotifications, "No notifications yet")}
        </TabsContent>
      </Tabs>
    </div>
  );
}
