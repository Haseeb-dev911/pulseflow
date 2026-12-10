import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Globe2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";
import { TeamGrid } from "@/features/marketing/components/team-grid";

export const metadata: Metadata = {
  title: "Our Team — PulseFlow",
  description:
    "Meet the builders, designers, and solutions leaders behind PulseFlow.",
};

export default function TeamPage() {
  return (
    <>
      <section className="relative overflow-hidden py-16 sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -z-10 h-80 w-[760px] -translate-x-1/2 rounded-full bg-linear-to-b from-indigo-500/15 to-transparent blur-3xl"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="mx-auto max-w-3xl text-center">
            <Badge variant="outline" className="mb-4 border-primary/30 bg-primary/5 text-primary">
              <Users className="size-3.5" />
              Meet The Builders
            </Badge>
            <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              The people crafting{" "}
              <span className="text-gradient">PulseFlow every day.</span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
              We are a distributed team of engineers, product designers, and workflow specialists united by a passion for fast, thoughtful software.
            </p>
          </ScrollReveal>

          {/* Filterable Team Directory */}
          <div className="mt-12">
            <TeamGrid />
          </div>
        </div>
      </section>

      {/* Hiring / Culture Banner */}
      <section className="pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal direction="zoom">
            <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-border bg-card p-8 shadow-lg sm:p-10 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                  <Globe2 className="size-3.5" />
                  Remote-friendly culture
                </span>
                <h2 className="font-heading text-2xl font-bold text-foreground sm:text-3xl">
                  Want to partner with our team or explore open roles?
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Reach out to Tom Bennett and Sarah Mitchell&apos;s teams across San Francisco, London, New York, and Toronto.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  asChild
                  className="bg-brand-gradient rounded-full border-0 px-6 font-semibold text-white"
                >
                  <Link href="/contact">
                    Get in touch
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button variant="outline" asChild className="rounded-full px-6">
                  <Link href="/about">Read our story</Link>
                </Button>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </>
  );
}
