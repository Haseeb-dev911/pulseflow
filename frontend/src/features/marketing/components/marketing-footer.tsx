"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Mail } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/common/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Homepage", href: "/" },
      { label: "Our Services", href: "/services" },
      { label: "Workspace Login", href: "/login" },
      { label: "Create Account", href: "/signup" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "/about" },
      { label: "Our Team", href: "/team" },
      { label: "Contact Us", href: "/contact" },
      { label: "Enterprise Sales", href: "/contact" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Sprint Templates", href: "/services#tiers" },
      { label: "RBAC Overview", href: "/services#capabilities" },
      { label: "Guided Onboarding", href: "/signup" },
      { label: "Help & FAQ", href: "/services#faq" },
    ],
  },
  {
    title: "Policy & Trust",
    links: [
      { label: "Privacy Policy", href: "/policy#privacy" },
      { label: "Security & RBAC", href: "/policy#security" },
      { label: "Terms of Service", href: "/policy#terms" },
      { label: "Data Retention", href: "/policy#retention" },
    ],
  },
] as const;

export function MarketingFooter() {
  const [email, setEmail] = React.useState("");

  function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid work email address.");
      return;
    }
    toast.success("Subscribed to PulseFlow product updates.");
    setEmail("");
  }

  return (
    <footer className="border-t border-border bg-card/60">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_2fr]">
          {/* Brand & Newsletter */}
          <div className="space-y-5">
            <Link href="/" className="inline-block">
              <BrandLogo size="lg" showTagline />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              The structured all-in-one workspace built for high-clarity teams. Plan sprints, manage docs, track time, and enforce role-based access in one place.
            </p>

            <form onSubmit={handleSubscribe} className="max-w-sm space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
                Product release notes
              </p>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="john@company.com"
                    aria-label="Work email for release notes"
                    className="h-9 bg-background pl-9 text-sm"
                  />
                </div>
                <Button type="submit" size="sm" className="h-9 px-4">
                  Subscribe
                </Button>
              </div>
            </form>

            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" />
              All workspace services operational
            </div>
          </div>

          {/* Link Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title} className="space-y-3.5">
                <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
                  {column.title}
                </h3>
                <ul className="space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="group inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <span>{link.label}</span>
                        <ArrowUpRight className="size-3 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© 2026 PulseFlow Inc. All rights reserved. Built for modern execution.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/policy#privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/policy#terms" className="hover:text-foreground">
              Terms
            </Link>
            <Link href="/policy#security" className="hover:text-foreground">
              Security
            </Link>
            <Link href="/contact" className="hover:text-foreground">
              Support
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
