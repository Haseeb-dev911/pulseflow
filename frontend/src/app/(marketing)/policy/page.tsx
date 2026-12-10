import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PolicyViewer } from "@/features/marketing/components/policy-viewer";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";

export const metadata: Metadata = {
  title: "Policy & Trust Center — PulseFlow",
  description:
    "Review PulseFlow's Privacy Policy, RBAC Security standards, Terms of Service, and Data Retention commitments.",
};

export default function PolicyPage() {
  return (
    <section className="relative overflow-hidden py-16 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -z-10 h-80 w-[760px] -translate-x-1/2 rounded-full bg-linear-to-b from-indigo-500/12 to-transparent blur-3xl"
      />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="mb-12 flex flex-col items-start justify-between gap-6 border-b border-border pb-10 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <Badge variant="outline" className="mb-4 border-primary/30 bg-primary/5 text-primary">
              <ShieldCheck className="size-3.5" />
              Trust & Governance
            </Badge>
            <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Privacy, Security &{" "}
              <span className="text-gradient">Workspace Policy</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              Transparent standards explaining how PulseFlow protects your workspace data, enforces role-based boundaries, and honors customer ownership.
            </p>
          </div>

          <Button variant="outline" asChild className="rounded-full">
            <Link href="/contact">
              Ask Oliver Grant&apos;s Security Team
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </ScrollReveal>

        <PolicyViewer />
      </div>
    </section>
  );
}
