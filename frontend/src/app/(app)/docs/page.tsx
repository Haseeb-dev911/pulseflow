"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileText, Pin, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageSkeleton } from "@/components/common/loading-skeleton";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGuard } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";

function DocsPageInner() {
  const searchParams = useSearchParams();
  const docId = searchParams.get("docId");
  const docs = useWorkspaceStore((state) => state.docs);

  const selectedDoc = React.useMemo(
    () => (docId ? docs.find((d) => d.id === docId) : docs[0]),
    [docs, docId]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Docs"
        description="Shared engineering specs, design token guides, and team runbooks. Rich collaborative editing arrives in Phase 2."
        icon={FileText}
        badge="Phase 2 · Knowledge Base"
        actions={
          <PermissionGuard permission="doc:create" mode="hide">
            <Button
              size="sm"
              onClick={() =>
                toast.info("Full document editor is scheduled for Phase 2.")
              }
            >
              <Plus className="size-3.5" />
              <span>New doc</span>
            </Button>
          </PermissionGuard>
        }
      />

      {docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents in this workspace"
          description="Docs created for spaces and teams will appear here."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-1.5 rounded-xl border border-border bg-card p-3">
            {docs.map((doc) => {
              const isActive = selectedDoc?.id === doc.id;
              return (
                <Link
                  key={doc.id}
                  href={`/docs?docId=${doc.id}`}
                  className={cn(
                    "block rounded-lg border p-3 transition-colors",
                    isActive
                      ? "border-primary/40 bg-accent/60"
                      : "border-transparent hover:bg-muted/60"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {doc.title}
                    </span>
                    {doc.isPinned && (
                      <Pin className="size-3.5 shrink-0 text-primary" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {doc.excerpt}
                  </p>
                </Link>
              );
            })}
          </div>

          {selectedDoc && (
            <article className="rounded-xl border border-border bg-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  {selectedDoc.title}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedDoc.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-[11px]">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {selectedDoc.excerpt}
              </p>
              <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-4 font-sans text-[13px] leading-relaxed text-foreground">
                {selectedDoc.content}
              </pre>
            </article>
          )}
        </div>
      )}
    </div>
  );
}

export default function DocsPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <DocsPageInner />
    </React.Suspense>
  );
}
