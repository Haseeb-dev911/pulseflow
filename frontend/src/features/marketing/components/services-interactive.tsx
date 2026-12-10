"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";
import { PRICING_TIERS } from "@/features/marketing/data/marketing-data";
import { cn } from "@/lib/utils";

const SERVICE_FAQS = [
  {
    q: "Can we migrate existing projects from Jira, Asana, or Trello?",
    a: "Yes. Our Solutions Engineering team led by Harry Dawson maps your existing statuses, folders, and assignees into PulseFlow's 6-level hierarchy with zero downtime.",
  },
  {
    q: "How does PulseFlow's role-based access control work?",
    a: "Every workspace includes five built-in operational tiers—Owner, Admin, Team Lead, Developer/Member, and External Guest—so permissions stay consistent across Spaces and Lists.",
  },
  {
    q: "Do we need a credit card to test the platform?",
    a: "Not at all. Click Sign up to create a free workspace immediately, or Log in with the built-in developer role switcher to explore every permission tier.",
  },
  {
    q: "Is live time tracking included without extra add-ons?",
    a: "Yes. Task timers, manual time entries, and team timesheet rollups are native to the Unlimited, Business, and Enterprise plans.",
  },
] as const;

export function ServicesInteractive() {
  const [annual, setAnnual] = React.useState(true);
  const [openFaq, setOpenFaq] = React.useState<number | null>(0);

  return (
    <>
      {/* Interactive Pricing & Service Tiers */}
      <section id="tiers" className="border-t border-border/70 bg-muted/20 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="flex flex-col items-center justify-between gap-6 text-center md:flex-row md:text-left">
            <div>
              <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
                Flexible Plans
              </Badge>
              <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Simple pricing that grows with every Space.
              </h2>
            </div>

            {/* Monthly / Annual Billing Switch */}
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setAnnual(false)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-semibold transition-all",
                  !annual
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnual(true)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all",
                  annual
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>Annual</span>
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                  Save 22%
                </span>
              </button>
            </div>
          </ScrollReveal>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PRICING_TIERS.map((tier, idx) => (
              <ScrollReveal key={tier.name} delay={idx * 75}>
                <div
                  className={cn(
                    "group relative flex h-full flex-col justify-between rounded-2xl border bg-card p-6 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl",
                    tier.popular
                      ? "border-primary shadow-lg shadow-indigo-500/10 ring-1 ring-primary/30"
                      : "border-border hover:border-primary/40"
                  )}
                >
                  {tier.popular && (
                    <span className="bg-brand-gradient absolute -top-3 left-6 rounded-full px-3 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                      Most Popular
                    </span>
                  )}

                  <div>
                    <h3 className="font-heading text-lg font-bold text-foreground">
                      {tier.name}
                    </h3>
                    <p className="mt-1.5 min-h-[40px] text-xs leading-relaxed text-muted-foreground">
                      {tier.tagline}
                    </p>

                    <div className="mt-5 flex items-baseline gap-1.5 border-b border-border pb-5">
                      <span className="font-heading text-4xl font-extrabold tracking-tight text-foreground">
                        {annual ? tier.annualPrice : tier.monthlyPrice}
                      </span>
                      <span className="text-xs text-muted-foreground">{tier.unit}</span>
                    </div>

                    <ul className="mt-5 space-y-2.5">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-foreground">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    asChild
                    variant={tier.popular ? "default" : "outline"}
                    className={cn(
                      "mt-6 w-full rounded-full transition-transform duration-200 group-hover:scale-[1.02]",
                      tier.popular && "bg-brand-gradient border-0 text-white"
                    )}
                  >
                    <Link href={tier.ctaHref}>
                      {tier.ctaLabel}
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section id="faq" className="py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight text-foreground">
              Frequently asked questions
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Everything you need to know about onboarding, permissions, and service SLAs.
            </p>
          </ScrollReveal>

          <div className="mt-10 space-y-3">
            {SERVICE_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <ScrollReveal key={item.q} delay={idx * 60}>
                  <div className="overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/40">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="font-heading text-sm font-semibold text-foreground sm:text-base">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform duration-300",
                          isOpen && "rotate-180 text-primary"
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-border/70 px-5 py-4 text-sm leading-relaxed text-muted-foreground">
                        {item.a}
                      </div>
                    )}
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
