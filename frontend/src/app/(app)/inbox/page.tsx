"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCheck,
  Inbox as InboxIcon,
  MailCheck,
  MessageSquare,
  Plus,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { ROLE_LABELS } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { getSocketClient } from "@/lib/socket-client";
import { cn } from "@/lib/utils";
import type { PendingUserInvitation } from "@/types/workspace";

export default function InboxPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const members = useWorkspaceStore((state) => state.members);
  const notifications = useWorkspaceStore((state) => state.notifications);
  const pendingInvitations = useWorkspaceStore(
    (state) => state.pendingInvitations
  );
  const chatRooms = useWorkspaceStore((state) => state.chatRooms);
  const activeChatRoomId = useWorkspaceStore(
    (state) => state.activeChatRoomId
  );
  const chatMessagesByRoomId = useWorkspaceStore(
    (state) => state.chatMessagesByRoomId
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
  const fetchChatRooms = useWorkspaceStore((state) => state.fetchChatRooms);
  const openDirectChatRoom = useWorkspaceStore(
    (state) => state.openDirectChatRoom
  );
  const setActiveChatRoomId = useWorkspaceStore(
    (state) => state.setActiveChatRoomId
  );
  const fetchChatMessages = useWorkspaceStore(
    (state) => state.fetchChatMessages
  );
  const sendChatMessage = useWorkspaceStore((state) => state.sendChatMessage);

  const [activeTab, setActiveTab] = React.useState("messages");
  const [busyInvitationId, setBusyInvitationId] = React.useState<string | null>(
    null
  );
  const [newChatOpen, setNewChatOpen] = React.useState(false);
  const [memberSearch, setMemberSearch] = React.useState("");
  const [openingMemberId, setOpeningMemberId] = React.useState<string | null>(
    null
  );
  const [messageInput, setMessageInput] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [typingUserByRoom, setTypingUserByRoom] = React.useState<
    Record<string, boolean>
  >({});
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    void fetchPendingInvitations().catch(() => undefined);
  }, [fetchPendingInvitations]);

  React.useEffect(() => {
    if (!activeWorkspaceId) return;
    void fetchChatRooms(activeWorkspaceId).catch(() => undefined);
  }, [activeWorkspaceId, fetchChatRooms]);

  // Load messages & join socket chat room whenever active room changes
  React.useEffect(() => {
    if (!activeWorkspaceId || !activeChatRoomId) return;
    void fetchChatMessages(activeChatRoomId, activeWorkspaceId).catch(
      () => undefined
    );

    const socket = getSocketClient();
    socket.emit("chat:join", activeChatRoomId);

    const handleTyping = (payload: {
      roomId?: string;
      userId?: string;
      isTyping?: boolean;
    }) => {
      if (
        !payload?.roomId ||
        payload.roomId !== activeChatRoomId ||
        payload.userId === user?.id
      ) {
        return;
      }
      setTypingUserByRoom((prev) => ({
        ...prev,
        [payload.roomId!]: Boolean(payload.isTyping),
      }));
    };

    socket.on("chat:typing", handleTyping);
    return () => {
      socket.emit("chat:leave", activeChatRoomId);
      socket.off("chat:typing", handleTyping);
    };
  }, [activeWorkspaceId, activeChatRoomId, fetchChatMessages, user?.id]);

  const activeMessages = React.useMemo(
    () => (activeChatRoomId ? (chatMessagesByRoomId[activeChatRoomId] ?? []) : []),
    [activeChatRoomId, chatMessagesByRoomId]
  );

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages.length, activeChatRoomId]);

  const otherWorkspaceMembers = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (!m.user || (user && m.userId === user.id)) return false;
      if (!q) return true;
      return (
        m.user.name.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        (m.user.title ?? "").toLowerCase().includes(q)
      );
    });
  }, [members, user, memberSearch]);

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

  const activeRoom = React.useMemo(
    () => chatRooms.find((r) => r.id === activeChatRoomId) ?? null,
    [chatRooms, activeChatRoomId]
  );

  const getOtherParticipant = React.useCallback(
    (room: (typeof chatRooms)[number]) => {
      const other = room.participants.find((p) => p.id !== user?.id);
      if (other) return other;
      const fallbackMember = members.find(
        (m) => m.userId !== user?.id && room.participantIds.includes(m.userId)
      )?.user;
      return (
        fallbackMember ?? {
          id: "",
          name: "Workspace Member",
          email: "",
          avatarColor: "#6366F1",
          initials: "PF",
        }
      );
    },
    [user?.id, members]
  );

  const handleStartConversation = async (targetUserId: string) => {
    if (!activeWorkspaceId) return;
    setOpeningMemberId(targetUserId);
    try {
      const room = await openDirectChatRoom(targetUserId, activeWorkspaceId);
      setActiveChatRoomId(room.id);
      setActiveTab("messages");
      setNewChatOpen(false);
      await fetchChatMessages(room.id, activeWorkspaceId);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start conversation."
      );
    } finally {
      setOpeningMemberId(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !activeChatRoomId) return;
    const text = messageInput.trim();
    if (!text) return;

    setIsSending(true);
    try {
      setMessageInput("");
      getSocketClient().emit("chat:typing", {
        roomId: activeChatRoomId,
        isTyping: false,
      });
      await sendChatMessage(activeChatRoomId, text, activeWorkspaceId);
    } catch (err) {
      setMessageInput(text);
      toast.error(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleMessageDraftChange = (value: string) => {
    setMessageInput(value);
    if (!activeChatRoomId) return;
    const socket = getSocketClient();
    socket.emit("chat:typing", {
      roomId: activeChatRoomId,
      isTyping: value.trim().length > 0,
    });
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      socket.emit("chat:typing", {
        roomId: activeChatRoomId,
        isTyping: false,
      });
    }, 1500);
  };

  const handleAcceptInvite = async (invitation: PendingUserInvitation) => {
    setBusyInvitationId(invitation.id);
    try {
      await acceptPendingInvitation(invitation.id);
      toast.success(`Joined ${invitation.workspaceName}`);
      router.push("/home");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not accept invitation."
      );
    } finally {
      setBusyInvitationId(null);
    }
  };

  const handleDeclineInvite = async (invitation: PendingUserInvitation) => {
    setBusyInvitationId(invitation.id);
    try {
      await declinePendingInvitation(invitation.id);
      toast.success(`Declined invitation to ${invitation.workspaceName}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not decline invitation."
      );
    } finally {
      setBusyInvitationId(null);
    }
  };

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
          const actor = members.find((m) => m.userId === item.actorId)?.user;
          const rawMeta = (
            item as { metadata?: { invitationId?: string } }
          ).metadata;
          const matchedInvite =
            item.type === "WORKSPACE_INVITE"
              ? (pendingInvitations.find(
                  (inv) => inv.id === rawMeta?.invitationId
                ) ??
                pendingInvitations.find(
                  (inv) => inv.workspaceId === item.workspaceId
                ))
              : undefined;
          const isInviteBusy =
            matchedInvite !== undefined && busyInvitationId === matchedInvite.id;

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

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {matchedInvite && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isInviteBusy}
                      onClick={() => handleAcceptInvite(matchedInvite)}
                    >
                      <Check className="size-3.5" />
                      <span>{isInviteBusy ? "Joining..." : "Accept"}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isInviteBusy}
                      onClick={() => handleDeclineInvite(matchedInvite)}
                    >
                      <X className="size-3.5" />
                      <span>Decline</span>
                    </Button>
                  </>
                )}

                {!item.isRead && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await markNotificationRead(item.id);
                        toast.success("Marked as read");
                      } catch (err) {
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : "Could not mark notification as read."
                        );
                      }
                    }}
                    className="shrink-0"
                  >
                    <Check className="size-3.5" />
                    <span>Mark read</span>
                  </Button>
                )}
              </div>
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
        description="Direct team messages, workspace invitations, task assignments, and real-time notifications."
        icon={InboxIcon}
        badge="Messages & Alerts"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setNewChatOpen(true)}
            >
              <Plus className="size-3.5" />
              <span>New message</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={unread.length === 0}
              onClick={async () => {
                try {
                  await markAllNotificationsRead(user?.id);
                  toast.success("All notifications marked as read");
                } catch (err) {
                  toast.error(
                    err instanceof Error
                      ? err.message
                      : "Could not mark notifications as read."
                  );
                }
              }}
            >
              <CheckCheck className="size-3.5" />
              <span>Mark all read</span>
            </Button>
          </div>
        }
      />

      {pendingInvitations.length > 0 && (
        <section className="rounded-xl border border-primary/30 bg-card shadow-2xs">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <MailCheck className="size-4 text-primary" />
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Pending Workspace Invitations ({pendingInvitations.length})
              </h2>
            </div>
            <Badge variant="secondary" className="text-[11px]">
              Action required
            </Badge>
          </div>
          <div className="divide-y divide-border">
            {pendingInvitations.map((inv) => {
              const isBusy = busyInvitationId === inv.id;
              return (
                <div
                  key={inv.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: inv.workspaceLogoColor }}
                    >
                      {inv.workspaceLogoInitials}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {inv.workspaceName}
                        </span>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10.5px]"
                        >
                          {ROLE_LABELS[inv.role]}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Invited by {inv.inviterName}
                        {inv.inviterTitle ? ` (${inv.inviterTitle})` : ""} ·
                        Expires{" "}
                        {new Date(inv.expiresAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pl-12 sm:pl-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleAcceptInvite(inv)}
                    >
                      <Check className="size-3.5" />
                      <span>{isBusy ? "Joining..." : "Accept"}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleDeclineInvite(inv)}
                    >
                      <X className="size-3.5" />
                      <span>Decline</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="messages">
            <MessageSquare className="mr-1.5 size-3.5" />
            Messages ({chatRooms.length})
          </TabsTrigger>
          <TabsTrigger value="unread">Unread ({unread.length})</TabsTrigger>
          <TabsTrigger value="all">
            All ({userNotifications.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="messages" className="mt-4">
          <div className="grid min-h-[480px] overflow-hidden rounded-xl border border-border bg-card md:grid-cols-[290px_1fr]">
            {/* Left Sidebar: Conversations + Workspace Members */}
            <div className="flex flex-col border-b border-border md:border-r md:border-b-0">
              <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Conversations
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label="Start conversation with a workspace member"
                  title="Start a conversation"
                  onClick={() => setNewChatOpen(true)}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>

              <div className="flex-1 divide-y divide-border overflow-y-auto">
                {chatRooms.length > 0 && (
                  <div className="divide-y divide-border">
                    {chatRooms.map((room) => {
                      const other = getOtherParticipant(room);
                      const isSelected = room.id === activeChatRoomId;

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => setActiveChatRoomId(room.id)}
                          className={cn(
                            "flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors",
                            isSelected ? "bg-accent" : "hover:bg-muted/50"
                          )}
                        >
                          <Avatar className="size-8 shrink-0">
                            <AvatarFallback
                              className="text-xs font-semibold text-white"
                              style={{
                                backgroundColor:
                                  other.avatarColor ?? "#6366F1",
                              }}
                            >
                              {other.initials ?? "PF"}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-medium text-foreground">
                                {other.name}
                              </span>
                              {room.lastMessageAt && (
                                <span className="shrink-0 text-[10px] text-muted-foreground">
                                  {new Date(
                                    room.lastMessageAt
                                  ).toLocaleTimeString("en-US", {
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted-foreground">
                              {room.lastMessageText || "No messages yet"}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* All Workspace Members quick-start list */}
                <div className="p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Users className="size-3" />
                      <span>Workspace Members</span>
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {otherWorkspaceMembers.length}
                    </span>
                  </div>
                  {otherWorkspaceMembers.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Invite teammates in People to start chatting.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {members
                        .filter((m) => m.user && (!user || m.userId !== user.id))
                        .map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            disabled={openingMemberId === member.userId}
                            onClick={() =>
                              void handleStartConversation(member.userId)
                            }
                            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60"
                          >
                            <Avatar className="size-6 shrink-0">
                              <AvatarFallback
                                className="text-[10px] font-semibold text-white"
                                style={{
                                  backgroundColor:
                                    member.user?.avatarColor ?? "#6366F1",
                                }}
                              >
                                {member.user?.initials ?? "PF"}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium text-foreground">
                                {member.user?.name}
                              </div>
                              <div className="truncate text-[10.5px] text-muted-foreground">
                                {ROLE_LABELS[member.role]}
                              </div>
                            </div>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Panel: Active Chat Room */}
            <div className="flex flex-col">
              {!activeRoom ? (
                <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                  <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <MessageSquare className="size-5" />
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Select a member to start chatting
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Click any workspace member on the left or press the + button
                    to open a real-time 1-on-1 chat room.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-4"
                    onClick={() => setNewChatOpen(true)}
                  >
                    <Plus className="size-3.5" />
                    <span>Pick a workspace member</span>
                  </Button>
                </div>
              ) : (
                <>
                  {(() => {
                    const peer = getOtherParticipant(activeRoom);
                    return (
                      <div className="flex items-center justify-between border-b border-border px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8">
                            <AvatarFallback
                              className="text-xs font-semibold text-white"
                              style={{
                                backgroundColor: peer.avatarColor ?? "#6366F1",
                              }}
                            >
                              {peer.initials ?? "PF"}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="text-sm font-semibold text-foreground">
                              {peer.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {typingUserByRoom[activeRoom.id]
                                ? "Typing..."
                                : peer.title || peer.email || "Direct message"}
                            </div>
                          </div>
                        </div>
                        <Badge variant="outline" className="text-[10.5px]">
                          Direct message
                        </Badge>
                      </div>
                    );
                  })()}

                  <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[380px]">
                    {activeMessages.length === 0 ? (
                      <div className="py-12 text-center text-xs text-muted-foreground">
                        Say hello to start your conversation!
                      </div>
                    ) : (
                      activeMessages.map((msg) => {
                        const isMine = user ? msg.senderId === user.id : false;
                        return (
                          <div
                            key={msg.id}
                            className={cn(
                              "flex flex-col",
                              isMine ? "items-end" : "items-start"
                            )}
                          >
                            <div
                              className={cn(
                                "max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-2xs",
                                isMine
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-muted text-foreground"
                              )}
                            >
                              <p className="whitespace-pre-wrap break-words">
                                {msg.content}
                              </p>
                            </div>
                            <span className="mt-1 px-1 text-[10px] text-muted-foreground">
                              {new Date(msg.createdAt).toLocaleTimeString(
                                "en-US",
                                {
                                  hour: "numeric",
                                  minute: "2-digit",
                                }
                              )}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendMessage}
                    className="flex items-center gap-2 border-t border-border p-3"
                  >
                    <Input
                      value={messageInput}
                      onChange={(e) => handleMessageDraftChange(e.target.value)}
                      placeholder="Write a message..."
                      disabled={isSending}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isSending || !messageInput.trim()}
                    >
                      <Send className="size-3.5" />
                      <span>Send</span>
                    </Button>
                  </form>
                </>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="unread" className="mt-4">
          {renderList(unread, "You are caught up")}
        </TabsContent>
        <TabsContent value="all" className="mt-4">
          {renderList(userNotifications, "No notifications yet")}
        </TabsContent>
      </Tabs>

      {/* Plus (+) Workspace Members Picker Dialog */}
      <Dialog open={newChatOpen} onOpenChange={setNewChatOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Start a conversation</DialogTitle>
            <DialogDescription>
              Choose any member in this workspace to open a private chat room.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search workspace members..."
                className="pl-8"
              />
            </div>

            <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {otherWorkspaceMembers.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  No matching workspace members found.
                </div>
              ) : (
                otherWorkspaceMembers.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    disabled={openingMemberId === member.userId}
                    onClick={() => void handleStartConversation(member.userId)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-8 shrink-0">
                        <AvatarFallback
                          className="text-xs font-semibold text-white"
                          style={{
                            backgroundColor:
                              member.user?.avatarColor ?? "#6366F1",
                          }}
                        >
                          {member.user?.initials ?? "PF"}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {member.user?.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {member.user?.email}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-[10.5px]">
                      {ROLE_LABELS[member.role]}
                    </Badge>
                  </button>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
