"use client";

import * as React from "react";
import {
  CheckSquare,
  FileText,
  Folder as FolderIcon,
  GitBranch,
  Layers,
  List as ListIcon,
  Lock,
  Play,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ProjectTemplate, TaskTemplate } from "@/types";

export type PreviewTarget =
  | { kind: "TASK"; template: TaskTemplate }
  | { kind: "PROJECT"; template: ProjectTemplate }
  | null;

export interface TemplatePreviewDialogProps {
  target: PreviewTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canApply: boolean;
  onApply: () => void;
}

export function TemplatePreviewDialog({
  target,
  open,
  onOpenChange,
  canApply,
  onApply,
}: TemplatePreviewDialogProps) {
  if (!target) return null;

  const isTask = target.kind === "TASK";
  const tpl = target.template;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{isTask ? "Task Template" : "Project Template"}</Badge>
            <Badge variant="secondary">{tpl.category}</Badge>
            <Badge variant="outline" className="gap-1">
              {tpl.visibility === "PRIVATE" ? (
                <>
                  <Lock className="size-3" /> Private
                </>
              ) : (
                <>
                  <Users className="size-3" /> Workspace
                </>
              )}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Used {tpl.usageCount}x
            </span>
          </div>
          <DialogTitle className="pt-1">{tpl.name}</DialogTitle>
          <DialogDescription>
            {tpl.description || "No template description provided."}
          </DialogDescription>
        </DialogHeader>

        {isTask ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-border p-3.5">
              <p className="font-medium text-foreground">
                Default Title: {target.template.template.title}
              </p>
              {target.template.template.description && (
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-muted-foreground">
                  {target.template.template.description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge variant="secondary">
                  Priority: {target.template.template.priority}
                </Badge>
                {target.template.template.estimatedMinutes !== undefined && (
                  <Badge variant="outline">
                    Est: {target.template.template.estimatedMinutes}m
                  </Badge>
                )}
                {target.template.template.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    #{tag}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <CheckSquare className="size-3.5" />
                  Subtasks ({target.template.template.subtasks.length})
                </p>
                {target.template.template.subtasks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {target.template.template.subtasks.map((st) => (
                      <li
                        key={st.key}
                        className={st.parentKey ? "pl-4 text-muted-foreground" : ""}
                      >
                        • {st.title}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-border p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <ListIcon className="size-3.5" />
                  Checklist Items (
                  {target.template.template.checklistItems.length})
                </p>
                {target.template.template.checklistItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {target.template.template.checklistItems.map((cl, i) => (
                      <li key={`${cl.title}-${i}`}>☐ {cl.title}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <GitBranch className="size-3.5" />
                  Dependencies (
                  {target.template.template.dependencyTaskIds.length})
                </p>
                <p className="text-xs text-muted-foreground">
                  {target.template.template.dependencyTaskIds.length > 0
                    ? `${target.template.template.dependencyTaskIds.length} workspace task link(s)`
                    : "None"}
                </p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <FileText className="size-3.5" />
                  Attachments ({target.template.template.attachments.length})
                </p>
                <p className="text-xs text-muted-foreground">
                  {target.template.template.attachments.length > 0
                    ? target.template.template.attachments
                        .map((a) => a.name)
                        .join(", ")
                    : "None"}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-border p-3.5">
              <div className="flex items-center gap-2">
                <Layers className="size-4 text-primary" />
                <span className="font-semibold">
                  Space: {target.template.spaceConfig.name}
                </span>
                <Badge variant="outline">
                  Default View: {target.template.spaceConfig.defaultView}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {target.template.spaceConfig.enabledViews.map((v) => (
                  <Badge key={v} variant="secondary">
                    {v}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">
                  Custom Statuses ({target.template.customStatuses.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {target.template.customStatuses.length === 0 ? (
                    <span className="text-xs text-muted-foreground">
                      Uses workspace defaults
                    </span>
                  ) : (
                    target.template.customStatuses.map((s) => (
                      <Badge key={s.key} variant="outline" className="gap-1.5">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        {s.name}
                      </Badge>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-border p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">
                  Custom Fields ({target.template.customFields.length})
                </p>
                {target.template.customFields.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {target.template.customFields.map((cf) => (
                      <Badge key={cf.key} variant="secondary">
                        {cf.name} ({cf.type})
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border p-3">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">
                Hierarchy ({target.template.folders.length} folders,{" "}
                {target.template.lists.length} lists,{" "}
                {target.template.tasks.length} tasks)
              </p>
              <div className="space-y-1.5 text-xs">
                {target.template.folders.map((folder) => (
                  <div key={folder.key} className="space-y-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <FolderIcon className="size-3.5 text-primary" />
                      <span>{folder.name}</span>
                    </div>
                    {target.template.lists
                      .filter((l) => l.folderKey === folder.key)
                      .map((l) => (
                        <div
                          key={l.key}
                          className="flex items-center gap-1.5 pl-5 text-muted-foreground"
                        >
                          <ListIcon className="size-3" />
                          <span>
                            {l.name} ({l.defaultView})
                          </span>
                        </div>
                      ))}
                  </div>
                ))}
                {target.template.lists
                  .filter((l) => !l.folderKey)
                  .map((l) => (
                    <div
                      key={l.key}
                      className="flex items-center gap-1.5 text-muted-foreground"
                    >
                      <ListIcon className="size-3.5" />
                      <span>
                        {l.name} ({l.defaultView})
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {canApply && !tpl.isArchived && (
            <Button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onApply();
              }}
            >
              <Play className="mr-1.5 size-3.5" />
              Use template
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
