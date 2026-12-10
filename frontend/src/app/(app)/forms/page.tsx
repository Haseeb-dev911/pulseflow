"use client";

import * as React from "react";
import { ClipboardList, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGuard, usePermission } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";

export default function FormsPage() {
  const canViewForms = usePermission("form:view");
  const forms = useWorkspaceStore((state) => state.forms);
  const lists = useWorkspaceStore((state) => state.lists);

  if (!canViewForms) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Forms"
          description="Structured intake forms that route submissions directly into workspace lists."
          icon={ClipboardList}
          badge="Phase 3 · Intake"
        />
        <EmptyState
          icon={ClipboardList}
          title="Forms require Member access or higher"
          description="Your current role does not include form viewing permissions. Switch roles from your profile menu to preview intake forms."
          actionLabel="Return to Home"
          actionHref="/home"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Forms"
        description="Structured intake forms that convert external or internal submissions into tasks. Interactive form builder arrives in Phase 3."
        icon={ClipboardList}
        badge="Phase 3 · Intake"
        actions={
          <PermissionGuard permission="form:manage" mode="hide">
            <Button
              size="sm"
              onClick={() =>
                toast.info("Drag-and-drop form builder is scheduled for Phase 3.")
              }
            >
              <Plus className="size-3.5" />
              <span>New form</span>
            </Button>
          </PermissionGuard>
        }
      />

      {forms.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No intake forms configured"
          description="Forms created in this workspace will route submissions into target lists."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {forms.map((form) => {
            const targetList = lists.find((l) => l.id === form.targetListId);
            return (
              <div
                key={form.id}
                className="rounded-xl border border-border bg-card p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-base font-semibold text-foreground">
                      {form.title}
                    </h2>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      {form.description}
                    </p>
                  </div>
                  <Badge variant={form.isActive ? "secondary" : "outline"}>
                    {form.isActive ? "Active" : "Paused"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Target list:{" "}
                    <strong className="font-medium text-foreground">
                      {targetList?.name ?? "List"}
                    </strong>
                  </span>
                  <span className="font-mono">
                    {form.submissionCount} submissions
                  </span>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Mapped fields ({form.fields.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {form.fields.map((field) => (
                      <Badge
                        key={field.id}
                        variant="outline"
                        className="text-[11px]"
                      >
                        {field.label}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
