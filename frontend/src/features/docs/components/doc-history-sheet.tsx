"use client";

import * as React from "react";
import { History, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DocumentVersion, WorkspaceMember } from "@/types";

interface DocHistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  versions: DocumentVersion[];
  members: WorkspaceMember[];
  currentVersionNumber: number;
  canEdit: boolean;
  isLoading: boolean;
  onRestoreVersion: (versionId: string) => Promise<void>;
}

export function DocHistorySheet({
  open,
  onOpenChange,
  versions,
  members,
  currentVersionNumber,
  canEdit,
  isLoading,
  onRestoreVersion,
}: DocHistorySheetProps) {
  const [restoringId, setRestoringId] = React.useState<string | null>(null);
  const [previewId, setPreviewId] = React.useState<string | null>(null);

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.userId, m.user])),
    [members]
  );

  const selectedVersion = React.useMemo(
    () => versions.find((v) => v.id === previewId) ?? versions[0],
    [versions, previewId]
  );

  const handleRestore = async (versionId: string) => {
    setRestoringId(versionId);
    try {
      await onRestoreVersion(versionId);
      toast.success("Document restored cleanly.");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Oops, sorry! Could not restore this version."
      );
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-xl flex flex-col">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <span>Version History</span>
          </SheetTitle>
          <SheetDescription>
            Inspect past checkpoints and restore any earlier version without
            losing current history.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex-1 overflow-y-auto space-y-3 pr-1">
          {isLoading ? (
            <div className="space-y-2">
              <div className="h-16 animate-pulse rounded-lg bg-muted" />
              <div className="h-16 animate-pulse rounded-lg bg-muted" />
            </div>
          ) : versions.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No saved versions found for this document yet.
            </p>
          ) : (
            versions.map((ver) => {
              const editor = memberMap.get(ver.editorId);
              const isSelected = selectedVersion?.id === ver.id;
              const isLatest = ver.versionNumber === currentVersionNumber;

              return (
                <div
                  key={ver.id}
                  onClick={() => setPreviewId(ver.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? "border-primary/50 bg-accent/40"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={isLatest ? "default" : "secondary"}
                        className="text-[11px] font-mono"
                      >
                        v{ver.versionNumber}
                      </Badge>
                      <span className="text-xs font-medium text-foreground">
                        {ver.changeSummary}
                      </span>
                    </div>
                    {canEdit && !isLatest && (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={restoringId === ver.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleRestore(ver.id);
                        }}
                      >
                        <RotateCcw className="size-3" />
                        <span>
                          {restoringId === ver.id ? "Restoring…" : "Restore"}
                        </span>
                      </Button>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {editor?.name ?? "Member"} ·{" "}
                    {new Date(ver.createdAt).toLocaleString()}
                  </p>
                  {isSelected && (
                    <div className="mt-3 rounded-lg border border-border bg-background p-3 text-xs">
                      <p className="font-semibold text-foreground">
                        {ver.title}
                      </p>
                      <p className="mt-1 line-clamp-4 text-muted-foreground">
                        {ver.excerpt ||
                          ver.content.replace(/<[^>]+>/g, " ").trim() ||
                          "(Empty document)"}
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
