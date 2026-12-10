"use client";

import * as React from "react";
import { PageSkeleton } from "@/components/common/loading-skeleton";
import { HierarchyWorkspace } from "@/features/spaces/components/hierarchy-workspace";

export default function SpacesPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <HierarchyWorkspace />
    </React.Suspense>
  );
}
