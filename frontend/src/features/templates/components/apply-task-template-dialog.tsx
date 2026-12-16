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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePermission } from "@/features/permissions";
import * as templateService from "@/features/templates/services/template-service";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Task, TaskTemplate } from "@/types";

export interface ApplyTaskTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  template: TaskTemplate | null;
  defaultListId?: string;
  onApplied?: (task: Task) => void;
}

export function ApplyTaskTemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  template,
  defaultListId,
  onApplied,
}: ApplyTaskTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && template && (
        <ApplyTaskTemplateDialogInner
          key={template.id}
          onOpenChange={onOpenChange}
          workspaceId={workspaceId}
          template={template}
          defaultListId={defaultListId}
          onApplied={onApplied}
        />
      )}
    </Dialog>
  );
}

function ApplyTaskTemplateDialogInner({
  onOpenChange,
  workspaceId,
  template,
  defaultListId,
  onApplied,
}: Omit<ApplyTaskTemplateDialogProps, "open" | "template"> & {
  template: TaskTemplate;
}) {
  const lists = useWorkspaceStore((state) => state.lists);
  const spaces = useWorkspaceStore((state) => state.spaces);
  const refreshActiveWorkspace = useWorkspaceStore(
    (state) => state.refreshActiveWorkspace
  );
  const canAssignTasks = usePermission("task:assign");

  const activeLists = React.useMemo(
    () => lists.filter((l) => !l.isArchived),
    [lists]
  );

  const [listId, setListId] = React.useState(
    defaultListId ?? activeLists[0]?.id ?? ""
  );
  const [titleOverride, setTitleOverride] = React.useState(
    template.template.title
  );
  const [dueDate, setDueDate] = React.useState("");
  const [includeDescription, setIncludeDescription] = React.useState(true);
  const [includeSubtasks, setIncludeSubtasks] = React.useState(true);
  const [includeChecklists, setIncludeChecklists] = React.useState(true);
  const [includeCustomFields, setIncludeCustomFields] = React.useState(true);
  const [includeEstimatedMinutes, setIncludeEstimatedMinutes] =
    React.useState(true);
  const [includeAssignees, setIncludeAssignees] = React.useState(
    canAssignTasks && template.template.assigneeIds.length > 0
  );
  const [includeDependencies, setIncludeDependencies] = React.useState(true);
  const [includeAttachments, setIncludeAttachments] = React.useState(true);
  const [includeTags, setIncludeTags] = React.useState(true);
  const [applying, setApplying] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listId) {
      toast.error("Please choose a target list.");
      return;
    }
    setApplying(true);
    try {
      const result = await templateService.applyTaskTemplate(
        workspaceId,
        template.id,
        {
          listId,
          titleOverride: titleOverride.trim() || undefined,
          dueDate: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : undefined,
          includeDescription,
          includeSubtasks,
          includeChecklists,
          includeCustomFields,
          includeEstimatedMinutes,
          includeAssignees: canAssignTasks ? includeAssignees : false,
          includeDependencies,
          includeAttachments,
          includeTags,
        }
      );
      await refreshActiveWorkspace();
      toast.success(`Created task ${result.task.key} from template.`);
      onApplied?.(result.task);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to apply task template."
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
            <span>Apply Task Template</span>
          </DialogTitle>
          <DialogDescription>
            Create a new task from &ldquo;{template.name}&rdquo; with fresh IDs.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="att-list">Target List</Label>
            <Select value={listId} onValueChange={setListId}>
              <SelectTrigger id="att-list">
                <SelectValue placeholder="Choose target list" />
              </SelectTrigger>
              <SelectContent>
                {activeLists.map((l) => {
                  const sp = spaces.find((s) => s.id === l.spaceId);
                  return (
                    <SelectItem key={l.id} value={l.id}>
                      {sp ? `${sp.name} / ` : ""}
                      {l.name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="att-title">Task title override</Label>
              <Input
                id="att-title"
                value={titleOverride}
                onChange={(e) => setTitleOverride(e.target.value)}
                placeholder={template.template.title}
                maxLength={200}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="att-due">Due date override (optional)</Label>
              <Input
                id="att-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label className="text-xs font-medium text-muted-foreground">
              Include when applying
            </Label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeDescription}
                  onCheckedChange={(v) => setIncludeDescription(v === true)}
                />
                <span>Description</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeSubtasks}
                  onCheckedChange={(v) => setIncludeSubtasks(v === true)}
                />
                <span>Subtasks ({template.template.subtasks.length})</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeChecklists}
                  onCheckedChange={(v) => setIncludeChecklists(v === true)}
                />
                <span>
                  Checklist items ({template.template.checklistItems.length})
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeCustomFields}
                  onCheckedChange={(v) => setIncludeCustomFields(v === true)}
                />
                <span>
                  Custom fields ({template.template.customFields.length})
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeEstimatedMinutes}
                  onCheckedChange={(v) => setIncludeEstimatedMinutes(v === true)}
                />
                <span>Time estimate</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeTags}
                  onCheckedChange={(v) => setIncludeTags(v === true)}
                />
                <span>Tags ({template.template.tags.length})</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeDependencies}
                  onCheckedChange={(v) => setIncludeDependencies(v === true)}
                />
                <span>
                  Dependencies ({template.template.dependencyTaskIds.length})
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeAttachments}
                  onCheckedChange={(v) => setIncludeAttachments(v === true)}
                />
                <span>
                  Attachments ({template.template.attachments.length})
                </span>
              </label>
              {canAssignTasks && (
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={includeAssignees}
                    onCheckedChange={(v) => setIncludeAssignees(v === true)}
                  />
                  <span>
                    Assignees ({template.template.assigneeIds.length})
                  </span>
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
            <Button type="submit" disabled={applying || !listId}>
              {applying ? "Creating task..." : "Create task from template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
