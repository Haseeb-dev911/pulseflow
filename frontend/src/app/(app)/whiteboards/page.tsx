"use client";

import * as React from "react";
import { Layers, PenTool } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";

export default function WhiteboardsPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Whiteboards"
        description="Infinite spatial canvases for architecture mapping, sprint retrospectives, and live task embedding. Planned for Phase 3."
        icon={PenTool}
        badge="Phase 3 · Canvas"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            Spatial diagramming
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Freeform shapes, connectors, and sticky notes synced across workspace members.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            Convert notes to tasks
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Turn brainstorm sticky notes directly into tracked tasks inside any Space list.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            Role-aware sharing
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            External guests can review shared boards while edit access respects workspace RBAC.
          </p>
        </div>
      </div>

      <EmptyState
        icon={Layers}
        title="Whiteboard canvas launches in Phase 3"
        description="This navigation shell is active in Milestone 1 so every workspace route resolves cleanly. Explore active Spaces or Docs in the meantime."
        actionLabel="Explore Spaces"
        actionHref="/spaces"
        secondaryLabel="Open Docs"
        secondaryHref="/docs"
      />
    </div>
  );
}
