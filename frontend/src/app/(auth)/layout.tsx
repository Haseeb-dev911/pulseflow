import * as React from "react";
import { CheckCircle2, FolderKanban, Layers, ShieldCheck } from "lucide-react";
import {
  AuthThemeToggle,
  PulseFlowBrand,
} from "@/features/auth/components/auth-ui-primitives";

const HIERARCHY_ITEMS = [
  {
    level: "Workspace",
    name: "PulseFlow Product Studio",
    meta: "5 members · RBAC active",
    icon: ShieldCheck,
    accent: "bg-primary/12 text-primary",
  },
  {
    level: "Space",
    name: "Core Engineering",
    meta: "2 folders · 5 lists",
    icon: Layers,
    accent: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  },
  {
    level: "Sprint List",
    name: "Sprint 14 — Platform API",
    meta: "List · Board · Timeline",
    icon: FolderKanban,
    accent: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
  },
] as const;

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[440px_1fr] xl:grid-cols-[480px_1fr]">
      {/* Architectural workspace preview rail */}
      <aside className="relative hidden flex-col justify-between border-r border-border bg-card p-8 lg:flex xl:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
          style={{
            backgroundImage:
              "radial-gradient(var(--border) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <PulseFlowBrand href="/login" />
          <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            v2.0
          </span>
        </div>

        <div className="relative z-10 my-auto space-y-6 py-8">
          <div className="space-y-2.5">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              Structured execution from workspace down to every subtask.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Organize spaces, folders, and direct lists with role-aware
              permissions across engineering, operations, and external partners.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
              <span className="text-xs font-medium text-foreground">
                Workspace hierarchy
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-3" />
                Live sync
              </span>
            </div>

            <div className="space-y-2">
              {HIERARCHY_ITEMS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.name}
                    style={{ marginLeft: `${idx * 12}px` }}
                    className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5"
                  >
                    <span
                      className={`flex size-7 shrink-0 items-center justify-center rounded-md ${item.accent}`}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">
                        {item.name}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {item.level} · {item.meta}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-border pt-5 text-xs text-muted-foreground">
          <span>Role-based access control</span>
          <span className="font-mono">OWNER → GUEST</span>
        </div>
      </aside>

      {/* Main auth surface */}
      <div className="relative flex min-h-screen flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between px-6 sm:px-8">
          <div className="lg:hidden">
            <PulseFlowBrand href="/login" />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <AuthThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 pb-12 pt-2 sm:px-6">
          <div className="w-full max-w-[430px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
