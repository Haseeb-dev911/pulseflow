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
import type { Task, TaskTemplate, TemplateVisibility } from "@/types";

export interface SaveTaskTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  task: Task;
  onSaved?: (template: TaskTemplate) => void;
}

export function SaveTaskTemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  task,
  onSaved,
}: SaveTaskTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <SaveTaskTemplateDialogInner
          key={task.id}
          onOpenChange={onOpenChange}
          workspaceId={workspaceId}
          task={task}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  );
}

function SaveTaskTemplateDialogInner({
  onOpenChange,
  workspaceId,
  task,
  onSaved,
}: Omit<SaveTaskTemplateDialogProps, "open">) {
  const [name, setName] = React.useState(`${task.title} Template`);
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState("General");
  const [tagsRaw, setTagsRaw] = React.useState(task.tags.join(", "));
  const [visibility, setVisibility] =
    React.useState<TemplateVisibility>("WORKSPACE");

  const [includeDescription, setIncludeDescription] = React.useState(true);
  const [includeSubtasks, setIncludeSubtasks] = React.useState(true);
  const [includeChecklists, setIncludeChecklists] = React.useState(true);
  const [includeCustomFields, setIncludeCustomFields] = React.useState(true);
  const [includeEstimatedMinutes, setIncludeEstimatedMinutes] =
    React.useState(true);
  const [includeAssignees, setIncludeAssignees] = React.useState(false);
  const [includeDependencies, setIncludeDependencies] = React.useState(false);
  const [includeAttachments, setIncludeAttachments] = React.useState(true);
  const [includeTags, setIncludeTags] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const created = await templateService.saveTaskAsTemplate(
        workspaceId,
        task.id,
        {
          name: name.trim(),
          description: description.trim(),
          category: category.trim() || "General",
          tags,
          visibility,
          includeDescription,
          includeSubtasks,
          includeChecklists,
          includeCustomFields,
          includeEstimatedMinutes,
          includeAssignees,
          includeDependencies,
          includeAttachments,
          includeTags,
        }
      );
      toast.success(`Saved task template "${created.name}".`);
      onSaved?.(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save task template."
      );
    } finally {
      setSaving(false);
    }
  };

  const toggles: Array<{
    id: string;
    label: string;
    checked: boolean;
    onChange: (next: boolean) => void;
  }> = [
    {
      id: "st-desc",
      label: "Description",
      checked: includeDescription,
      onChange: setIncludeDescription,
    },
    {
      id: "st-subs",
      label: `Subtasks (${task.subtasks.length})`,
      checked: includeSubtasks,
      onChange: setIncludeSubtasks,
    },
    {
      id: "st-checks",
      label: `Checklist items (${task.checklists?.length ?? 0})`,
      checked: includeChecklists,
      onChange: setIncludeChecklists,
    },
    {
      id: "st-fields",
      label: `Custom fields (${task.customFieldValues.length})`,
      checked: includeCustomFields,
      onChange: setIncludeCustomFields,
    },
    {
      id: "st-est",
      label: "Time estimate",
      checked: includeEstimatedMinutes,
      onChange: setIncludeEstimatedMinutes,
    },
    {
      id: "st-tags",
      label: `Tags (${task.tags.length})`,
      checked: includeTags,
      onChange: setIncludeTags,
    },
    {
      id: "st-assignees",
      label: `Assignees & watchers (${task.assigneeIds.length})`,
      checked: includeAssignees,
      onChange: setIncludeAssignees,
    },
    {
      id: "st-deps",
      label: `Dependencies (${task.dependencyTaskIds.length})`,
      checked: includeDependencies,
      onChange: setIncludeDependencies,
    },
    {
      id: "st-att",
      label: `Attachments (${task.attachmentCount})`,
      checked: includeAttachments,
      onChange: setIncludeAttachments,
    },
  ];

  return (
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LayoutTemplate className="size-4 text-primary" />
            <span>Save Task as Template</span>
          </DialogTitle>
          <DialogDescription>
            Create a reusable blueprint from this task without altering the
            original item.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="stt-name">Template name</Label>
            <Input
              id="stt-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              maxLength={120}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="stt-cat">Category</Label>
              <Input
                id="stt-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Engineering, QA, Marketing..."
                maxLength={60}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="stt-vis">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(val) =>
                  setVisibility(val as TemplateVisibility)
                }
              >
                <SelectTrigger id="stt-vis">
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
            <Label htmlFor="stt-desc">Template summary</Label>
            <Input
              id="stt-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When should teammates use this template?"
              maxLength={1000}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="stt-tags">Template tags (comma-separated)</Label>
            <Input
              id="stt-tags"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="release, checklist"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label className="text-xs font-medium text-muted-foreground">
              Properties to include from task
            </Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {toggles.map((item) => (
                <label
                  key={item.id}
                  htmlFor={item.id}
                  className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                >
                  <Checkbox
                    id={item.id}
                    checked={item.checked}
                    onCheckedChange={(v) => item.onChange(v === true)}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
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
              {saving ? "Saving..." : "Save template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
