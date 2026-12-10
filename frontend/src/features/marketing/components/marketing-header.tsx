"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/common/brand-logo";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { MARKETING_NAV_LINKS } from "@/features/marketing/data/marketing-data";
import { cn } from "@/lib/utils";

export function MarketingHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const setHasHydrated = useAuthStore((s) => s.setHasHydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  React.useEffect(() => {
    if (!hasHydrated && useAuthStore.persist?.hasHydrated()) {
      setHasHydrated(true);
    }
  }, [hasHydrated, setHasHydrated]);

  React.useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const showWorkspaceShortcut = hasHydrated && isAuthenticated && Boolean(user);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-300",
        scrolled
          ? "border-b border-border/80 bg-background/85 shadow-sm backdrop-blur-xl"
          : "border-b border-transparent bg-background/60 backdrop-blur-md"
      )}
    >
      {/* Subtle ClickUp-inspired top announcement bar */}
      <div className="hidden border-b border-border/50 bg-muted/40 px-4 py-1.5 text-center text-xs text-muted-foreground sm:block">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-primary" />
          <span>
            <strong className="font-medium text-foreground">PulseFlow 2.0</strong> — Role-based spaces, Kanban boards, and live time tracking in one workspace.
          </span>
          <Link
            href="/services"
            className="ml-1 inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
          >
            Explore capabilities
            <ArrowRight className="size-3" />
          </Link>
        </span>
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          href="/"
          className="rounded-lg transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandLogo size="md" />
        </Link>

        {/* Desktop Nav */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-border/70 bg-card/70 px-1.5 py-1 shadow-2xs lg:flex"
        >
          {MARKETING_NAV_LINKS.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all duration-200",
                  isActive
                    ? "bg-primary/12 text-primary shadow-2xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <ThemeToggle variant="toggle" />

          {showWorkspaceShortcut && (
            <Button
              variant="outline"
              size="sm"
              asChild
              className="hidden rounded-full border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 xl:inline-flex"
            >
              <Link href="/home">
                Open Workspace
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          )}

          <div className="hidden items-center gap-2 sm:flex">
            <Button
              variant="ghost"
              size="sm"
              asChild
              className="rounded-full px-4 font-medium text-foreground hover:bg-muted"
            >
              <Link href="/login">Log in</Link>
            </Button>
            <Button
              size="sm"
              asChild
              className="bg-brand-gradient rounded-full border-0 px-4 font-semibold text-white shadow-sm shadow-indigo-500/25 transition-all duration-200 hover:scale-[1.03] hover:opacity-95 hover:shadow-md hover:shadow-indigo-500/30"
            >
              <Link href="/signup">
                Sign up
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {/* Mobile Drawer */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="flex flex-col justify-between p-6">
              <div>
                <SheetHeader className="px-0 pb-6 text-left">
                  <SheetTitle className="flex items-center">
                    <BrandLogo size="md" />
                  </SheetTitle>
                </SheetHeader>

                <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
                  <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      pathname === "/"
                        ? "bg-primary/10 text-primary"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    Home
                  </Link>
                  {MARKETING_NAV_LINKS.map((item) => {
                    const isActive = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "text-foreground hover:bg-muted"
                        )}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="space-y-2.5 border-t border-border pt-5">
                {showWorkspaceShortcut && (
                  <Button variant="outline" className="w-full" asChild>
                    <Link href="/home" onClick={() => setMobileOpen(false)}>
                      Open Workspace
                    </Link>
                  </Button>
                )}
                <Button variant="outline" className="w-full" asChild>
                  <Link href="/login" onClick={() => setMobileOpen(false)}>
                    Log in
                  </Link>
                </Button>
                <Button className="bg-brand-gradient w-full border-0 text-white" asChild>
                  <Link href="/signup" onClick={() => setMobileOpen(false)}>
                    Sign up Free
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
