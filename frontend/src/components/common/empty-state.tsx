"use client";

import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  actionHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
  actionDisabled = false,
  actionHref,
  secondaryLabel,
  secondaryHref,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/60 text-center",
        compact ? "px-5 py-7" : "px-6 py-12",
        className
      )}
    >
      <div
        className={cn(
          "mb-3 flex items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground",
          compact ? "size-9" : "size-11"
        )}
      >
        <Icon className={compact ? "size-4" : "size-5"} />
      </div>
      <h3 className="font-heading text-sm font-semibold text-foreground">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {actionLabel && actionHref && (
            <Button size="sm" asChild>
              <Link href={actionHref}>{actionLabel}</Link>
            </Button>
          )}
          {actionLabel && !actionHref && onAction && (
            <Button size="sm" onClick={onAction} disabled={actionDisabled}>
              {actionLabel}
            </Button>
          )}
          {secondaryLabel && secondaryHref && (
            <Button size="sm" variant="outline" asChild>
              <Link href={secondaryHref}>{secondaryLabel}</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
