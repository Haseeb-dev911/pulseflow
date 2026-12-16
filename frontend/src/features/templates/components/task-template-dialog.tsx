"use client";

import * as React from "react";
import { LayoutTemplate, Plus, Trash2 } from "lucide-react";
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
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type {
  CustomFieldPrimitiveValue,
  TaskPriority,
  TaskTemplate,
  TemplateChecklistItem,
  TemplateSubtaskNode,
  TemplateVisibility,
} from "@/types";

export interface TaskTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  editingTemplate?: TaskTemplate | null;
  onSaved?: (template: TaskTemplate) => void;
}

export function TaskTemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  editingTemplate,
  onSaved,
}: TaskTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <TaskTemplateDialogInner
          key={editingTemplate?.id ?? "new"}
          onOpenChange={onOpenChange}
          workspaceId={workspaceId}
          editingTemplate={editingTemplate}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  );
}

function TaskTemplateDialogInner({
  onOpenChange,
  workspaceId,
  editingTemplate,
  onSaved,
}: Omit<TaskTemplateDialogProps, "open">) {
  const statuses = useWorkspaceStore((state) => state.statuses);
  const customFields = useWorkspaceStore((state) => state.customFields);
  const tasks = useWorkspaceStore((state) => state.tasks);

  const [name, setName] = React.useState(editingTemplate?.name ?? "");
  const [description, setDescription] = React.useState(
    editingTemplate?.description ?? ""
  );
  const [category, setCategory] = React.useState(
    editingTemplate?.category ?? "General"
  );
  const [visibility, setVisibility] = React.useState<TemplateVisibility>(
    editingTemplate?.visibility ?? "WORKSPACE"
  );
  const [taskTitle, setTaskTitle] = React.useState(
    editingTemplate?.template.title ?? ""
  );
  const [taskDescription, setTaskDescription] = React.useState(
    editingTemplate?.template.description ?? ""
  );
  const [priority, setPriority] = React.useState<TaskPriority>(
    editingTemplate?.template.priority ?? "NORMAL"
  );
  const [statusId, setStatusId] = React.useState<string>(
    editingTemplate?.template.statusId ?? "auto"
  );
  const [estimatedMinutes, setEstimatedMinutes] = React.useState(
    editingTemplate?.template.estimatedMinutes !== undefined
      ? String(editingTemplate.template.estimatedMinutes)
      : ""
  );
  const [dueOffsetDays, setDueOffsetDays] = React.useState(
    editingTemplate?.template.dueOffsetDays !== undefined
      ? String(editingTemplate.template.dueOffsetDays)
      : ""
  );
  const [tagsRaw, setTagsRaw] = React.useState(
    editingTemplate ? editingTemplate.template.tags.join(", ") : ""
  );

  const [subtasks, setSubtasks] = React.useState<TemplateSubtaskNode[]>(
    editingTemplate?.template.subtasks ?? []
  );
  const [newSubTitle, setNewSubTitle] = React.useState("");
  const [newSubParentKey, setNewSubParentKey] = React.useState("root");

  const [checklists, setChecklists] = React.useState<TemplateChecklistItem[]>(
    editingTemplate?.template.checklistItems ?? []
  );
  const [newCheckTitle, setNewCheckTitle] = React.useState("");

  const [customFieldMap, setCustomFieldMap] = React.useState<
    Record<string, string>
  >(() => {
    const nextMap: Record<string, string> = {};
    for (const cf of editingTemplate?.template.customFields ?? []) {
      if (cf.fieldId && cf.value !== null && cf.value !== undefined) {
        nextMap[cf.fieldId] = String(cf.value);
      }
    }
    return nextMap;
  });
  const [dependencyTaskIds, setDependencyTaskIds] = React.useState<string[]>(
    editingTemplate?.template.dependencyTaskIds ?? []
  );
  const [saving, setSaving] = React.useState(false);

  const handleAddSubtask = () => {
    if (!newSubTitle.trim()) return;
    const key = `sub_${Date.now()}_${subtasks.length + 1}`;
    setSubtasks((prev) => [
      ...prev,
      {
        key,
        parentKey: newSubParentKey === "root" ? undefined : newSubParentKey,
        title: newSubTitle.trim(),
        completed: false,
        order: prev.length,
      },
    ]);
    setNewSubTitle("");
  };

  const handleRemoveSubtask = (key: string) => {
    setSubtasks((prev) => {
      const toRemove = new Set([key]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const item of prev) {
          if (item.parentKey && toRemove.has(item.parentKey) && !toRemove.has(item.key)) {
            toRemove.add(item.key);
            changed = true;
          }
        }
      }
      return prev.filter((item) => !toRemove.has(item.key));
    });
  };

  const handleAddChecklist = () => {
    if (!newCheckTitle.trim()) return;
    setChecklists((prev) => [
      ...prev,
      { title: newCheckTitle.trim(), completed: false, order: prev.length },
    ]);
    setNewCheckTitle("");
  };

  const activeTasks = React.useMemo(
    () => tasks.filter((t) => !t.isArchived).slice(0, 40),
    [tasks]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !taskTitle.trim()) return;
    setSaving(true);
    try {
      const parsedEst =
        estimatedMinutes.trim() !== "" ? Number(estimatedMinutes) : null;
      const parsedDueOffset =
        dueOffsetDays.trim() !== "" ? Number(dueOffsetDays) : null;
      const tags = tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const customFieldEntries = customFields
        .map((cf) => {
          const rawVal = customFieldMap[cf.id];
          if (rawVal === undefined || rawVal === "") return null;
          let value: CustomFieldPrimitiveValue = rawVal;
          if (cf.type === "NUMBER" || cf.type === "CURRENCY") {
            const num = Number(rawVal);
            value = Number.isNaN(num) ? null : num;
          } else if (cf.type === "CHECKBOX") {
            value = rawVal === "true";
          }
          return {
            fieldId: cf.id,
            name: cf.name,
            type: cf.type,
            required: Boolean(cf.required),
            options: cf.options ?? [],
            value,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const payload = {
        name: name.trim(),
        description: description.trim(),
        category: category.trim() || "General",
        visibility,
        template: {
          title: taskTitle.trim(),
          description: taskDescription.trim(),
          priority,
          statusId: statusId === "auto" ? null : statusId,
          tags,
          estimatedMinutes: parsedEst,
          dueOffsetDays: parsedDueOffset,
          subtasks,
          checklistItems: checklists,
          customFields: customFieldEntries,
          dependencyTaskIds,
          attachments: editingTemplate?.template.attachments ?? [],
        },
      };

      const saved = editingTemplate
        ? await templateService.updateTaskTemplate(
            workspaceId,
            editingTemplate.id,
            payload
          )
        : await templateService.createTaskTemplate(workspaceId, payload);

      toast.success(
        editingTemplate
          ? `Updated task template "${saved.name}".`
          : `Created task template "${saved.name}".`
      );
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save task template."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LayoutTemplate className="size-4 text-primary" />
            <span>
              {editingTemplate ? "Edit Task Template" : "New Task Template"}
            </span>
          </DialogTitle>
          <DialogDescription>
            Configure a reusable task blueprint with nested subtasks,
            checklists, custom fields, estimates, and dependencies.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ttd-name">Template name</Label>
              <Input
                id="ttd-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Release Readiness Checklist"
                minLength={2}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ttd-vis">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(v) => setVisibility(v as TemplateVisibility)}
              >
                <SelectTrigger id="ttd-vis">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WORKSPACE">Workspace shared</SelectItem>
                  <SelectItem value="PRIVATE">Private (only me)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ttd-cat">Category</Label>
              <Input
                id="ttd-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Engineering, Operations..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ttd-desc">Template description</Label>
              <Input
                id="ttd-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Purpose of this template"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border p-3.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Default Task Properties
            </Label>

            <div className="space-y-1.5">
              <Label htmlFor="ttd-title">Default task title</Label>
              <Input
                id="ttd-title"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g., Prepare v2.1 production deploy"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ttd-taskdesc">Task description</Label>
              <textarea
                id="ttd-taskdesc"
                rows={3}
                value={taskDescription}
                onChange={(e) => setTaskDescription(e.target.value)}
                placeholder="Default acceptance criteria & instructions..."
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-2xs focus-visible:border-ring focus-visible:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="ttd-prio">Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as TaskPriority)}
                >
                  <SelectTrigger id="ttd-prio">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="URGENT">Urgent</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="NORMAL">Normal</SelectItem>
                    <SelectItem value="LOW">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ttd-status">Default status</Label>
                <Select value={statusId} onValueChange={setStatusId}>
                  <SelectTrigger id="ttd-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Target list default</SelectItem>
                    {statuses.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        {st.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ttd-est">Estimate (mins)</Label>
                <Input
                  id="ttd-est"
                  type="number"
                  min={0}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  placeholder="Optional"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ttd-due">Due (+days)</Label>
                <Input
                  id="ttd-due"
                  type="number"
                  value={dueOffsetDays}
                  onChange={(e) => setDueOffsetDays(e.target.value)}
                  placeholder="e.g., 3"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ttd-tags">Task tags (comma-separated)</Label>
              <Input
                id="ttd-tags"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="release, qa"
              />
            </div>
          </div>

          {/* Nested Subtasks Builder */}
          <div className="space-y-2.5 rounded-xl border border-border p-3.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Nested Subtasks ({subtasks.length})
            </Label>

            <div className="flex flex-wrap gap-2">
              <Input
                value={newSubTitle}
                onChange={(e) => setNewSubTitle(e.target.value)}
                placeholder="Subtask title..."
                className="min-w-[180px] flex-1"
              />
              <Select
                value={newSubParentKey}
                onValueChange={setNewSubParentKey}
              >
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Parent" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="root">Top-level subtask</SelectItem>
                  {subtasks.map((st) => (
                    <SelectItem key={st.key} value={st.key}>
                      Child of: {st.title.slice(0, 24)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddSubtask}
              >
                <Plus className="mr-1 size-3.5" />
                Add
              </Button>
            </div>

            {subtasks.length > 0 && (
              <div className="space-y-1">
                {subtasks.map((st) => {
                  const parent = st.parentKey
                    ? subtasks.find((p) => p.key === st.parentKey)
                    : undefined;
                  return (
                    <div
                      key={st.key}
                      className="flex items-center justify-between rounded-md border border-border/60 px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {parent && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            ↳ {parent.title.slice(0, 20)}
                          </span>
                        )}
                        <span className="font-medium">{st.title}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        onClick={() => handleRemoveSubtask(st.key)}
                      >
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Checklist Items Builder */}
          <div className="space-y-2.5 rounded-xl border border-border p-3.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Checklist Items ({checklists.length})
            </Label>

            <div className="flex gap-2">
              <Input
                value={newCheckTitle}
                onChange={(e) => setNewCheckTitle(e.target.value)}
                placeholder="Add checklist item..."
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddChecklist}
              >
                <Plus className="mr-1 size-3.5" />
                Add
              </Button>
            </div>

            {checklists.length > 0 && (
              <div className="space-y-1">
                {checklists.map((cl, idx) => (
                  <div
                    key={`${cl.title}-${idx}`}
                    className="flex items-center justify-between rounded-md border border-border/60 px-2.5 py-1.5 text-xs"
                  >
                    <span>{cl.title}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      onClick={() =>
                        setChecklists((prev) =>
                          prev.filter((_, itemIdx) => itemIdx !== idx)
                        )
                      }
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Fields Defaults */}
          {customFields.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border p-3.5">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Default Custom Field Values
              </Label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {customFields.slice(0, 8).map((cf) => (
                  <div key={cf.id} className="space-y-1">
                    <Label className="text-xs">{cf.name}</Label>
                    <Input
                      value={customFieldMap[cf.id] ?? ""}
                      onChange={(e) =>
                        setCustomFieldMap((prev) => ({
                          ...prev,
                          [cf.id]: e.target.value,
                        }))
                      }
                      placeholder={cf.type}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Dependencies */}
          {activeTasks.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border p-3.5">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Blocked-By Dependencies ({dependencyTaskIds.length})
              </Label>
              <div className="grid max-h-28 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {activeTasks.slice(0, 12).map((t) => (
                  <label
                    key={t.id}
                    className="flex cursor-pointer items-center gap-2 text-xs"
                  >
                    <Checkbox
                      checked={dependencyTaskIds.includes(t.id)}
                      onCheckedChange={(checked) =>
                        setDependencyTaskIds((prev) =>
                          checked === true
                            ? [...prev, t.id]
                            : prev.filter((id) => id !== t.id)
                        )
                      }
                    />
                    <span className="truncate">
                      {t.key}: {t.title}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !name.trim() || !taskTitle.trim()}
            >
              {saving
                ? "Saving..."
                : editingTemplate
                  ? "Update template"
                  : "Create template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
