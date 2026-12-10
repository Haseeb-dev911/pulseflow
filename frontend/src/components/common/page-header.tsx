"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  iconColor?: string;
  badge?: string;
  badgeVariant?: "default" | "secondary" | "outline";
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  icon: Icon,
  iconColor,
  badge,
  badgeVariant = "secondary",
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <div
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground shadow-2xs"
            style={
              iconColor
                ? {
                    borderColor: `${iconColor}33`,
                    backgroundColor: `${iconColor}14`,
                    color: iconColor,
                  }
                : undefined
            }
          >
            <Icon className="size-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            {badge && (
              <Badge variant={badgeVariant} className="text-[11px] font-medium">
                {badge}
              </Badge>
            )}
          </div>
          {description && (
            <p className="mt-0.5 max-w-[72ch] text-[13px] leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
