"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  collapsed?: boolean;
  className?: string;
  showTagline?: boolean;
}

const SIZE_MAP = {
  sm: { box: "size-6 rounded-md", icon: "size-3.5", text: "text-sm" },
  md: { box: "size-7 rounded-lg", icon: "size-4", text: "text-[15px]" },
  lg: { box: "size-9 rounded-xl", icon: "size-5", text: "text-lg" },
} as const;

export function BrandLogo({
  size = "md",
  collapsed = false,
  className,
  showTagline = false,
}: BrandLogoProps) {
  const dims = SIZE_MAP[size];

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-primary text-primary-foreground shadow-xs ring-1 ring-primary/20",
          dims.box
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={dims.icon}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4.5 12.5H8.25L10.5 6.5L13.75 17.5L16.25 11.5H19.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              "font-heading font-semibold tracking-tight text-foreground",
              dims.text
            )}
          >
            PulseFlow
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[11px] font-medium text-muted-foreground">
              Workspace Engine
            </span>
          )}
        </div>
      )}
    </div>
  );
}
