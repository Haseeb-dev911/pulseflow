import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, HeartHandshake, Layers, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";

export const metadata: Metadata = {
  title: "About Us — PulseFlow",
  description:
    "Learn how PulseFlow was built to unify tasks, sprints, docs, and role-based permissions into one structured workspace.",
};

const COMPANY_STATS = [
  { label: "Active Workspaces", value: "18,000+" },
  { label: "Tasks Completed Weekly", value: "2.4M" },
  { label: "Median Uptime", value: "99.98%" },
  { label: "Countries Supported", value: "64" },
] as const;

const CORE_VALUES = [
  {
    title: "Clarity Over Noise",
    description:
      "Teams move faster when every project follows a predictable Space, Folder, List, and Subtask structure.",
    icon: Layers,
    accent: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  },
  {
    title: "Speed As a Feature",
    description:
      "Every view switch, checklist toggle, and keyboard shortcut is tuned to respond instantaneously without friction.",
    icon: Zap,
    accent: "bg-pink-500/10 text-pink-600 dark:text-pink-400",
  },
  {
    title: "Security By Design",
    description:
      "Five clear role levels ensure Owners, Admins, Team Leads, Members, and Guests see exactly what they need.",
    icon: ShieldCheck,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    title: "Customer Partnership",
    description:
      "We ship weekly improvements shaped directly by engineering leads, creative directors, and operations managers.",
    icon: HeartHandshake,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
] as const;

const MILESTONES = [
  {
    year: "2023",
    title: "Founded in San Francisco & London",
    detail:
      "John Carter and Sarah Mitchell sketched the first 6-level hierarchy engine to replace disconnected sprint spreadsheets.",
  },
  {
    year: "2024",
    title: "Multi-View Engine & RBAC Launch",
    detail:
      "Introduced unified List, Board, and Timeline views alongside native 5-tier Role-Based Access Control.",
  },
  {
    year: "2025",
    title: "Docs, Goals & Live Time Tracking",
    detail:
      "Expanded into a complete ClickUp-inspired operating system for product, engineering, and agency teams.",
  },
  {
    year: "2026",
    title: "PulseFlow 2.0 Workspace Platform",
    detail:
      "Delivering sub-50ms transitions, custom workflows, and enterprise onboarding for 18,000+ teams worldwide.",
  },
] as const;

export default function AboutPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden py-16 sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -z-10 h-96 w-[780px] -translate-x-1/2 rounded-full bg-linear-to-b from-indigo-500/15 to-transparent blur-3xl"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="mx-auto max-w-3xl text-center">
            <Badge variant="outline" className="mb-4 border-primary/30 bg-primary/5 text-primary">
              <Compass className="size-3.5" />
              Our Story & Mission
            </Badge>
            <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              We build the workspace that{" "}
              <span className="text-gradient">gives teams back their focus.</span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
              PulseFlow started with a simple observation: modern teams lose hours every day jumping between chat threads, docs, sprint boards, and timesheets. We set out to unify them inside one calm, structured platform.
            </p>
          </ScrollReveal>

          {/* Stats Band */}
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY_STATS.map((stat, idx) => (
              <ScrollReveal key={stat.label} delay={idx * 70}>
                <div className="group rounded-2xl border border-border bg-card p-6 text-center transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg">
                  <p className="text-gradient font-heading text-3xl font-extrabold sm:text-4xl">
                    {stat.value}
                  </p>
                  <p className="mt-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {stat.label}
                  </p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Core Values */}
      <section className="border-y border-border/70 bg-muted/25 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Principles behind every release
            </h2>
            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
              The design and engineering commitments that guide our product roadmap.
            </p>
          </ScrollReveal>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {CORE_VALUES.map((val, idx) => {
              const Icon = val.icon;
              return (
                <ScrollReveal key={val.title} delay={idx * 80}>
                  <div className="group flex h-full gap-4 rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg">
                    <span
                      className={`flex size-12 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${val.accent}`}
                    >
                      <Icon className="size-6" />
                    </span>
                    <div>
                      <h3 className="font-heading text-lg font-semibold text-foreground">
                        {val.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        {val.description}
                      </p>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Journey Timeline & Founder Note */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <ScrollReveal>
                <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground">
                  Our journey from 2023 to today
                </h2>
              </ScrollReveal>

              <div className="mt-8 space-y-4">
                {MILESTONES.map((item, idx) => (
                  <ScrollReveal key={item.year} delay={idx * 75}>
                    <div className="group flex gap-4 rounded-2xl border border-border bg-card p-5 transition-all duration-300 hover:border-primary/40 hover:shadow-md">
                      <span className="bg-brand-gradient flex h-9 w-16 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold text-white">
                        {item.year}
                      </span>
                      <div>
                        <h3 className="font-heading text-base font-semibold text-foreground">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                      </div>
                    </div>
                  </ScrollReveal>
                ))}
              </div>
            </div>

            <ScrollReveal direction="right" className="self-center">
              <div className="rounded-3xl border border-border bg-card p-8 shadow-xl">
                <Sparkles className="size-8 text-primary" />
                <blockquote className="mt-5 font-heading text-xl font-semibold leading-snug text-foreground">
                  &ldquo;Great software feels quiet. When your hierarchy and permissions are right, teams stop managing tools and start shipping work they are proud of.&rdquo;
                </blockquote>
                <div className="mt-6 flex items-center gap-3 border-t border-border pt-5">
                  <span className="flex size-11 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                    JC
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">John Carter</p>
                    <p className="text-xs text-muted-foreground">
                      Co-Founder & CEO, PulseFlow
                    </p>
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button asChild className="rounded-full">
                    <Link href="/team">
                      Meet our team
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button variant="outline" asChild className="rounded-full">
                    <Link href="/signup">Start free workspace</Link>
                  </Button>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>
    </>
  );
}
