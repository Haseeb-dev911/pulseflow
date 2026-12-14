"use client";

import * as React from "react";
import { PageSkeleton } from "@/components/common/loading-skeleton";
import { DocsWorkspaceView } from "@/features/docs/components/docs-workspace-view";

export default function DocsPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <DocsWorkspaceView />
    </React.Suspense>
  );
}
