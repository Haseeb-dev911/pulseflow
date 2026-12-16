"use client";

import * as React from "react";
import { toast } from "sonner";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermission } from "@/features/permissions";
import type { ChatMessage, ChatRoom } from "@/features/workspace/services/chat-service";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { API_BASE_URL, apiClient } from "@/lib/api-client";
import { disconnectSocketClient, getSocketClient } from "@/lib/socket-client";
import type {
  Document,
  Form,
  Goal,
  Notification,
  RecurringTaskSeries,
  Task,
  TimeEntry,
  WorkspaceMember,
} from "@/types";
import type { MemberTag } from "@/types/workspace";

export function SocketSyncProvider() {
  const user = useAuthStore((state) => state.user);
  const canTrackTime = usePermission("time:track");
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const activeTimer = useWorkspaceStore((state) => state.activeTimer);
  const fetchActiveTimer = useWorkspaceStore((state) => state.fetchActiveTimer);

  const upsertTaskFromSocket = useWorkspaceStore(
    (state) => state.upsertTaskFromSocket
  );
  const applyReorderedTasksFromSocket = useWorkspaceStore(
    (state) => state.applyReorderedTasksFromSocket
  );
  const removeTaskFromSocket = useWorkspaceStore(
    (state) => state.removeTaskFromSocket
  );
  const prependNotificationFromSocket = useWorkspaceStore(
    (state) => state.prependNotificationFromSocket
  );
  const syncTimeEntryFromSocket = useWorkspaceStore(
    (state) => state.syncTimeEntryFromSocket
  );
  const syncChatRoomFromSocket = useWorkspaceStore(
    (state) => state.syncChatRoomFromSocket
  );
  const receiveChatMessageFromSocket = useWorkspaceStore(
    (state) => state.receiveChatMessageFromSocket
  );
  const upsertDocFromSocket = useWorkspaceStore(
    (state) => state.upsertDocFromSocket
  );
  const removeDocFromSocket = useWorkspaceStore(
    (state) => state.removeDocFromSocket
  );
  const upsertGoalFromSocket = useWorkspaceStore(
    (state) => state.upsertGoalFromSocket
  );
  const removeGoalFromSocket = useWorkspaceStore(
    (state) => state.removeGoalFromSocket
  );
  const upsertFormFromSocket = useWorkspaceStore(
    (state) => state.upsertFormFromSocket
  );
  const removeFormFromSocket = useWorkspaceStore(
    (state) => state.removeFormFromSocket
  );
  const upsertMemberFromSocket = useWorkspaceStore(
    (state) => state.upsertMemberFromSocket
  );
  const upsertMemberTagFromSocket = useWorkspaceStore(
    (state) => state.upsertMemberTagFromSocket
  );
  const removeMemberTagFromSocket = useWorkspaceStore(
    (state) => state.removeMemberTagFromSocket
  );
  const upsertRecurringSeriesFromSocket = useWorkspaceStore(
    (state) => state.upsertRecurringSeriesFromSocket
  );
  const removeRecurringSeriesFromSocket = useWorkspaceStore(
    (state) => state.removeRecurringSeriesFromSocket
  );

  // Hydrate any running timer from DB on mount / workspace change
  React.useEffect(() => {
    if (!user || !activeWorkspaceId || !canTrackTime) return;
    void fetchActiveTimer(activeWorkspaceId).catch(() => undefined);
  }, [user, activeWorkspaceId, canTrackTime, fetchActiveTimer]);

  // Keep timer running across all routes; automatically stop & persist to DB when tab closes
  const activeTimerRef = React.useRef<{
    timerId: string;
    workspaceId: string;
  } | null>(null);

  React.useEffect(() => {
    activeTimerRef.current =
      activeTimer && activeWorkspaceId
        ? { timerId: activeTimer.id, workspaceId: activeWorkspaceId }
        : null;
  }, [activeTimer, activeWorkspaceId]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const handleTabClose = () => {
      const current = activeTimerRef.current;
      if (!current) return;

      const csrf = apiClient.getCsrfToken();
      const url = `${API_BASE_URL}/workspaces/${current.workspaceId}/time-entries/${current.timerId}/stop`;

      try {
        void fetch(url, {
          method: "POST",
          keepalive: true,
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "X-CSRF-Token": csrf } : {}),
          },
        });
      } catch {
        // Best-effort keepalive request on tab close
      }
    };

    window.addEventListener("pagehide", handleTabClose);
    return () => {
      window.removeEventListener("pagehide", handleTabClose);
    };
  }, []);

  React.useEffect(() => {
    if (!user) {
      disconnectSocketClient();
      return;
    }

    const socket = getSocketClient();

    const handleConnect = () => {
      if (activeWorkspaceId) {
        socket.emit("workspace:join", activeWorkspaceId);
      }
    };

    const handleTaskCreated = (payload: { task?: Task }) => {
      if (payload?.task) upsertTaskFromSocket(payload.task);
    };

    const handleTaskUpdated = (payload: { task?: Task }) => {
      if (payload?.task) upsertTaskFromSocket(payload.task);
    };

    const handleTaskReordered = (payload: {
      task?: Task;
      orderedTaskIds?: string[];
    }) => {
      if (payload?.task && Array.isArray(payload.orderedTaskIds)) {
        applyReorderedTasksFromSocket({
          task: payload.task,
          orderedTaskIds: payload.orderedTaskIds,
        });
      }
    };

    const handleTaskAssigned = (payload: { task?: Task }) => {
      if (payload?.task) upsertTaskFromSocket(payload.task);
    };

    const handleTaskDeleted = (payload: { taskId?: string }) => {
      if (payload?.taskId) removeTaskFromSocket(payload.taskId);
    };

    const handleNotificationNew = (payload: { notification?: Notification }) => {
      if (!payload?.notification) return;
      prependNotificationFromSocket(payload.notification);
      toast.info(payload.notification.title, {
        description: payload.notification.message,
      });
    };

    const handleTimerStarted = (payload: { timeEntry?: TimeEntry }) => {
      if (!payload?.timeEntry) return;
      syncTimeEntryFromSocket({
        type: "started",
        timeEntry: payload.timeEntry,
        currentUserId: user.id,
      });
    };

    const handleTimerStopped = (payload: {
      timeEntry?: TimeEntry;
      taskLoggedMinutes?: number;
    }) => {
      if (!payload?.timeEntry) return;
      syncTimeEntryFromSocket({
        type: "stopped",
        timeEntry: payload.timeEntry,
        taskLoggedMinutes: payload.taskLoggedMinutes,
        currentUserId: user.id,
      });
    };

    const handleTimeEntryCreated = (payload: {
      timeEntry?: TimeEntry;
      taskLoggedMinutes?: number;
    }) => {
      if (!payload?.timeEntry) return;
      syncTimeEntryFromSocket({
        type: "created",
        timeEntry: payload.timeEntry,
        taskLoggedMinutes: payload.taskLoggedMinutes,
        currentUserId: user.id,
      });
    };

    const handleTimeEntryDeleted = (payload: {
      entryId?: string;
      taskId?: string;
      taskLoggedMinutes?: number;
    }) => {
      if (!payload?.entryId) return;
      syncTimeEntryFromSocket({
        type: "deleted",
        entryId: payload.entryId,
        taskId: payload.taskId,
        taskLoggedMinutes: payload.taskLoggedMinutes,
        currentUserId: user.id,
      });
    };

    const handleChatRoom = (payload: { room?: ChatRoom }) => {
      if (payload?.room) syncChatRoomFromSocket(payload.room);
    };

    const handleChatMessage = (payload: {
      roomId?: string;
      message?: ChatMessage;
      room?: ChatRoom;
    }) => {
      if (!payload?.roomId || !payload?.message) return;
      receiveChatMessageFromSocket({
        roomId: payload.roomId,
        message: payload.message,
        room: payload.room,
      });
    };

    const handleDocUpsert = (payload: { doc?: Document }) => {
      if (payload?.doc) upsertDocFromSocket(payload.doc);
    };

    const handleDocDeleted = (payload: { doc?: Document; docId?: string }) => {
      const targetId = payload?.doc?.id ?? payload?.docId;
      if (targetId) removeDocFromSocket(targetId);
    };

    const handleGoalUpsert = (payload: { goal?: Goal }) => {
      if (payload?.goal) upsertGoalFromSocket(payload.goal);
    };

    const handleGoalDeleted = (payload: { goal?: Goal; goalId?: string }) => {
      const targetId = payload?.goal?.id ?? payload?.goalId;
      if (targetId) removeGoalFromSocket(targetId);
    };

    const handleFormUpsert = (payload: { form?: Form }) => {
      if (payload?.form) upsertFormFromSocket(payload.form);
    };

    const handleFormDeleted = (payload: { form?: Form; formId?: string }) => {
      const targetId = payload?.form?.id ?? payload?.formId;
      if (targetId) removeFormFromSocket(targetId);
    };

    const handleFormSubmission = (payload: {
      formId?: string;
      formTitle?: string;
      source?: string;
    }) => {
      if (payload?.formTitle) {
        toast.info(`New submission on "${payload.formTitle}"`, {
          description:
            payload.source === "PUBLIC"
              ? "Submitted via public intake form."
              : "Submitted by workspace member.",
        });
      }
    };

    const handleMemberUpdated = (payload: { member?: WorkspaceMember }) => {
      if (payload?.member) upsertMemberFromSocket(payload.member);
    };

    const handleMemberTagUpsert = (payload: { tag?: MemberTag }) => {
      if (payload?.tag) upsertMemberTagFromSocket(payload.tag);
    };

    const handleMemberTagDeleted = (payload: { tagId?: string }) => {
      if (payload?.tagId) removeMemberTagFromSocket(payload.tagId);
    };

    const handleRecurrenceUpsert = (payload: { series?: RecurringTaskSeries }) => {
      if (payload?.series) upsertRecurringSeriesFromSocket(payload.series);
    };

    const handleRecurrenceDeleted = (payload: {
      seriesId?: string;
      deleteOccurrences?: boolean;
    }) => {
      if (payload?.seriesId) {
        removeRecurringSeriesFromSocket(
          payload.seriesId,
          payload.deleteOccurrences
        );
      }
    };

    socket.on("connect", handleConnect);
    socket.on("task:created", handleTaskCreated);
    socket.on("task:updated", handleTaskUpdated);
    socket.on("task:reordered", handleTaskReordered);
    socket.on("task:assigned", handleTaskAssigned);
    socket.on("task:deleted", handleTaskDeleted);
    socket.on("notification:new", handleNotificationNew);
    socket.on("timer:started", handleTimerStarted);
    socket.on("timer:stopped", handleTimerStopped);
    socket.on("time_entry:created", handleTimeEntryCreated);
    socket.on("time_entry:deleted", handleTimeEntryDeleted);
    socket.on("chat:room", handleChatRoom);
    socket.on("chat:message", handleChatMessage);
    socket.on("doc:created", handleDocUpsert);
    socket.on("doc:updated", handleDocUpsert);
    socket.on("doc:deleted", handleDocDeleted);
    socket.on("goal:created", handleGoalUpsert);
    socket.on("goal:updated", handleGoalUpsert);
    socket.on("goal:deleted", handleGoalDeleted);
    socket.on("form:created", handleFormUpsert);
    socket.on("form:updated", handleFormUpsert);
    socket.on("form:deleted", handleFormDeleted);
    socket.on("form:submission", handleFormSubmission);
    socket.on("member:updated", handleMemberUpdated);
    socket.on("memberTag:created", handleMemberTagUpsert);
    socket.on("memberTag:updated", handleMemberTagUpsert);
    socket.on("memberTag:deleted", handleMemberTagDeleted);
    socket.on("recurrence:created", handleRecurrenceUpsert);
    socket.on("recurrence:updated", handleRecurrenceUpsert);
    socket.on("recurrence:deleted", handleRecurrenceDeleted);

    if (socket.connected && activeWorkspaceId) {
      socket.emit("workspace:join", activeWorkspaceId);
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("task:created", handleTaskCreated);
      socket.off("task:updated", handleTaskUpdated);
      socket.off("task:reordered", handleTaskReordered);
      socket.off("task:assigned", handleTaskAssigned);
      socket.off("task:deleted", handleTaskDeleted);
      socket.off("notification:new", handleNotificationNew);
      socket.off("timer:started", handleTimerStarted);
      socket.off("timer:stopped", handleTimerStopped);
      socket.off("time_entry:created", handleTimeEntryCreated);
      socket.off("time_entry:deleted", handleTimeEntryDeleted);
      socket.off("chat:room", handleChatRoom);
      socket.off("chat:message", handleChatMessage);
      socket.off("doc:created", handleDocUpsert);
      socket.off("doc:updated", handleDocUpsert);
      socket.off("doc:deleted", handleDocDeleted);
      socket.off("goal:created", handleGoalUpsert);
      socket.off("goal:updated", handleGoalUpsert);
      socket.off("goal:deleted", handleGoalDeleted);
      socket.off("form:created", handleFormUpsert);
      socket.off("form:updated", handleFormUpsert);
      socket.off("form:deleted", handleFormDeleted);
      socket.off("form:submission", handleFormSubmission);
      socket.off("member:updated", handleMemberUpdated);
      socket.off("memberTag:created", handleMemberTagUpsert);
      socket.off("memberTag:updated", handleMemberTagUpsert);
      socket.off("memberTag:deleted", handleMemberTagDeleted);
      socket.off("recurrence:created", handleRecurrenceUpsert);
      socket.off("recurrence:updated", handleRecurrenceUpsert);
      socket.off("recurrence:deleted", handleRecurrenceDeleted);
    };
  }, [
    user,
    activeWorkspaceId,
    upsertTaskFromSocket,
    applyReorderedTasksFromSocket,
    removeTaskFromSocket,
    prependNotificationFromSocket,
    syncTimeEntryFromSocket,
    syncChatRoomFromSocket,
    receiveChatMessageFromSocket,
    upsertDocFromSocket,
    removeDocFromSocket,
    upsertGoalFromSocket,
    removeGoalFromSocket,
    upsertFormFromSocket,
    removeFormFromSocket,
    upsertMemberFromSocket,
    upsertMemberTagFromSocket,
    removeMemberTagFromSocket,
    upsertRecurringSeriesFromSocket,
    removeRecurringSeriesFromSocket,
  ]);

  return null;
}
