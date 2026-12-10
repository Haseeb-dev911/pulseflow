import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, PlayCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HeroWorkspacePreview } from "@/features/marketing/components/hero-workspace-preview";
import {
  BentoCapabilitiesSection,
  DepartmentSolutionsSection,
  HierarchyExplorerSection,
  TestimonialsAndCtaSection,
} from "@/features/marketing/components/home-sections";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";

export const metadata: Metadata = {
  title: "PulseFlow — One App to Replace Them All | Project & Sprint Workspace",
  description:
    "Organize Spaces, Folders, Lists, Tasks, Docs, and Live Time Tracking with role-based permissions in PulseFlow.",
};

const TRUSTED_BRANDS = [
  "Northstar Labs",
  "Oakridge Systems",
  "Brightline Studio",
  "Crestview Digital",
  "Westbridge Cloud",
] as const;

export default function HomePage() {
  return (
    <>
      {/* Hero Section */}
      <section className="relative overflow-hidden pb-20 pt-14 sm:pb-28 sm:pt-20">
        {/* Background ambient gradients */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -z-10 h-[520px] w-[960px] -translate-x-1/2 rounded-full bg-linear-to-b from-indigo-500/15 via-violet-500/10 to-transparent blur-3xl"
        />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <ScrollReveal direction="down">
              <Badge
                variant="outline"
                className="mb-5 inline-flex items-center gap-1.5 rounded-full border-primary/30 bg-primary/5 px-3.5 py-1 text-xs font-medium text-primary"
              >
                <Sparkles className="size-3.5" />
                The Everything App for Modern Work
              </Badge>
            </ScrollReveal>

            <ScrollReveal delay={70}>
              <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl lg:leading-[1.08]">
                One workspace to{" "}
                <span className="text-gradient">plan, track, and ship</span>{" "}
                every project.
              </h1>
            </ScrollReveal>

            <ScrollReveal delay={140}>
              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Bring tasks, sprints, Kanban boards, collaborative docs, goals, and live time tracking together—backed by role-based access control built for real teams.
              </p>
            </ScrollReveal>

            <ScrollReveal delay={200}>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <Button
                  size="lg"
                  asChild
                  className="bg-brand-gradient h-12 rounded-full border-0 px-8 text-base font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:scale-[1.03] hover:opacity-95 hover:shadow-xl hover:shadow-indigo-500/30"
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
                  className="h-12 rounded-full px-7 text-base font-medium transition-all duration-200 hover:scale-[1.02]"
                >
                  <Link href="/login">
                    <PlayCircle className="size-4 text-primary" />
                    Sign in to Workspace
                  </Link>
                </Button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                  Free forever for small teams
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-primary" />
                  5-role RBAC out of the box
                </span>
                <span>No credit card required</span>
              </div>
            </ScrollReveal>
          </div>

          {/* Interactive ClickUp Workspace Showcase */}
          <ScrollReveal delay={260} direction="zoom" className="mt-14">
            <HeroWorkspacePreview />
          </ScrollReveal>

          {/* Trusted Companies Strip */}
          <ScrollReveal delay={120} className="mt-16 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Trusted by product, engineering, and agency teams
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
              {TRUSTED_BRANDS.map((brand) => (
                <span
                  key={brand}
                  className="font-heading text-sm font-semibold tracking-tight text-muted-foreground/80 transition-colors hover:text-foreground sm:text-base"
                >
                  {brand}
                </span>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Interactive 6-level Hierarchy Explorer */}
      <HierarchyExplorerSection />

      {/* Bento Capabilities Grid */}
      <BentoCapabilitiesSection />

      {/* Department Solutions Switcher */}
      <DepartmentSolutionsSection />

      {/* Testimonials & Bottom CTA */}
      <TestimonialsAndCtaSection />
    </>
  );
}
