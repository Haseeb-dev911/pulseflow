"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bot,
  FileText,
  GripHorizontal,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import * as aiService from "../services/ai-assistant-service";
import type {
  AiChatMessage,
  WorkspaceWorkloadSummary,
} from "../types/ai-assistant.types";
import { SafeMarkdown } from "./safe-markdown";
import {
  FLOATING_BUTTON_SIZE,
  clampButtonPosition,
  computePanelCoordinates,
  getDefaultButtonPosition,
  isDragMovement,
  type FloatingPosition,
  type ViewportSize,
} from "../utils/floating-position";

const FAB_STORAGE_KEY = "pf_ai_fab_pos";

const GUEST_SUGGESTIONS = [
  "What is PulseFlow?",
  "How do workspaces and Spaces work?",
  "How do task templates work?",
] as const;

const WORKSPACE_SUGGESTIONS = [
  "Show my pending tasks",
  "What tasks are overdue?",
  "Summarize my workspace projects and goals",
] as const;

const SERVER_VIEWPORT: ViewportSize = { width: 1280, height: 800 };
let cachedClientViewport: ViewportSize = SERVER_VIEWPORT;

function subscribeHydration(): () => void {
  return () => {};
}

function subscribeViewport(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const update = () => {
    cachedClientViewport = {
      width: window.innerWidth,
      height: window.innerHeight,
    };
    onStoreChange();
  };
  update();
  window.addEventListener("resize", update);
  return () => window.removeEventListener("resize", update);
}

function getViewportSnapshot(): ViewportSize {
  if (typeof window === "undefined") return SERVER_VIEWPORT;
  if (
    cachedClientViewport.width !== window.innerWidth ||
    cachedClientViewport.height !== window.innerHeight
  ) {
    cachedClientViewport = {
      width: window.innerWidth,
      height: window.innerHeight,
    };
  }
  return cachedClientViewport;
}

function getServerViewportSnapshot(): ViewportSize {
  return SERVER_VIEWPORT;
}

function readStoredPosition(viewport: ViewportSize): FloatingPosition {
  if (typeof window === "undefined") {
    return getDefaultButtonPosition(viewport);
  }
  try {
    const saved = window.sessionStorage.getItem(FAB_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<FloatingPosition>;
      if (typeof parsed.x === "number" && typeof parsed.y === "number") {
        return clampButtonPosition({ x: parsed.x, y: parsed.y }, viewport);
      }
    }
  } catch {
    // Ignore storage failures
  }
  return getDefaultButtonPosition(viewport);
}

let messageCounter = 0;

function createLocalMessage(
  partial: Omit<AiChatMessage, "id" | "createdAt">
): AiChatMessage {
  messageCounter += 1;
  return {
    ...partial,
    id: `${partial.role}-${messageCounter}`,
    createdAt: new Date().toISOString(),
  };
}

function getModeLabel(mode?: AiChatMessage["mode"]): string | null {
  switch (mode) {
    case "STRUCTURED":
      return "Live Workspace Data";
    case "RAG":
      return "Knowledge Search";
    case "HYBRID":
      return "Hybrid Context";
    case "GUEST":
      return "Public Product Guide";
    case "GUARDRAIL":
      return "PulseFlow Assistant";
    default:
      return null;
  }
}

interface ChatbotPanelSessionProps {
  isAuthenticated: boolean;
  isWorkspaceMode: boolean;
  activeWorkspace: { id: string; name: string } | null;
  panelCoords: { left: number; top: number; width: number; height: number };
  onClose: () => void;
}

function ChatbotPanelSession({
  isAuthenticated,
  isWorkspaceMode,
  activeWorkspace,
  panelCoords,
  onClose,
}: ChatbotPanelSessionProps) {
  const [messages, setMessages] = React.useState<AiChatMessage[]>([]);
  const [inputValue, setInputValue] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [lastFailedText, setLastFailedText] = React.useState<string | null>(
    null
  );
  const [summary, setSummary] = React.useState<WorkspaceWorkloadSummary | null>(
    null
  );

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const workspaceId = activeWorkspace?.id;

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (!isWorkspaceMode || !workspaceId) {
      return undefined;
    }

    let cancelled = false;
    void aiService
      .fetchWorkspaceAiSummary(workspaceId)
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
        }
      })
      .catch(() => {
        // Optional workload briefing; avoid noisy errors if unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [isWorkspaceMode, workspaceId]);

  const activeSummary =
    isWorkspaceMode && summary && summary.workspaceId === workspaceId
      ? summary
      : null;

  const handleClearConversation = () => {
    setMessages([]);
    setErrorMessage(null);
    setLastFailedText(null);
    textareaRef.current?.focus();
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isSending) return;

    const userMsg = createLocalMessage({
      role: "user",
      content: text,
    });

    const previousHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setErrorMessage(null);
    setLastFailedText(null);
    setIsSending(true);

    try {
      if (isWorkspaceMode && activeWorkspace) {
        const res = await aiService.sendWorkspaceAiMessage(activeWorkspace.id, {
          message: text,
          history: previousHistory,
        });

        setMessages((prev) => [
          ...prev,
          createLocalMessage({
            role: "assistant",
            content: res.answer,
            mode: res.mode,
            citations: res.citations,
          }),
        ]);
      } else {
        // Guests and users without an active workspace strictly use the public non-DB endpoint.
        const res = await aiService.sendGuestAiMessage({
          message: text,
          history: previousHistory,
        });

        setMessages((prev) => [
          ...prev,
          createLocalMessage({
            role: "assistant",
            content: res.answer,
            mode: res.mode,
            citations: res.citations,
            requiresLoginHint: res.requiresLoginHint,
            guardrailBlocked: res.guardrailBlocked,
          }),
        ]);
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Something went wrong reaching PulseFlow AI. Please try again.";
      setErrorMessage(msg);
      setLastFailedText(text);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  };

  const suggestions = isWorkspaceMode
    ? WORKSPACE_SUGGESTIONS
    : GUEST_SUGGESTIONS;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label="PulseFlow AI Assistant"
      data-testid="ai-chat-panel"
      style={{
        left: `${panelCoords.left}px`,
        top: `${panelCoords.top}px`,
        width: `${panelCoords.width}px`,
        height: `${panelCoords.height}px`,
      }}
      className="pointer-events-auto fixed flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
    >
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-gradient-to-r from-indigo-600/10 via-primary/10 to-violet-600/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-primary to-violet-600 text-primary-foreground shadow-sm">
            <Sparkles className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate font-heading text-sm font-semibold">
                PulseFlow AI
              </h2>
            </div>
            <p
              data-testid="ai-mode-badge"
              className="flex items-center gap-1 truncate text-[11px] text-muted-foreground"
            >
              {isWorkspaceMode && activeWorkspace ? (
                <>
                  <span className="inline-block size-1.5 rounded-full bg-emerald-500" />
                  <span className="truncate">
                    Workspace · {activeWorkspace.name}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="size-3 shrink-0 text-amber-500" />
                  <span>Guest Mode · Public Guide</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="New chat"
            title="New chat"
            onClick={handleClearConversation}
          >
            <MessageSquarePlus className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Close AI assistant"
            title="Close"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </header>

      {/* Guest Security Notice */}
      {!isWorkspaceMode ? (
        <div
          data-testid="ai-guest-banner"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/60 px-3.5 py-2 text-[11px] text-muted-foreground"
        >
          <span>
            {isAuthenticated
              ? "Finish workspace setup to query workspace data."
              : "Guest mode: general PulseFlow questions only."}
          </span>
          {!isAuthenticated ? (
            <Link
              href="/login"
              onClick={onClose}
              className="shrink-0 font-semibold text-primary hover:underline"
            >
              Sign in
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Authenticated Proactive Workload Summary Bar */}
      {isWorkspaceMode && activeSummary?.canViewTasks ? (
        <div
          data-testid="ai-workload-summary"
          className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-muted/40 px-3.5 py-2 text-[11px]"
        >
          <button
            type="button"
            onClick={() => void sendMessage("What tasks are due today?")}
            className="rounded-md bg-background px-2 py-0.5 font-medium text-foreground ring-1 ring-border transition-colors hover:border-primary/40 hover:text-primary"
          >
            {activeSummary.dueTodayCount} due today
          </button>
          <button
            type="button"
            onClick={() => void sendMessage("What tasks are overdue?")}
            className={cn(
              "rounded-md bg-background px-2 py-0.5 font-medium ring-1 ring-border transition-colors hover:border-primary/40",
              activeSummary.overdueCount > 0
                ? "text-destructive"
                : "text-muted-foreground"
            )}
          >
            {activeSummary.overdueCount} overdue
          </button>
          <button
            type="button"
            onClick={() => void sendMessage("Show my pending tasks")}
            className="rounded-md bg-background px-2 py-0.5 font-medium text-muted-foreground ring-1 ring-border transition-colors hover:text-primary"
          >
            {activeSummary.pendingCount} pending
          </button>
          {activeSummary.blockedCount > 0 ? (
            <button
              type="button"
              onClick={() => void sendMessage("Which of my tasks are blocked?")}
              className="rounded-md bg-background px-2 py-0.5 font-medium text-amber-600 ring-1 ring-border transition-colors hover:text-amber-500 dark:text-amber-400"
            >
              {activeSummary.blockedCount} blocked
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Ephemeral Messages Viewport */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
        {messages.length === 0 ? (
          <div
            data-testid="ai-empty-state"
            className="flex h-full flex-col justify-center space-y-4 py-4 text-center"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Bot className="size-6" />
            </div>
            <div className="space-y-1 px-2">
              <h3 className="font-heading text-sm font-semibold">
                {isWorkspaceMode
                  ? `Ask about ${activeWorkspace?.name ?? "your workspace"}`
                  : "Ask PulseFlow AI"}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isWorkspaceMode
                  ? "Ask about your pending or overdue tasks, goals, or search docs and comments you have permission to view."
                  : "Ask how PulseFlow works—Spaces, Lists, Kanban, Docs, Templates, RBAC permissions, and more."}
              </p>
            </div>
            <div className="flex flex-col gap-1.5 px-1">
              {suggestions.map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  onClick={() => void sendMessage(promptText)}
                  className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const modeLabel = getModeLabel(msg.mode);
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col gap-1",
                  isUser ? "items-end" : "items-start"
                )}
              >
                {!isUser && modeLabel ? (
                  <Badge
                    variant="secondary"
                    className="h-4 px-1.5 text-[10px] font-medium text-muted-foreground"
                  >
                    {modeLabel}
                  </Badge>
                ) : null}

                <div
                  className={cn(
                    "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                    isUser
                      ? "whitespace-pre-wrap rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm border border-border bg-muted/50 text-foreground"
                  )}
                >
                  {isUser ? (
                    msg.content
                  ) : (
                    <SafeMarkdown content={msg.content} onLinkClick={onClose} />
                  )}

                  {msg.requiresLoginHint && !isAuthenticated ? (
                    <div className="mt-2.5 border-t border-border/70 pt-2">
                      <Link
                        href="/login"
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                      >
                        Sign in to PulseFlow
                      </Link>
                    </div>
                  ) : null}

                  {msg.citations && msg.citations.length > 0 ? (
                    <div className="mt-2.5 space-y-1 border-t border-border/70 pt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Sources
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.slice(0, 5).map((citation) =>
                          citation.href ? (
                            <Link
                              key={`${citation.sourceType}-${citation.sourceId}-${citation.index}`}
                              href={citation.href}
                              onClick={onClose}
                              className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                            >
                              <FileText className="size-3 shrink-0 text-primary" />
                              <span className="truncate">
                                [{citation.index}] {citation.title}
                              </span>
                            </Link>
                          ) : (
                            <span
                              key={`${citation.sourceType}-${citation.sourceId}-${citation.index}`}
                              className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
                            >
                              [{citation.index}] {citation.title}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}

        {isSending ? (
          <div
            data-testid="ai-loading-indicator"
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-border bg-muted/50 px-3.5 py-2">
              <Loader2 className="size-3.5 animate-spin text-primary" />
              <span>Thinking...</span>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            data-testid="ai-error-banner"
            className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <span>{errorMessage}</span>
            {lastFailedText ? (
              <button
                type="button"
                onClick={() => void sendMessage(lastFailedText)}
                className="shrink-0 font-semibold underline"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-end gap-2 border-t border-border bg-background p-3"
      >
        <textarea
          ref={textareaRef}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isWorkspaceMode
              ? "Ask about tasks, docs, or goals..."
              : "Ask a general question about PulseFlow..."
          }
          rows={1}
          maxLength={2000}
          disabled={isSending}
          aria-label="Message PulseFlow AI"
          className="max-h-28 min-h-9 flex-1 resize-none rounded-xl border border-input bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60"
        />
        <Button
          type="submit"
          size="icon"
          disabled={isSending || !inputValue.trim()}
          aria-label="Send message"
          className="shrink-0 rounded-xl"
        >
          {isSending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </form>
    </section>
  );
}

export function GlobalAiChatbot() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isBootstrapping = useAuthStore((state) => state.isBootstrapping);
  const bootstrapSession = useAuthStore((state) => state.bootstrapSession);

  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const isWorkspaceInitialized = useWorkspaceStore(
    (state) => state.isInitialized
  );
  const isWorkspaceLoading = useWorkspaceStore((state) => state.isLoading);
  const initializeWorkspaces = useWorkspaceStore(
    (state) => state.initializeWorkspaces
  );

  const activeWorkspace = React.useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ??
      workspaces[0] ??
      null,
    [workspaces, activeWorkspaceId]
  );

  const isWorkspaceMode = Boolean(
    isAuthenticated && user && user.emailVerified && activeWorkspace
  );

  const mounted = React.useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );
  const viewport = React.useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getServerViewportSnapshot
  );

  const [manualPosition, setManualPosition] =
    React.useState<FloatingPosition | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isOpen, setIsOpen] = React.useState(false);

  const position = React.useMemo(() => {
    const base = manualPosition ?? readStoredPosition(viewport);
    return clampButtonPosition(base, viewport);
  }, [manualPosition, viewport]);

  const dragRef = React.useRef<{
    pointerId: number;
    startPointerX: number;
    startPointerY: number;
    startButtonX: number;
    startButtonY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = React.useRef(false);

  // Passively hydrate auth state so marketing/auth/public pages know if user is signed in
  React.useEffect(() => {
    if (!hasHydrated && !isBootstrapping) {
      void bootstrapSession();
    }
  }, [hasHydrated, isBootstrapping, bootstrapSession]);

  // Lazily hydrate workspaces if an authenticated user opens the chatbot from outside (app) layout
  React.useEffect(() => {
    if (
      isOpen &&
      isAuthenticated &&
      user?.emailVerified &&
      user?.hasCompletedOnboarding &&
      !isWorkspaceInitialized &&
      !isWorkspaceLoading
    ) {
      void initializeWorkspaces();
    }
  }, [
    isOpen,
    isAuthenticated,
    user,
    isWorkspaceInitialized,
    isWorkspaceLoading,
    initializeWorkspaces,
  ]);

  // Escape key closes panel cleanly
  React.useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    suppressClickRef.current = false;
    dragRef.current = {
      pointerId: e.pointerId,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startButtonX: position.x,
      startButtonY: position.y,
      moved: false,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback for synthetic pointer events in JSDOM/tests
    }
  };

  React.useEffect(() => {
    if (!isDragging) return undefined;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      const moved =
        current.moved ||
        isDragMovement(
          current.startPointerX,
          current.startPointerY,
          e.clientX,
          e.clientY
        );

      if (moved) {
        current.moved = true;
        suppressClickRef.current = true;
        const deltaX = e.clientX - current.startPointerX;
        const deltaY = e.clientY - current.startPointerY;
        const nextPos = clampButtonPosition(
          {
            x: current.startButtonX + deltaX,
            y: current.startButtonY + deltaY,
          },
          getViewportSnapshot()
        );
        setManualPosition(nextPos);
      }
    };

    const finishDrag = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;
      if (current.moved) {
        setManualPosition((latest) => {
          if (latest) {
            try {
              window.sessionStorage.setItem(
                FAB_STORAGE_KEY,
                JSON.stringify(latest)
              );
            } catch {
              // Ignore storage errors
            }
          }
          return latest;
        });
      }
      dragRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, [isDragging]);

  const handleToggleButtonClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setIsOpen((prev) => !prev);
  };

  if (!mounted) {
    return null;
  }

  const panelCoords = computePanelCoordinates(position, viewport);
  const sessionKey = `${isAuthenticated ? user?.id ?? "user" : "guest"}:${activeWorkspace?.id ?? "none"}`;

  return (
    <div
      data-testid="pulseflow-ai-root"
      className="pointer-events-none fixed inset-0 z-50"
    >
      {isOpen ? (
        <ChatbotPanelSession
          key={sessionKey}
          isAuthenticated={isAuthenticated}
          isWorkspaceMode={isWorkspaceMode}
          activeWorkspace={
            activeWorkspace
              ? { id: activeWorkspace.id, name: activeWorkspace.name }
              : null
          }
          panelCoords={panelCoords}
          onClose={() => setIsOpen(false)}
        />
      ) : null}

      {/* Draggable Floating Launcher Button */}
      <button
        type="button"
        data-testid="ai-floating-button"
        aria-label={
          isOpen ? "Close PulseFlow AI Assistant" : "Open PulseFlow AI Assistant"
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onPointerDown={handlePointerDown}
        onClick={handleToggleButtonClick}
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: `${FLOATING_BUTTON_SIZE}px`,
          height: `${FLOATING_BUTTON_SIZE}px`,
        }}
        className={cn(
          "pointer-events-auto fixed flex touch-none select-none flex-col items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-indigo-600 via-primary to-violet-600 text-primary-foreground shadow-lg shadow-primary/30 transition-transform focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
          isDragging ? "scale-105 cursor-grabbing shadow-xl" : "cursor-grab hover:scale-105"
        )}
      >
        {isOpen ? (
          <X className="size-5" />
        ) : (
          <>
            <Sparkles className="size-5" />
            <GripHorizontal className="mt-0.5 size-3 opacity-70" />
          </>
        )}
      </button>
    </div>
  );
}
