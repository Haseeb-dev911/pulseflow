import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
  Layers,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";
import { ServicesInteractive } from "@/features/marketing/components/services-interactive";
import { SERVICE_OFFERINGS } from "@/features/marketing/data/marketing-data";

export const metadata: Metadata = {
  title: "Our Services — PulseFlow",
  description:
    "Explore PulseFlow workspace capabilities, role-based governance, live time tracking, and guided enterprise onboarding.",
};

const ICON_MAP = {
  "workspace-architecture": Layers,
  "rbac-governance": ShieldCheck,
  "time-analytics": Clock,
  "docs-whiteboards": FileText,
  "migration-onboarding": Rocket,
  "dedicated-sla": Headphones,
} as const;

export default function ServicesPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden py-16 sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -z-10 h-96 w-[800px] -translate-x-1/2 rounded-full bg-linear-to-b from-violet-500/15 via-pink-500/10 to-transparent blur-3xl"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="mx-auto max-w-3xl text-center">
            <Badge variant="outline" className="mb-4 border-primary/30 bg-primary/5 text-primary">
              Platform & Advisory Services
            </Badge>
            <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Everything your organization needs to{" "}
              <span className="text-gradient">deliver with precision.</span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
              From self-serve agile workspaces to white-glove enterprise migrations and RBAC architecture, PulseFlow meets your team at every stage of growth.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button
                size="lg"
                asChild
                className="bg-brand-gradient rounded-full border-0 px-7 font-semibold text-white"
              >
                <Link href="/signup">
                  Get Started Free
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="rounded-full px-7">
                <Link href="/contact">Talk to Solutions Team</Link>
              </Button>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Capabilities & Service Offerings */}
      <section id="capabilities" className="pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {SERVICE_OFFERINGS.map((service, idx) => {
              const Icon = ICON_MAP[service.id as keyof typeof ICON_MAP] ?? Layers;
              return (
                <ScrollReveal key={service.id} delay={idx * 70}>
                  <div className="group flex h-full flex-col justify-between rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`flex size-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${service.accent}`}
                        >
                          <Icon className="size-5" />
                        </span>
                        <Badge variant="secondary" className="text-[11px]">
                          {service.badge}
                        </Badge>
                      </div>

                      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-primary">
                        {service.subtitle}
                      </p>
                      <h2 className="mt-1 font-heading text-xl font-bold text-foreground">
                        {service.title}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {service.description}
                      </p>
                    </div>

                    <ul className="mt-6 space-y-2 border-t border-border pt-4">
                      {service.deliverables.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-foreground">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Pricing & FAQ */}
      <ServicesInteractive />
    </>
  );
}
