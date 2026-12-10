"use client";

import * as React from "react";
import { CheckCircle2, Cookie, FileText, Lock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const POLICY_SECTIONS = [
  {
    id: "privacy",
    title: "Privacy Policy",
    icon: FileText,
    updated: "Effective December 1, 2026",
    summary:
      "We collect only the account and workspace telemetry required to run your Spaces, tasks, and collaborative workflows cleanly.",
    points: [
      {
        heading: "1. Information You Provide",
        body: "When you sign up for PulseFlow, we store your name, work email address, workspace hierarchy metadata, and optional profile preferences.",
      },
      {
        heading: "2. Workspace Ownership",
        body: "Your organization retains 100% ownership of all Spaces, Lists, Tasks, Docs, and Time Entries created inside your tenant. PulseFlow never sells customer data.",
      },
      {
        heading: "3. Controlled Access & Sharing",
        body: "External Guests only see Lists or Tasks explicitly shared with them by an Owner, Admin, or Team Lead.",
      },
    ],
  },
  {
    id: "security",
    title: "Security & RBAC Compliance",
    icon: ShieldCheck,
    updated: "Audited Q4 2026",
    summary:
      "Security is enforced at both the transport layer and PulseFlow's 5-tier Role-Based Access Control engine.",
    points: [
      {
        heading: "1. Encryption in Transit & at Rest",
        body: "All workspace traffic uses TLS 1.3 encryption, and persisted workspace objects are encrypted with AES-256 standards.",
      },
      {
        heading: "2. Granular 5-Tier RBAC",
        body: "Distinct scopes for Owner, Admin, Team Lead, Developer/Member, and Guest prevent accidental edits to billing, custom fields, or private Spaces.",
      },
      {
        heading: "3. Continuous Audit Logging",
        body: "Role changes, member invitations, and Space archive actions are timestamped for transparent security reviews.",
      },
    ],
  },
  {
    id: "terms",
    title: "Terms of Service",
    icon: Lock,
    updated: "Effective December 1, 2026",
    summary:
      "Clear, plain-English terms governing workspace subscriptions, uptime commitments, and acceptable platform usage.",
    points: [
      {
        heading: "1. Account Responsibility",
        body: "Workspace Owners and Admins are responsible for managing member seats, reviewing external Guest permissions, and maintaining credential hygiene.",
      },
      {
        heading: "2. Service Availability",
        body: "PulseFlow targets 99.9% uptime across core task views, time tracking, and authentication services, backed by Enterprise SLA options.",
      },
      {
        heading: "3. Fair & Lawful Usage",
        body: "Customers agree not to probe, reverse-engineer, or disrupt multi-tenant infrastructure or attempt unauthorized cross-workspace access.",
      },
    ],
  },
  {
    id: "retention",
    title: "Cookies & Data Retention",
    icon: Cookie,
    updated: "Updated November 15, 2026",
    summary:
      "Essential session storage keeps your theme, workspace selection, and authentication state responsive without third-party ad tracking.",
    points: [
      {
        heading: "1. Essential Session Storage",
        body: "We use minimal local storage and session tokens solely to remember your color theme (light/dark) and active workspace context.",
      },
      {
        heading: "2. Archive & Export Rights",
        body: "Archived Spaces and Lists can be restored by authorized Admins or permanently deleted upon written workspace owner request.",
      },
      {
        heading: "3. Zero Ad-Network Trackers",
        body: "PulseFlow does not embed third-party advertising pixels or cross-site behavioral tracking scripts.",
      },
    ],
  },
] as const;

export function PolicyViewer() {
  const [activeId, setActiveId] = React.useState<string>("privacy");

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
      {/* Sticky Policy Navigation */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-border bg-card p-3 shadow-2xs">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Policy Sections
          </p>
          <nav aria-label="Policy sections" className="space-y-1">
            {POLICY_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const isSelected = activeId === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  onClick={() => setActiveId(sec.id)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                    isSelected
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{sec.title}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Policy Content Cards */}
      <div className="space-y-8">
        {POLICY_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.id}
              id={sec.id}
              className="scroll-mt-28 rounded-2xl border border-border bg-card p-6 shadow-xs transition-all duration-300 hover:border-primary/30 sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-heading text-xl font-bold text-foreground">
                      {sec.title}
                    </h2>
                    <p className="text-xs text-muted-foreground">{sec.updated}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-3.5" />
                  Verified Policy
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-foreground">
                {sec.summary}
              </p>

              <div className="mt-6 grid gap-4">
                {sec.points.map((pt) => (
                  <div
                    key={pt.heading}
                    className="rounded-xl border border-border/80 bg-background/70 p-4"
                  >
                    <h3 className="font-heading text-sm font-semibold text-foreground">
                      {pt.heading}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {pt.body}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
