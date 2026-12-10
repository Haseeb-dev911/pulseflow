"use client";

import * as React from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  FolderKanban,
  Layers,
  ListChecks,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { HERO_PREVIEW_TASKS } from "@/features/marketing/data/marketing-data";
import { cn } from "@/lib/utils";

type ViewMode = "list" | "board" | "timeline" | "docs";

const VIEW_TABS: readonly {
  id: ViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "list", label: "List", icon: ListChecks },
  { id: "board", label: "Board", icon: FolderKanban },
  { id: "timeline", label: "Timeline", icon: Calendar },
  { id: "docs", label: "Docs", icon: FileText },
];

const SIDEBAR_SPACES = [
  { name: "Core Engineering", count: 14, color: "bg-indigo-500", active: true },
  { name: "Design System", count: 8, color: "bg-pink-500", active: false },
  { name: "Customer Onboarding", count: 6, color: "bg-emerald-500", active: false },
  { name: "Q4 Goals & OKRs", count: 4, color: "bg-amber-500", active: false },
];

export function HeroWorkspacePreview() {
  const [activeView, setActiveView] = React.useState<ViewMode>("list");
  const [completedIds, setCompletedIds] = React.useState<string[]>(["PF-115"]);

  function toggleTaskDone(id: string) {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div className="group/frame relative mx-auto max-w-6xl">
      {/* Ambient ClickUp-style glow behind workspace preview */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] bg-linear-to-r from-violet-500/25 via-indigo-500/20 to-pink-500/25 opacity-80 blur-2xl transition-opacity duration-500 group-hover/frame:opacity-100"
      />

      <div className="overflow-hidden rounded-2xl border border-border/90 bg-card shadow-2xl shadow-indigo-950/10 ring-1 ring-black/5 transition-transform duration-500 ease-out group-hover/frame:-translate-y-1 dark:shadow-black/50 dark:ring-white/10">
        {/* Top Browser / App Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/50 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-rose-400/90" />
              <span className="size-2.5 rounded-full bg-amber-400/90" />
              <span className="size-2.5 rounded-full bg-emerald-400/90" />
            </div>
            <div className="hidden items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground sm:flex">
              <Layers className="size-3 text-primary" />
              <span>Northstar Labs</span>
              <span className="text-border">/</span>
              <span className="text-foreground">Sprint 14 — Platform API</span>
            </div>
          </div>

          {/* Interactive View Switcher */}
          <div
            role="tablist"
            aria-label="Workspace view preview"
            className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5"
          >
            {VIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveView(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-200",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground">
              <Search className="size-3" />
              Ctrl+K
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary">
              <Sparkles className="size-3" />
              Live Preview
            </span>
          </div>
        </div>

        {/* Workspace Body */}
        <div className="grid min-h-[380px] lg:grid-cols-[220px_1fr]">
          {/* Mini Left Sidebar */}
          <aside className="hidden flex-col justify-between border-r border-border bg-sidebar/70 p-3.5 lg:flex">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Spaces
                </span>
                <Plus className="size-3.5 text-muted-foreground" />
              </div>

              <div className="space-y-1">
                {SIDEBAR_SPACES.map((space) => (
                  <div
                    key={space.name}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors",
                      space.active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className={cn("size-2 rounded-full", space.color)} />
                      <span className="truncate">{space.name}</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-75">
                      {space.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-foreground">Sprint Progress</span>
                <span className="font-mono text-primary">
                  {Math.round((completedIds.length / HERO_PREVIEW_TASKS.length) * 100)}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="bg-brand-gradient h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.round(
                      (completedIds.length / HERO_PREVIEW_TASKS.length) * 100
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Click any task check below to test live state.
              </p>
            </div>
          </aside>

          {/* Main View Canvas */}
          <div className="p-4 sm:p-5">
            {activeView === "list" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-[1fr_auto] items-center gap-3 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid-cols-[1fr_110px_90px_110px]">
                  <span>Task & Subtasks</span>
                  <span className="hidden sm:block">Status</span>
                  <span className="hidden sm:block">Priority</span>
                  <span className="text-right">Assignee</span>
                </div>

                {HERO_PREVIEW_TASKS.map((task) => {
                  const isDone = completedIds.includes(task.id);
                  return (
                    <div
                      key={task.id}
                      onClick={() => toggleTaskDone(task.id)}
                      className="group/row grid cursor-pointer grid-cols-[1fr_auto] items-center gap-3 rounded-xl border border-border/80 bg-background/80 px-3 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card hover:shadow-sm sm:grid-cols-[1fr_110px_90px_110px]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <button
                          type="button"
                          aria-label={`Toggle ${task.title}`}
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                            isDone
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-border bg-card text-transparent group-hover/row:border-primary/60"
                          )}
                        >
                          <CheckCircle2 className="size-3.5" />
                        </button>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "truncate text-xs font-medium transition-colors sm:text-[13px]",
                              isDone
                                ? "text-muted-foreground line-through"
                                : "text-foreground"
                            )}
                          >
                            {task.title}
                          </p>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="font-mono">{task.id}</span>
                            <span>·</span>
                            <span className="truncate">{task.list}</span>
                            <span className="hidden rounded bg-muted px-1.5 py-0.2 font-mono text-[10px] sm:inline">
                              {task.subtasks} subtasks
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="hidden sm:block">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            isDone
                              ? "border-emerald-500/25 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              : task.statusColor
                          )}
                        >
                          {isDone ? "Done" : task.status}
                        </span>
                      </div>

                      <div className="hidden items-center gap-1 text-xs font-medium sm:flex">
                        <Flag className={cn("size-3.5", task.priorityColor)} />
                        <span className="text-muted-foreground">{task.priority}</span>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <span className="hidden text-[11px] text-muted-foreground md:inline">
                          {task.assignee.name.split(" ")[0]}
                        </span>
                        <span
                          title={task.assignee.name}
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-background",
                            task.assignee.avatarBg
                          )}
                        >
                          {task.assignee.initials}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeView === "board" && (
              <div className="grid gap-3 sm:grid-cols-3">
                {(["To Do", "In Progress", "Done"] as const).map((col) => {
                  const items = HERO_PREVIEW_TASKS.filter((t) =>
                    col === "In Progress"
                      ? t.status === "In Progress" || t.status === "In Review"
                      : t.status === col
                  );
                  return (
                    <div
                      key={col}
                      className="rounded-xl border border-border bg-muted/35 p-3"
                    >
                      <div className="mb-2.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-foreground">
                          {col}
                        </span>
                        <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                          {items.length}
                        </Badge>
                      </div>
                      <div className="space-y-2">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-lg border border-border bg-card p-3 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                          >
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {item.id}
                              </span>
                              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                {item.tag}
                              </span>
                            </div>
                            <p className="text-xs font-medium leading-snug text-foreground">
                              {item.title}
                            </p>
                            <div className="mt-2.5 flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                                <Clock className="size-3" />
                                {item.dueDate}
                              </span>
                              <span
                                className={cn(
                                  "flex size-5 items-center justify-center rounded-full text-[9px] font-semibold text-white",
                                  item.assignee.avatarBg
                                )}
                              >
                                {item.assignee.initials}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeView === "timeline" && (
              <div className="space-y-3 rounded-xl border border-border bg-background/70 p-4">
                <div className="flex items-center justify-between border-b border-border pb-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    Sprint 14 Delivery Roadmap
                  </span>
                  <div className="flex gap-6 font-mono text-[11px]">
                    <span>Dec 08</span>
                    <span>Dec 12</span>
                    <span>Dec 16</span>
                    <span>Dec 20</span>
                  </div>
                </div>
                {HERO_PREVIEW_TASKS.map((task, idx) => (
                  <div key={task.id} className="grid grid-cols-[180px_1fr] items-center gap-3">
                    <div className="truncate text-xs font-medium text-foreground">
                      {task.assignee.name}
                    </div>
                    <div className="relative h-7 rounded-md bg-muted/60">
                      <div
                        className="bg-brand-gradient absolute top-1 bottom-1 flex items-center rounded px-2 text-[10px] font-medium text-white shadow-xs transition-all duration-300 hover:brightness-110"
                        style={{
                          left: `${idx * 14 + 4}%`,
                          width: `${42 - idx * 4}%`,
                        }}
                      >
                        <span className="truncate">{task.tag}: {task.dueDate}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeView === "docs" && (
              <div className="rounded-xl border border-border bg-background/80 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <Badge variant="secondary" className="mb-1 text-[10px]">
                      Connected Wiki
                    </Badge>
                    <h4 className="font-heading text-base font-semibold text-foreground">
                      Sprint 14 Architecture & RBAC Spec
                    </h4>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Edited by John Carter & Emily Brooks
                  </span>
                </div>
                <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
                  <p className="text-foreground">
                    <strong>Summary:</strong> All workspace spaces now inherit unified permission presets while allowing Team Leads to manage sprint review gates directly from List and Board views.
                  </p>
                  <div className="grid gap-2 pt-1 sm:grid-cols-2">
                    <div className="rounded-lg border border-border bg-card p-3">
                      <p className="font-medium text-foreground">Owner & Admin Scope</p>
                      <p className="mt-0.5 text-[11px]">
                        Full billing, workspace setup, custom statuses, and role assignments.
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-card p-3">
                      <p className="font-medium text-foreground">Developer & Guest Scope</p>
                      <p className="mt-0.5 text-[11px]">
                        Focused task execution, live time timers, and scoped comment access.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
