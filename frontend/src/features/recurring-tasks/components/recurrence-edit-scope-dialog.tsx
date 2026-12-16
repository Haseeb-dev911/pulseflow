"use client";

import * as React from "react";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { RecurrenceEditScope } from "@/types";

export interface RecurrenceEditScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  allowThisOnly?: boolean;
  busy?: boolean;
  onConfirm: (scope: RecurrenceEditScope) => Promise<void> | void;
}

const SCOPE_OPTIONS: ReadonlyArray<{
  value: RecurrenceEditScope;
  title: string;
  detail: string;
}> = [
  {
    value: "THIS_ONLY",
    title: "Only this occurrence",
    detail:
      "Updates only this task and marks it customized so future series changes won't overwrite it.",
  },
  {
    value: "THIS_AND_FUTURE",
    title: "This and future occurrences",
    detail:
      "Updates this task, the recurring template, and upcoming open occurrences from this one forward.",
  },
  {
    value: "ENTIRE_SERIES",
    title: "Entire series",
    detail:
      "Updates the recurring template and all non-customized open occurrences across the whole series.",
  },
];

export function RecurrenceEditScopeDialog({
  open,
  onOpenChange,
  title = "Update recurring task",
  description = "Choose how these changes should apply to this recurring series.",
  allowThisOnly = true,
  busy = false,
  onConfirm,
}: RecurrenceEditScopeDialogProps) {
  const [selectedOverride, setSelectedOverride] =
    React.useState<RecurrenceEditScope | null>(null);
  const selected: RecurrenceEditScope =
    selectedOverride && (allowThisOnly || selectedOverride !== "THIS_ONLY")
      ? selectedOverride
      : allowThisOnly
        ? "THIS_ONLY"
        : "THIS_AND_FUTURE";

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) setSelectedOverride(null);
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const visibleOptions = allowThisOnly
    ? SCOPE_OPTIONS
    : SCOPE_OPTIONS.filter((o) => o.value !== "THIS_ONLY");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Repeat className="size-4 text-primary" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-1">
          {visibleOptions.map((opt) => {
            const active = selected === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={busy}
                onClick={() => setSelectedOverride(opt.value)}
                className={cn(
                  "flex w-full flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/8 ring-1 ring-primary/30"
                    : "border-border bg-card hover:bg-muted/40"
                )}
              >
                <span className="text-xs font-semibold text-foreground">
                  {opt.title}
                </span>
                <span className="text-[11px] leading-relaxed text-muted-foreground">
                  {opt.detail}
                </span>
              </button>
            );
          })}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => void onConfirm(selected)}
          >
            {busy ? "Applying..." : "Apply changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
