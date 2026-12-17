import "@testing-library/jest-dom/vitest";
import * as React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/components/providers/app-providers";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { ApiError } from "@/lib/api-client";
import { GlobalAiChatbot } from "../components/global-ai-chatbot";
import { SafeMarkdown } from "../components/safe-markdown";
import * as aiService from "../services/ai-assistant-service";
import {
  clampButtonPosition,
  computePanelCoordinates,
  isDragMovement,
} from "../utils/floating-position";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("GlobalAiChatbot & Draggable Floating Positioning", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1280,
    });
    Object.defineProperty(window, "innerHeight", {
      writable: true,
      configurable: true,
      value: 800,
    });

    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
      isLoading: false,
      isBootstrapping: false,
      hasHydrated: true,
      error: null,
      pendingVerificationEmail: null,
      pendingInvitationCount: 0,
      sessionExpired: false,
    });

    useWorkspaceStore.setState({
      workspaces: [],
      activeWorkspaceId: null,
      isInitialized: false,
      isLoading: false,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("clamps floating button position and adapts panel layout cleanly for desktop and mobile viewports", () => {
    const clampedTopLeft = clampButtonPosition(
      { x: -120, y: -50 },
      { width: 1280, height: 800 }
    );
    expect(clampedTopLeft).toEqual({ x: 16, y: 16 });

    const clampedBottomRight = clampButtonPosition(
      { x: 5000, y: 5000 },
      { width: 375, height: 667 }
    );
    expect(clampedBottomRight).toEqual({ x: 303, y: 595 });

    const mobilePanel = computePanelCoordinates(
      clampedBottomRight,
      { width: 375, height: 667 }
    );
    expect(mobilePanel.width).toBeLessThanOrEqual(375 - 24);
    expect(mobilePanel.left).toBeGreaterThanOrEqual(12);
    expect(mobilePanel.top).toBeGreaterThanOrEqual(12);

    expect(isDragMovement(100, 100, 103, 103)).toBe(false);
    expect(isDragMovement(100, 100, 120, 100)).toBe(true);
  });

  it("mounts globally through AppProviders alongside route children without duplicate launchers", () => {
    render(
      <AppProviders>
        <main data-testid="mock-route-content">Landing / Login Page</main>
      </AppProviders>
    );

    expect(screen.getByTestId("mock-route-content")).toBeInTheDocument();
    expect(screen.getAllByTestId("ai-floating-button")).toHaveLength(1);
  });

  it("supports pointer dragging within viewport bounds without triggering accidental click open", () => {
    render(<GlobalAiChatbot />);
    const fab = screen.getByTestId("ai-floating-button");

    // Drag button leftward & upward, staying clamped if pushed past edges
    fireEvent.pointerDown(fab, {
      pointerId: 1,
      button: 0,
      pointerType: "mouse",
      clientX: 1200,
      clientY: 720,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: 400,
      clientY: 300,
    });
    fireEvent.pointerUp(window, {
      pointerId: 1,
      clientX: 400,
      clientY: 300,
    });

    // Browser fires click right after pointerUp; our drag guard must suppress opening
    fireEvent.click(fab);
    expect(screen.queryByTestId("ai-chat-panel")).not.toBeInTheDocument();

    // Pure click (no drag movement) opens panel cleanly
    fireEvent.pointerDown(fab, {
      pointerId: 2,
      button: 0,
      pointerType: "mouse",
      clientX: 400,
      clientY: 300,
    });
    fireEvent.pointerUp(window, {
      pointerId: 2,
      clientX: 401,
      clientY: 300,
    });
    fireEvent.click(fab);
    expect(screen.getByTestId("ai-chat-panel")).toBeInTheDocument();
  });

  it("operates safely in Guest Mode with loading, response, login prompt, and error retry states", async () => {
    const guestSpy = vi
      .spyOn(aiService, "sendGuestAiMessage")
      .mockRejectedValueOnce(new ApiError("Service temporarily busy", 503))
      .mockResolvedValueOnce({
        answer: "PulseFlow helps teams organize Spaces, Lists, Tasks, and Docs.",
        mode: "GUEST",
        model: "gemini-2.5-flash",
        requiresLoginHint: true,
      });

    const workspaceSpy = vi.spyOn(aiService, "sendWorkspaceAiMessage");

    render(<GlobalAiChatbot />);
    fireEvent.click(screen.getByTestId("ai-floating-button"));

    expect(screen.getByTestId("ai-mode-badge")).toHaveTextContent(
      /Guest Mode/i
    );
    expect(screen.getByTestId("ai-guest-banner")).toBeInTheDocument();

    const input = screen.getByLabelText("Message PulseFlow AI");
    fireEvent.change(input, { target: { value: "What is PulseFlow?" } });
    fireEvent.submit(input.closest("form")!);

    // First attempt rejects -> error banner with Retry
    await waitFor(() => {
      expect(screen.getByTestId("ai-error-banner")).toHaveTextContent(
        /Service temporarily busy/i
      );
    });
    expect(workspaceSpy).not.toHaveBeenCalled();

    // Retry succeeds cleanly
    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => {
      expect(
        screen.getByText(/PulseFlow helps teams organize Spaces/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByText("Sign in to PulseFlow")).toBeInTheDocument();
    expect(guestSpy).toHaveBeenCalledTimes(2);
    expect(workspaceSpy).not.toHaveBeenCalled();
  });

  it("switches to Authenticated Workspace Mode, sends workspace queries, and renders clickable citations", async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      hasHydrated: true,
      hasCompletedOnboarding: true,
      user: {
        id: "user-1",
        name: "Haseeb",
        email: "haseeb@example.com",
        role: "OWNER",
        title: "Engineer",
        avatarColor: "#6366f1",
        initials: "HA",
        timezone: "UTC",
        status: "ACTIVE",
        emailVerified: true,
        hasCompletedOnboarding: true,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      },
    });

    useWorkspaceStore.setState({
      workspaces: [
        {
          id: "ws-123",
          name: "Engineering HQ",
          slug: "eng-hq",
          description: "",
          logoColor: "#6366f1",
          logoInitials: "EH",
          plan: "PRO",
          ownerId: "user-1",
          defaultStatusIds: [],
          memberCount: 3,
          isArchived: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      activeWorkspaceId: "ws-123",
      isInitialized: true,
    });

    vi.spyOn(aiService, "fetchWorkspaceAiSummary").mockResolvedValueOnce({
      workspaceId: "ws-123",
      timezone: "UTC",
      dueTodayCount: 1,
      overdueCount: 0,
      pendingCount: 1,
      inProgressCount: 0,
      urgentCount: 1,
      blockedCount: 0,
      canViewTasks: true,
    });

    const workspaceSpy = vi
      .spyOn(aiService, "sendWorkspaceAiMessage")
      .mockResolvedValueOnce({
        answer: "You have 1 pending urgent task [1].",
        mode: "STRUCTURED",
        model: "gemini-2.5-flash",
        citations: [
          {
            index: 1,
            sourceType: "TASK",
            sourceId: "task-99",
            title: "PF-12 Ship Vector Index",
            snippet: "Priority URGENT",
            score: 1,
            href: "/my-tasks?taskId=task-99",
          },
        ],
      });

    render(<GlobalAiChatbot />);
    fireEvent.click(screen.getByTestId("ai-floating-button"));

    expect(screen.getByTestId("ai-mode-badge")).toHaveTextContent(
      /Workspace · Engineering HQ/i
    );
    expect(screen.queryByTestId("ai-guest-banner")).not.toBeInTheDocument();

    const input = screen.getByLabelText("Message PulseFlow AI");
    fireEvent.change(input, { target: { value: "Show my pending tasks" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(
        screen.getByText(/You have 1 pending urgent task/i)
      ).toBeInTheDocument();
    });

    expect(workspaceSpy).toHaveBeenCalledWith("ws-123", {
      message: "Show my pending tasks",
      history: [],
    });
    expect(screen.getByText("Live Workspace Data")).toBeInTheDocument();
    const citationLink = screen.getByRole("link", {
      name: /PF-12 Ship Vector Index/i,
    });
    expect(citationLink).toHaveAttribute("href", "/my-tasks?taskId=task-99");
  });

  it("renders SafeMarkdown tables, lists, code blocks, safe links, and neutralizes javascript URLs", () => {
    const md = [
      "### Summary",
      "",
      "- **Urgent** item with `inline-code`",
      "",
      "| Task | Priority |",
      "| --- | --- |",
      "| PF-10 | URGENT |",
      "",
      "[Open Docs](/docs) and [Unsafe](javascript:alert(1))",
    ].join("\n");

    render(<SafeMarkdown content={md} />);

    expect(screen.getByText("Summary")).toBeInTheDocument();
    expect(screen.getByText("Urgent")).toBeInTheDocument();
    expect(screen.getByText("inline-code")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("PF-10")).toBeInTheDocument();

    const safeLink = screen.getByRole("link", { name: "Open Docs" });
    expect(safeLink).toHaveAttribute("href", "/docs");
    expect(
      screen.queryByRole("link", { name: "Unsafe" })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Unsafe/)).toBeInTheDocument();
  });

  it("fetches proactive workload summary only in authenticated workspace mode and skips it for guests", async () => {
    const summarySpy = vi
      .spyOn(aiService, "fetchWorkspaceAiSummary")
      .mockResolvedValue({
        workspaceId: "ws-123",
        timezone: "UTC",
        dueTodayCount: 2,
        overdueCount: 1,
        pendingCount: 4,
        inProgressCount: 2,
        urgentCount: 1,
        blockedCount: 1,
        canViewTasks: true,
      });

    // 1. Guest mode never calls summary endpoint
    const guestRender = render(<GlobalAiChatbot />);
    fireEvent.click(screen.getByTestId("ai-floating-button"));
    expect(summarySpy).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("ai-workload-summary")
    ).not.toBeInTheDocument();
    guestRender.unmount();

    // 2. Authenticated workspace mode loads summary bar cleanly
    useAuthStore.setState({
      isAuthenticated: true,
      hasHydrated: true,
      hasCompletedOnboarding: true,
      user: {
        id: "user-1",
        name: "Haseeb",
        email: "haseeb@example.com",
        role: "OWNER",
        title: "Engineer",
        avatarColor: "#6366f1",
        initials: "HA",
        timezone: "UTC",
        status: "ACTIVE",
        emailVerified: true,
        hasCompletedOnboarding: true,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      },
    });
    useWorkspaceStore.setState({
      workspaces: [
        {
          id: "ws-123",
          name: "Engineering HQ",
          slug: "eng-hq",
          description: "",
          logoColor: "#6366f1",
          logoInitials: "EH",
          plan: "PRO",
          ownerId: "user-1",
          defaultStatusIds: [],
          memberCount: 3,
          isArchived: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      activeWorkspaceId: "ws-123",
      isInitialized: true,
    });

    const chatSpy = vi
      .spyOn(aiService, "sendWorkspaceAiMessage")
      .mockResolvedValueOnce({
        answer: "I'm here to help with PulseFlow.",
        mode: "GUARDRAIL",
        model: "gemini-2.5-flash",
        citations: [],
        guardrailBlocked: true,
      });

    render(<GlobalAiChatbot />);
    fireEvent.click(screen.getByTestId("ai-floating-button"));

    await waitFor(() => {
      expect(screen.getByTestId("ai-workload-summary")).toBeInTheDocument();
    });

    expect(screen.getByText("2 due today")).toBeInTheDocument();
    expect(screen.getByText("1 overdue")).toBeInTheDocument();
    expect(screen.getByText("1 blocked")).toBeInTheDocument();
    expect(summarySpy).toHaveBeenCalledWith("ws-123");

    fireEvent.click(screen.getByText("1 blocked"));
    await waitFor(() => {
      expect(screen.getByText("PulseFlow Assistant")).toBeInTheDocument();
    });
    expect(chatSpy).toHaveBeenCalledWith("ws-123", {
      message: "Which of my tasks are blocked?",
      history: [],
    });
  });
});
