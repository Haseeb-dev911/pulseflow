"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  Layers,
  Lock,
  Quote,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";
import {
  DEPARTMENT_USE_CASES,
  HIERARCHY_LEVELS,
  TESTIMONIALS,
} from "@/features/marketing/data/marketing-data";
import { cn } from "@/lib/utils";

const BENTO_FEATURES = [
  {
    title: "Tasks, Subtasks & Checklists",
    description:
      "Break complex deliverables into crisp subtasks, dependencies, and Definition-of-Done checklists.",
    icon: CheckCircle2,
    tag: "Execution",
    accent: "from-indigo-500/20 to-violet-500/5",
    iconBg: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
    preview: (
      <div className="mt-4 space-y-2 rounded-xl border border-border/80 bg-background/90 p-3 transition-transform duration-500 group-hover:scale-[1.03]">
        <div className="flex items-center justify-between text-[11px] font-medium">
          <span className="text-foreground">Release checklist</span>
          <span className="font-mono text-emerald-600 dark:text-emerald-400">3 / 4</span>
        </div>
        <div className="space-y-1.5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2 text-foreground">
            <Check className="size-3.5 text-emerald-500" />
            <span>API schema review — John</span>
          </div>
          <div className="flex items-center gap-2 text-foreground">
            <Check className="size-3.5 text-emerald-500" />
            <span>UI QA pass — Emily</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3.5 rounded border border-border" />
            <span>Production sign-off — Tom</span>
          </div>
        </div>
      </div>
    ),
  },
  {
    title: "Sprint Boards & WIP Limits",
    description:
      "Drag tasks across To Do, In Progress, In Review, and Done with clear bottleneck visibility.",
    icon: FolderKanban,
    tag: "Agile",
    accent: "from-pink-500/20 to-rose-500/5",
    iconBg: "bg-pink-500/15 text-pink-600 dark:text-pink-300",
    preview: (
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border/80 bg-background/90 p-3 transition-transform duration-500 group-hover:scale-[1.03]">
        {[
          { col: "To Do", count: 4, bar: "bg-slate-400" },
          { col: "Active", count: 3, bar: "bg-indigo-500" },
          { col: "Done", count: 9, bar: "bg-emerald-500" },
        ].map((c) => (
          <div key={c.col} className="rounded-lg bg-muted/60 p-2">
            <div className={cn("mb-1.5 h-1 w-full rounded-full", c.bar)} />
            <p className="text-[10px] font-semibold text-foreground">{c.col}</p>
            <p className="font-mono text-[10px] text-muted-foreground">{c.count} items</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Live Time Tracking",
    description:
      "Start a task timer from anywhere in your workspace and turn logged hours into clean reports.",
    icon: Clock,
    tag: "Timesheets",
    accent: "from-emerald-500/20 to-teal-500/5",
    iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    preview: (
      <div className="mt-4 flex items-center justify-between rounded-xl border border-border/80 bg-background/90 p-3.5 transition-transform duration-500 group-hover:scale-[1.03]">
        <div>
          <p className="text-[11px] font-medium text-muted-foreground">Active Timer</p>
          <p className="font-mono text-lg font-semibold text-foreground">01:42:18</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
          <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
          Tracking
        </span>
      </div>
    ),
  },
  {
    title: "Connected Docs & Whiteboards",
    description:
      "Write specs, meeting notes, and architectural diagrams right next to your live sprint lists.",
    icon: FileText,
    tag: "Knowledge",
    accent: "from-sky-500/20 to-cyan-500/5",
    iconBg: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
    preview: (
      <div className="mt-4 space-y-1.5 rounded-xl border border-border/80 bg-background/90 p-3 transition-transform duration-500 group-hover:scale-[1.03]">
        <p className="text-xs font-semibold text-foreground">Q4 Architecture Brief</p>
        <p className="text-[11px] text-muted-foreground">
          Updated 12m ago by Harry Dawson · 4 linked tasks
        </p>
      </div>
    ),
  },
  {
    title: "Goals & OKR Alignment",
    description:
      "Connect quarterly objectives to underlying Lists so progress updates automatically as work ships.",
    icon: Target,
    tag: "Strategy",
    accent: "from-amber-500/20 to-orange-500/5",
    iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
    preview: (
      <div className="mt-4 space-y-2 rounded-xl border border-border/80 bg-background/90 p-3 transition-transform duration-500 group-hover:scale-[1.03]">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-foreground">Ship v2.0 Onboarding</span>
          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
            84%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-[84%] rounded-full bg-amber-500" />
        </div>
      </div>
    ),
  },
  {
    title: "5-Tier Role-Based Security",
    description:
      "Built-in Owner, Admin, Team Lead, Developer, and Guest roles protect sensitive spaces automatically.",
    icon: ShieldCheck,
    tag: "RBAC",
    accent: "from-violet-500/20 to-purple-500/5",
    iconBg: "bg-violet-500/15 text-violet-600 dark:text-violet-300",
    preview: (
      <div className="mt-4 flex flex-wrap gap-1.5 rounded-xl border border-border/80 bg-background/90 p-3 transition-transform duration-500 group-hover:scale-[1.03]">
        {["Owner", "Admin", "Team Lead", "Member", "Guest"].map((role) => (
          <span
            key={role}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-foreground"
          >
            <Lock className="size-2.5 text-primary" />
            {role}
          </span>
        ))}
      </div>
    ),
  },
] as const;

export function HierarchyExplorerSection() {
  const [selectedId, setSelectedId] = React.useState<string>("space");
  const activeLevel =
    HIERARCHY_LEVELS.find((l) => l.id === selectedId) ?? HIERARCHY_LEVELS[0];

  return (
    <section className="relative overflow-hidden border-y border-border/70 bg-muted/25 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
            <Layers className="size-3" />
            Structured ClickUp Hierarchy
          </Badge>
          <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Every task sits inside a crystal-clear hierarchy.
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Scale cleanly from a single startup sprint to multi-department enterprise delivery without losing context.
          </p>
        </ScrollReveal>

        <div className="mt-12 grid items-start gap-8 lg:grid-cols-[1fr_1.15fr]">
          {/* Interactive Level Selector */}
          <ScrollReveal direction="left" className="space-y-2.5">
            {HIERARCHY_LEVELS.map((item, idx) => {
              const isSelected = item.id === activeLevel.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    "group flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-all duration-300",
                    isSelected
                      ? "border-primary/50 bg-card shadow-md shadow-indigo-500/5 ring-1 ring-primary/20"
                      : "border-border/70 bg-card/50 hover:border-border hover:bg-card"
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-xs font-bold text-white shadow-xs transition-transform duration-300 group-hover:scale-105",
                        item.accent
                      )}
                    >
                      0{idx + 1}
                    </span>
                    <div>
                      <p className="font-heading text-sm font-semibold text-foreground">
                        {item.level}
                      </p>
                      <p className="text-xs text-muted-foreground">{item.example}</p>
                    </div>
                  </div>
                  <ArrowRight
                    className={cn(
                      "size-4 transition-transform duration-300",
                      isSelected
                        ? "translate-x-0.5 text-primary"
                        : "text-muted-foreground group-hover:translate-x-0.5"
                    )}
                  />
                </button>
              );
            })}
          </ScrollReveal>

          {/* Active Level Deep Dive Card */}
          <ScrollReveal direction="right">
            <div className="group relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-xl shadow-indigo-950/5 sm:p-8">
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-linear-to-br opacity-15 blur-3xl transition-all duration-500 group-hover:scale-125",
                  activeLevel.accent
                )}
              />

              <div className="relative space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full bg-linear-to-r px-3 py-1 text-xs font-semibold text-white",
                      activeLevel.accent
                    )}
                  >
                    <Sparkles className="size-3.5" />
                    Level: {activeLevel.level}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {activeLevel.example}
                  </span>
                </div>

                <h3 className="font-heading text-2xl font-bold text-foreground">
                  {activeLevel.summary}
                </h3>

                <div className="grid gap-3 pt-2">
                  {activeLevel.details.map((detail) => (
                    <div
                      key={detail}
                      className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/80 px-4 py-3 text-sm text-foreground transition-transform duration-200 hover:translate-x-1"
                    >
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                      <span>{detail}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
                  <p className="text-xs text-muted-foreground">
                    Available out of the box in every PulseFlow workspace.
                  </p>
                  <Button size="sm" asChild className="rounded-full">
                    <Link href="/signup">
                      Try this structure
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}

export function BentoCapabilitiesSection() {
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
            <Zap className="size-3" />
            All-In-One Productivity Suite
          </Badge>
          <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Save one day every week with connected tools.
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Replace fragmented task trackers, spreadsheets, and wiki tabs with unified cards built for speed.
          </p>
        </ScrollReveal>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {BENTO_FEATURES.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <ScrollReveal key={feature.title} delay={idx * 70}>
                <div
                  className={cn(
                    "group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-border/80 bg-linear-to-b p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl hover:shadow-indigo-500/10",
                    feature.accent
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "flex size-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110",
                          feature.iconBg
                        )}
                      >
                        <Icon className="size-5" />
                      </span>
                      <span className="rounded-full border border-border/70 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {feature.tag}
                      </span>
                    </div>

                    <h3 className="mt-4 font-heading text-lg font-semibold text-foreground">
                      {feature.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {feature.description}
                    </p>
                  </div>

                  {feature.preview}
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function DepartmentSolutionsSection() {
  const [activeDept, setActiveDept] = React.useState<string>("engineering");
  const current =
    DEPARTMENT_USE_CASES.find((d) => d.id === activeDept) ?? DEPARTMENT_USE_CASES[0];

  return (
    <section className="border-t border-border/70 bg-muted/20 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-xl">
            <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
              <Users className="size-3" />
              Built For Every Team
            </Badge>
            <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Tailored workflows across your entire company.
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Department workflows"
            className="flex flex-wrap gap-1.5 rounded-2xl border border-border bg-card p-1.5 shadow-2xs"
          >
            {DEPARTMENT_USE_CASES.map((dept) => {
              const isSelected = dept.id === current.id;
              return (
                <button
                  key={dept.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveDept(dept.id)}
                  className={cn(
                    "rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 sm:text-sm",
                    isSelected
                      ? "bg-brand-gradient text-white shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {dept.name}
                </button>
              );
            })}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={100} className="mt-10">
          <div className="grid gap-8 rounded-3xl border border-border bg-card p-6 shadow-lg sm:p-10 lg:grid-cols-[1.2fr_1fr]">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <BarChart3 className="size-3.5" />
                {current.name} Solution
              </div>
              <h3 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {current.headline}
              </h3>
              <p className="text-base leading-relaxed text-muted-foreground">
                {current.description}
              </p>

              <ul className="space-y-2.5 pt-2">
                {current.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-start gap-2.5 text-sm text-foreground">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-4 pt-3">
                <Button asChild className="rounded-full">
                  <Link href="/signup">
                    Launch {current.name} Template
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <span className="text-xs text-muted-foreground">
                  Workflow sponsor: <strong className="text-foreground">{current.lead}</strong> ({current.leadRole})
                </span>
              </div>
            </div>

            {/* Metrics Panel */}
            <div className="grid gap-3.5 self-center">
              {current.metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="group flex items-center justify-between rounded-2xl border border-border bg-background/80 p-5 transition-all duration-300 hover:scale-[1.02] hover:border-primary/40 hover:shadow-md"
                >
                  <span className="text-sm font-medium text-muted-foreground">
                    {metric.label}
                  </span>
                  <span className="text-gradient font-heading text-2xl font-bold sm:text-3xl">
                    {metric.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}

export function TestimonialsAndCtaSection() {
  return (
    <>
      {/* Testimonials */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="mx-auto max-w-2xl text-center">
            <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
              Customer Stories
            </Badge>
            <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Trusted by high-velocity product teams.
            </h2>
          </ScrollReveal>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((item, idx) => (
              <ScrollReveal key={item.author} delay={idx * 90}>
                <div className="group flex h-full flex-col justify-between rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl">
                  <div>
                    <Quote className="size-7 text-primary/40 transition-transform duration-300 group-hover:scale-110 group-hover:text-primary" />
                    <p className="mt-4 text-sm leading-relaxed text-foreground">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  <div className="mt-6 flex items-center gap-3 border-t border-border pt-4">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
                        item.accent
                      )}
                    >
                      {item.initials}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{item.author}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.role} · {item.company}
                      </p>
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="pb-20 sm:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal direction="zoom">
            <div className="bg-brand-gradient relative overflow-hidden rounded-3xl px-6 py-14 text-center text-white shadow-2xl shadow-indigo-500/20 sm:px-12 sm:py-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 2px 2px, white 1px, transparent 0)",
                  backgroundSize: "24px 24px",
                }}
              />

              <div className="relative mx-auto max-w-2xl space-y-5">
                <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
                  Ready to give your team one calm, powerful workspace?
                </h2>
                <p className="text-base text-white/85">
                  Create your PulseFlow workspace in under a minute, or sign in with your existing team credentials.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Button
                    size="lg"
                    asChild
                    className="rounded-full bg-white px-7 font-semibold text-indigo-700 shadow-lg transition-transform duration-200 hover:scale-[1.03] hover:bg-white/95"
                  >
                    <Link href="/signup">
                      Get Started Free
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    asChild
                    className="rounded-full border-white/40 bg-white/10 px-7 font-semibold text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
                  >
                    <Link href="/login">Log in to Workspace</Link>
                  </Button>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </>
  );
}
