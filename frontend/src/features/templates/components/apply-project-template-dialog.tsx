"use client";

import * as React from "react";
import { Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermission } from "@/features/permissions";
import * as templateService from "@/features/templates/services/template-service";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { ApplyProjectTemplateResult, ProjectTemplate } from "@/types";

export interface ApplyProjectTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  template: ProjectTemplate | null;
  onApplied?: (result: ApplyProjectTemplateResult) => void;
}

export function ApplyProjectTemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  template,
  onApplied,
}: ApplyProjectTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && template && (
        <ApplyProjectTemplateDialogInner
          key={template.id}
          onOpenChange={onOpenChange}
          workspaceId={workspaceId}
          template={template}
          onApplied={onApplied}
        />
      )}
    </Dialog>
  );
}

function ApplyProjectTemplateDialogInner({
  onOpenChange,
  workspaceId,
  template,
  onApplied,
}: Omit<ApplyProjectTemplateDialogProps, "open" | "template"> & {
  template: ProjectTemplate;
}) {
  const refreshActiveWorkspace = useWorkspaceStore(
    (state) => state.refreshActiveWorkspace
  );
  const canCreateFolders = usePermission("folder:create");
  const canCreateLists = usePermission("list:create");
  const canCreateTasks = usePermission("task:create");
  const canAssignTasks = usePermission("task:assign");

  const [name, setName] = React.useState(template.spaceConfig.name);
  const [description, setDescription] = React.useState(
    template.spaceConfig.description ?? ""
  );
  const [isPrivate, setIsPrivate] = React.useState(false);
  const [anchorDate, setAnchorDate] = React.useState("");
  const [includeFolders, setIncludeFolders] = React.useState(canCreateFolders);
  const [includeLists, setIncludeLists] = React.useState(canCreateLists);
  const [includeTasks, setIncludeTasks] = React.useState(canCreateTasks);
  const [includeSubtasks, setIncludeSubtasks] = React.useState(true);
  const [includeChecklists, setIncludeChecklists] = React.useState(true);
  const [includeDependencies, setIncludeDependencies] = React.useState(true);
  const [includeCustomStatuses, setIncludeCustomStatuses] =
    React.useState(true);
  const [includeCustomFields, setIncludeCustomFields] = React.useState(true);
  const [includeViews, setIncludeViews] = React.useState(true);
  const [includeAssignees, setIncludeAssignees] = React.useState(false);
  const [applying, setApplying] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setApplying(true);
    try {
      const result = await templateService.applyProjectTemplate(
        workspaceId,
        template.id,
        {
          name: name.trim(),
          description: description.trim(),
          isPrivate,
          anchorDate: anchorDate
            ? new Date(`${anchorDate}T09:00:00`).toISOString()
            : undefined,
          includeFolders,
          includeLists,
          includeTasks,
          includeSubtasks,
          includeChecklists,
          includeDependencies,
          includeCustomStatuses,
          includeCustomFields,
          includeViews,
          includeAssignees: canAssignTasks ? includeAssignees : false,
        }
      );
      await refreshActiveWorkspace();
      toast.success(
        `Created Space "${result.space.name}" (${result.lists.length} lists, ${result.tasksCreatedCount} tasks).`
      );
      onApplied?.(result);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to apply project template."
      );
    } finally {
      setApplying(false);
    }
  };

  return (
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Play className="size-4 text-primary" />
            <span>Apply Project Template</span>
          </DialogTitle>
          <DialogDescription>
            Create a brand-new Space from &ldquo;{template.name}&rdquo; with
            remapped hierarchy, statuses, custom fields, and dependencies.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="apt-name">New Space name</Label>
              <Input
                id="apt-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={64}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-anchor">
                Start / anchor date (optional)
              </Label>
              <Input
                id="apt-anchor"
                type="date"
                value={anchorDate}
                onChange={(e) => setAnchorDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="apt-desc">Space description</Label>
            <Input
              id="apt-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <Checkbox
              checked={isPrivate}
              onCheckedChange={(v) => setIsPrivate(v === true)}
            />
            <span>Make the newly created Space private (invite-only)</span>
          </label>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label className="text-xs font-medium text-muted-foreground">
              Components to apply
            </Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {canCreateFolders && (
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={includeFolders}
                    onCheckedChange={(v) => setIncludeFolders(v === true)}
                  />
                  <span>Folders ({template.folders.length})</span>
                </label>
              )}
              {canCreateLists && (
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={includeLists}
                    onCheckedChange={(v) => setIncludeLists(v === true)}
                  />
                  <span>Lists ({template.lists.length})</span>
                </label>
              )}
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeViews}
                  onCheckedChange={(v) => setIncludeViews(v === true)}
                />
                <span>View configurations</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeCustomStatuses}
                  onCheckedChange={(v) => setIncludeCustomStatuses(v === true)}
                />
                <span>
                  Custom statuses ({template.customStatuses.length})
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeCustomFields}
                  onCheckedChange={(v) => setIncludeCustomFields(v === true)}
                />
                <span>Custom fields ({template.customFields.length})</span>
              </label>
              {canCreateTasks && (
                <>
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <Checkbox
                      checked={includeTasks}
                      onCheckedChange={(v) => setIncludeTasks(v === true)}
                    />
                    <span>Tasks ({template.tasks.length})</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <Checkbox
                      checked={includeSubtasks}
                      onCheckedChange={(v) => setIncludeSubtasks(v === true)}
                    />
                    <span>Nested subtasks</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <Checkbox
                      checked={includeChecklists}
                      onCheckedChange={(v) => setIncludeChecklists(v === true)}
                    />
                    <span>Checklists</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <Checkbox
                      checked={includeDependencies}
                      onCheckedChange={(v) => setIncludeDependencies(v === true)}
                    />
                    <span>Task dependencies</span>
                  </label>
                </>
              )}
              {canAssignTasks && (
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={includeAssignees}
                    onCheckedChange={(v) => setIncludeAssignees(v === true)}
                  />
                  <span>Preserve assignees</span>
                </label>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={applying || !name.trim()}>
              {applying ? "Creating Space..." : "Apply project template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
