"use client";

import * as React from "react";
import { LayoutTemplate } from "lucide-react";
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
import * as templateService from "@/features/templates/services/template-service";
import type { ProjectTemplate, Space, TemplateVisibility } from "@/types";

export interface SaveSpaceTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  space: Space;
  onSaved?: (template: ProjectTemplate) => void;
}

export function SaveSpaceTemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  space,
  onSaved,
}: SaveSpaceTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <SaveSpaceTemplateDialogInner
          key={space.id}
          onOpenChange={onOpenChange}
          workspaceId={workspaceId}
          space={space}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  );
}

function SaveSpaceTemplateDialogInner({
  onOpenChange,
  workspaceId,
  space,
  onSaved,
}: Omit<SaveSpaceTemplateDialogProps, "open">) {
  const [name, setName] = React.useState(`${space.name} Blueprint`);
  const [description, setDescription] = React.useState(space.description ?? "");
  const [category, setCategory] = React.useState("Projects");
  const [visibility, setVisibility] =
    React.useState<TemplateVisibility>("WORKSPACE");

  const [includeFolders, setIncludeFolders] = React.useState(true);
  const [includeLists, setIncludeLists] = React.useState(true);
  const [includeTasks, setIncludeTasks] = React.useState(true);
  const [includeSubtasks, setIncludeSubtasks] = React.useState(true);
  const [includeChecklists, setIncludeChecklists] = React.useState(true);
  const [includeDependencies, setIncludeDependencies] = React.useState(true);
  const [includeCustomStatuses, setIncludeCustomStatuses] =
    React.useState(true);
  const [includeCustomFields, setIncludeCustomFields] = React.useState(true);
  const [includeViews, setIncludeViews] = React.useState(true);
  const [includeAssignees, setIncludeAssignees] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const created = await templateService.saveProjectAsTemplate(
        workspaceId,
        space.id,
        {
          name: name.trim(),
          description: description.trim(),
          category: category.trim() || "Projects",
          visibility,
          includeFolders,
          includeLists,
          includeTasks,
          includeSubtasks,
          includeChecklists,
          includeDependencies,
          includeCustomStatuses,
          includeCustomFields,
          includeViews,
          includeAssignees,
        }
      );
      toast.success(`Saved project template "${created.name}".`);
      onSaved?.(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save project template."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LayoutTemplate className="size-4 text-primary" />
            <span>Save Space as Project Template</span>
          </DialogTitle>
          <DialogDescription>
            Snapshot &ldquo;{space.name}&rdquo; structure, views, statuses,
            fields, and optionally tasks as a reusable Space blueprint.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="spt-name">Template name</Label>
            <Input
              id="spt-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              maxLength={120}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="spt-cat">Category</Label>
              <Input
                id="spt-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={60}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="spt-vis">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(v) => setVisibility(v as TemplateVisibility)}
              >
                <SelectTrigger id="spt-vis">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WORKSPACE">Workspace shared</SelectItem>
                  <SelectItem value="PRIVATE">Private (only me)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="spt-desc">Description</Label>
            <Input
              id="spt-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize the workflow this template sets up..."
              maxLength={1000}
            />
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label className="text-xs font-medium text-muted-foreground">
              Structure & items to save
            </Label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeFolders}
                  onCheckedChange={(v) => setIncludeFolders(v === true)}
                />
                <span>Folders</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeLists}
                  onCheckedChange={(v) => setIncludeLists(v === true)}
                />
                <span>Lists</span>
              </label>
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
                <span>Custom statuses</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeCustomFields}
                  onCheckedChange={(v) => setIncludeCustomFields(v === true)}
                />
                <span>Custom fields</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeTasks}
                  onCheckedChange={(v) => setIncludeTasks(v === true)}
                />
                <span>Tasks</span>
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
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={includeAssignees}
                  onCheckedChange={(v) => setIncludeAssignees(v === true)}
                />
                <span>Task assignees</span>
              </label>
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
            <Button type="submit" disabled={saving || !name.trim()}>
              {saving ? "Saving..." : "Save project template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
