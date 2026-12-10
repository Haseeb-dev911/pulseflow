"use client";

import * as React from "react";
import { MapPin, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";
import { TEAM_MEMBERS, type TeamMember } from "@/features/marketing/data/marketing-data";
import { cn } from "@/lib/utils";

const DEPARTMENTS: readonly ("All" | TeamMember["department"])[] = [
  "All",
  "Leadership",
  "Engineering",
  "Product & Design",
  "Customer Success",
] as const;

export function TeamGrid() {
  const [selectedDept, setSelectedDept] =
    React.useState<(typeof DEPARTMENTS)[number]>("All");

  const filteredMembers =
    selectedDept === "All"
      ? TEAM_MEMBERS
      : TEAM_MEMBERS.filter((m) => m.department === selectedDept);

  return (
    <div>
      {/* Department Filter Pills */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {DEPARTMENTS.map((dept) => {
          const isActive = selectedDept === dept;
          return (
            <button
              key={dept}
              type="button"
              onClick={() => setSelectedDept(dept)}
              className={cn(
                "rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-200 sm:text-sm",
                isActive
                  ? "bg-brand-gradient border-transparent text-white shadow-sm"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              )}
            >
              {dept}
            </button>
          );
        })}
      </div>

      {/* Team Cards */}
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {filteredMembers.map((member, idx) => (
          <ScrollReveal key={member.id} delay={idx * 65}>
            <article className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/45 hover:shadow-xl">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={cn(
                      "flex size-14 items-center justify-center rounded-2xl bg-linear-to-br font-heading text-lg font-bold text-white shadow-md transition-transform duration-500 group-hover:scale-110 group-hover:rotate-2",
                      member.gradient
                    )}
                  >
                    {member.initials}
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {member.department}
                  </Badge>
                </div>

                <h3 className="mt-5 font-heading text-lg font-bold text-foreground">
                  {member.name}
                </h3>
                <p className="text-xs font-medium text-primary">{member.role}</p>

                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {member.bio}
                </p>
              </div>

              <div className="mt-5 space-y-2 border-t border-border pt-4 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-primary" />
                  <span className="truncate font-medium text-foreground">
                    {member.focus}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="size-3.5" />
                  <span>{member.location}</span>
                </div>
              </div>
            </article>
          </ScrollReveal>
        ))}
      </div>
    </div>
  );
}
