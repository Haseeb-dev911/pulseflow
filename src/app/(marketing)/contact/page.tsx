import type { Metadata } from "next";
import { Building2, Clock, Mail, MessageSquare, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ContactForm } from "@/features/marketing/components/contact-form";
import { ScrollReveal } from "@/features/marketing/components/scroll-reveal";

export const metadata: Metadata = {
  title: "Contact Us — PulseFlow",
  description:
    "Get in touch with PulseFlow sales, enterprise onboarding, or technical support teams.",
};

const OFFICES = [
  {
    city: "San Francisco",
    address: "548 Market Street, Suite 41200, San Francisco, CA",
    lead: "John Carter · Executive & Product",
  },
  {
    city: "London",
    address: "24 Bishopsgate, Level 18, London EC2N 4BQ, UK",
    lead: "Sarah Mitchell · EMEA Operations",
  },
  {
    city: "New York",
    address: "225 Liberty Street, Floor 29, New York, NY",
    lead: "Tom Bennett · Enterprise Engineering",
  },
] as const;

export default function ContactPage() {
  return (
    <section className="relative overflow-hidden py-16 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -z-10 h-80 w-[760px] -translate-x-1/2 rounded-full bg-linear-to-b from-indigo-500/15 to-transparent blur-3xl"
      />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal className="mx-auto max-w-3xl text-center">
          <Badge variant="outline" className="mb-4 border-primary/30 bg-primary/5 text-primary">
            <MessageSquare className="size-3.5" />
            Contact PulseFlow
          </Badge>
          <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            Let&apos;s design the right{" "}
            <span className="text-gradient">workspace for your team.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Whether you are evaluating PulseFlow for 15 people or planning an organization-wide migration, our team responds quickly with real answers.
          </p>
        </ScrollReveal>

        <div className="mt-14 grid gap-10 lg:grid-cols-[1.25fr_1fr]">
          {/* Contact Form Card */}
          <ScrollReveal direction="left">
            <div className="rounded-3xl border border-border bg-card p-6 shadow-xl sm:p-8">
              <div className="mb-6 border-b border-border pb-4">
                <h2 className="font-heading text-xl font-bold text-foreground">
                  Send us a message
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Routed directly to Harry Dawson and our Solutions Engineering desk.
                </p>
              </div>
              <ContactForm />
            </div>
          </ScrollReveal>

          {/* Direct Channels & Offices */}
          <ScrollReveal direction="right" className="space-y-6">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
              <h3 className="font-heading text-base font-bold text-foreground">
                Direct channels
              </h3>
              <div className="mt-4 space-y-3.5 text-sm">
                <div className="flex items-center gap-3 text-muted-foreground">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Mail className="size-4" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">Email</p>
                    <p className="font-medium text-foreground">hello@pulseflow.io</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-muted-foreground">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Phone className="size-4" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">Enterprise Desk</p>
                    <p className="font-medium text-foreground">+1 (415) 890-4210</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-muted-foreground">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Clock className="size-4" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">Response SLA</p>
                    <p className="font-medium text-foreground">
                      Under 2 business hours (Mon–Fri)
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="px-1 font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Global Hubs
              </h3>
              {OFFICES.map((office) => (
                <div
                  key={office.city}
                  className="group rounded-2xl border border-border bg-card p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex items-center gap-2 font-heading text-base font-bold text-foreground">
                    <Building2 className="size-4 text-primary" />
                    <span>{office.city}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{office.address}</p>
                  <p className="mt-2 text-xs font-medium text-primary">{office.lead}</p>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
