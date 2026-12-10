"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, Eye, EyeOff, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

function useIsClient() {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

/**
 * Architectural PulseFlow brand mark & wordmark for auth and onboarding surfaces.
 */
export function PulseFlowBrand({
  href = "/login",
  size = "default",
}: {
  href?: string;
  size?: "default" | "sm";
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs",
          size === "sm" ? "size-7" : "size-8"
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={size === "sm" ? "size-4" : "size-4.5"}
        >
          <path
            d="M4 13.5h3.5l2.2-6 4 9 2.3-4.5H20"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="flex flex-col">
        <span
          className={cn(
            "font-heading font-semibold tracking-tight text-foreground leading-none",
            size === "sm" ? "text-sm" : "text-base"
          )}
        >
          PulseFlow
        </span>
      </span>
    </Link>
  );
}

/**
 * Lightweight light/dark toggle backed by ThemeProvider.
 */
export function AuthThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isClient = useIsClient();

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      onClick={toggleTheme}
      aria-label={
        isClient && resolvedTheme === "dark"
          ? "Switch to light mode"
          : "Switch to dark mode"
      }
      className={cn("rounded-lg bg-background/80", className)}
    >
      {isClient && resolvedTheme === "dark" ? (
        <Sun className="size-4" />
      ) : (
        <Moon className="size-4" />
      )}
    </Button>
  );
}

/**
 * Shared password input with accessible show/hide visibility toggle.
 */
export function PasswordInput({
  id,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type"> & { id: string }) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        className={cn("pr-9", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/**
 * Inline error alert banner for auth & onboarding forms.
 */
export function FormErrorAlert({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2.5 text-sm text-destructive dark:bg-destructive/15"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span className="leading-snug">{message}</span>
    </div>
  );
}

/**
 * Inline field validation message.
 */
export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs font-medium text-destructive">
      {message}
    </p>
  );
}
