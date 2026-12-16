"use client";

import * as React from "react";
import { Layers, Plus, Trash2 } from "lucide-react";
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
import type {
  CustomFieldType,
  ProjectTemplate,
  ProjectTemplateCustomField,
  ProjectTemplateFolder,
  ProjectTemplateList,
  ProjectTemplateStatus,
  ProjectTemplateTask,
  StatusCategory,
  TaskPriority,
  TemplateVisibility,
  ViewType,
} from "@/types";

const VIEW_OPTIONS: readonly ViewType[] = [
  "LIST",
  "BOARD",
  "CALENDAR",
  "TIMELINE",
  "TABLE",
];

export interface ProjectTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  editingTemplate?: ProjectTemplate | null;
  onSaved?: (template: ProjectTemplate) => void;
}

export function ProjectTemplateDialog({
  open,
  onOpenChange,
  workspaceId,
  editingTemplate,
  onSaved,
}: ProjectTemplateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <ProjectTemplateDialogInner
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

const DEFAULT_PROJECT_STATUSES: ProjectTemplateStatus[] = [
  {
    key: "status_todo",
    name: "To Do",
    color: "#3B82F6",
    category: "NOT_STARTED",
    order: 0,
    isDefault: true,
  },
  {
    key: "status_progress",
    name: "In Progress",
    color: "#8B5CF6",
    category: "ACTIVE",
    order: 1,
    isDefault: false,
  },
  {
    key: "status_done",
    name: "Done",
    color: "#10B981",
    category: "DONE",
    order: 2,
    isDefault: false,
  },
];

const DEFAULT_PROJECT_LISTS: ProjectTemplateList[] = [
  {
    key: "list_1",
    name: "Backlog",
    defaultView: "LIST",
    enabledViews: ["LIST", "BOARD"],
    statusKeys: [],
    order: 0,
  },
];

function ProjectTemplateDialogInner({
  onOpenChange,
  workspaceId,
  editingTemplate,
  onSaved,
}: Omit<ProjectTemplateDialogProps, "open">) {
  const [name, setName] = React.useState(editingTemplate?.name ?? "");
  const [description, setDescription] = React.useState(
    editingTemplate?.description ?? ""
  );
  const [category, setCategory] = React.useState(
    editingTemplate?.category ?? "Projects"
  );
  const [visibility, setVisibility] = React.useState<TemplateVisibility>(
    editingTemplate?.visibility ?? "WORKSPACE"
  );

  const [spaceName, setSpaceName] = React.useState(
    editingTemplate?.spaceConfig.name ?? ""
  );
  const [spaceDesc] = React.useState(
    editingTemplate?.spaceConfig.description ?? ""
  );
  const [spaceColor] = React.useState(
    editingTemplate?.spaceConfig.color ?? "#6366F1"
  );
  const [defaultView, setDefaultView] = React.useState<ViewType>(
    editingTemplate?.spaceConfig.defaultView ?? "LIST"
  );
  const [enabledViews, setEnabledViews] = React.useState<ViewType[]>(
    editingTemplate?.spaceConfig.enabledViews ?? [
      "LIST",
      "BOARD",
      "CALENDAR",
      "TIMELINE",
    ]
  );

  const [customStatuses, setCustomStatuses] = React.useState<
    ProjectTemplateStatus[]
  >(editingTemplate?.customStatuses ?? DEFAULT_PROJECT_STATUSES);
  const [newStatusName, setNewStatusName] = React.useState("");
  const [newStatusCategory, setNewStatusCategory] =
    React.useState<StatusCategory>("NOT_STARTED");
  const [newStatusColor, setNewStatusColor] = React.useState("#3B82F6");

  const [customFields, setCustomFields] = React.useState<
    ProjectTemplateCustomField[]
  >(editingTemplate?.customFields ?? []);
  const [newFieldName, setNewFieldName] = React.useState("");
  const [newFieldType, setNewFieldType] =
    React.useState<CustomFieldType>("TEXT");

  const [folders, setFolders] = React.useState<ProjectTemplateFolder[]>(
    editingTemplate?.folders ?? []
  );
  const [newFolderName, setNewFolderName] = React.useState("");

  const [lists, setLists] = React.useState<ProjectTemplateList[]>(
    editingTemplate?.lists ?? DEFAULT_PROJECT_LISTS
  );
  const [newListName, setNewListName] = React.useState("");
  const [newListFolderKey, setNewListFolderKey] = React.useState("root");
  const [newListView, setNewListView] = React.useState<ViewType>("LIST");

  const [tasks, setTasks] = React.useState<ProjectTemplateTask[]>(
    editingTemplate?.tasks ?? []
  );
  const [newTaskTitle, setNewTaskTitle] = React.useState("");
  const [newTaskListKey, setNewTaskListKey] = React.useState(
    editingTemplate?.lists[0]?.key ?? DEFAULT_PROJECT_LISTS[0].key
  );
  const [newTaskPriority, setNewTaskPriority] =
    React.useState<TaskPriority>("NORMAL");
  const [newTaskDepKey, setNewTaskDepKey] = React.useState("none");

  const [saving, setSaving] = React.useState(false);

  const toggleView = (view: ViewType, checked: boolean) => {
    setEnabledViews((prev) => {
      if (checked) return Array.from(new Set([...prev, view]));
      if (prev.length <= 1 || view === defaultView) return prev;
      return prev.filter((v) => v !== view);
    });
  };

  const handleAddStatus = () => {
    if (!newStatusName.trim()) return;
    setCustomStatuses((prev) => [
      ...prev,
      {
        key: `status_${Date.now()}_${prev.length + 1}`,
        name: newStatusName.trim(),
        color: newStatusColor,
        category: newStatusCategory,
        order: prev.length,
        isDefault: prev.length === 0,
      },
    ]);
    setNewStatusName("");
  };

  const handleAddField = () => {
    if (!newFieldName.trim()) return;
    setCustomFields((prev) => [
      ...prev,
      {
        key: `field_${Date.now()}_${prev.length + 1}`,
        name: newFieldName.trim(),
        type: newFieldType,
        required: false,
        options: [],
      },
    ]);
    setNewFieldName("");
  };

  const handleAddFolder = () => {
    if (newFolderName.trim().length < 2) return;
    setFolders((prev) => [
      ...prev,
      {
        key: `folder_${Date.now()}_${prev.length + 1}`,
        name: newFolderName.trim(),
        color: "#6366F1",
        isCollapsed: false,
        order: prev.length,
      },
    ]);
    setNewFolderName("");
  };

  const handleAddList = () => {
    if (newListName.trim().length < 2) return;
    const key = `list_${Date.now()}_${lists.length + 1}`;
    setLists((prev) => [
      ...prev,
      {
        key,
        folderKey:
          newListFolderKey === "root" ? undefined : newListFolderKey,
        name: newListName.trim(),
        defaultView: newListView,
        enabledViews: Array.from(new Set<ViewType>([newListView, "LIST"])),
        statusKeys: customStatuses.map((s) => s.key),
        order: prev.length,
      },
    ]);
    if (!newTaskListKey) setNewTaskListKey(key);
    setNewListName("");
  };

  const handleAddTask = () => {
    if (!newTaskTitle.trim() || !newTaskListKey) return;
    setTasks((prev) => [
      ...prev,
      {
        key: `task_${Date.now()}_${prev.length + 1}`,
        listKey: newTaskListKey,
        title: newTaskTitle.trim(),
        description: "",
        priority: newTaskPriority,
        statusKey: customStatuses[0]?.key,
        tags: [],
        assigneeIds: [],
        order: prev.length,
        subtasks: [],
        checklistItems: [],
        customFieldValues: [],
        dependsOnTaskKeys: newTaskDepKey === "none" ? [] : [newTaskDepKey],
      },
    ]);
    setNewTaskTitle("");
    setNewTaskDepKey("none");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || spaceName.trim().length < 2) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category: category.trim() || "Projects",
        visibility,
        spaceConfig: {
          name: spaceName.trim(),
          description: spaceDesc.trim(),
          color: spaceColor,
          icon: "Layers",
          defaultView,
          enabledViews: Array.from(new Set([defaultView, ...enabledViews])),
        },
        customStatuses,
        customFields,
        folders,
        lists: lists.map((l) => ({
          ...l,
          statusKeys: l.statusKeys.filter((sk) =>
            customStatuses.some((s) => s.key === sk)
          ),
        })),
        tasks,
      };

      const saved = editingTemplate
        ? await templateService.updateProjectTemplate(
            workspaceId,
            editingTemplate.id,
            payload
          )
        : await templateService.createProjectTemplate(workspaceId, payload);

      toast.success(
        editingTemplate
          ? `Updated project template "${saved.name}".`
          : `Created project template "${saved.name}".`
      );
      onSaved?.(saved);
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="size-4 text-primary" />
            <span>
              {editingTemplate
                ? "Edit Project Template"
                : "New Project Template"}
            </span>
          </DialogTitle>
          <DialogDescription>
            Design a reusable Space blueprint with views, custom statuses,
            custom fields, folders, lists, starter tasks, and dependencies.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ptd-name">Template name</Label>
              <Input
                id="ptd-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Product Launch Blueprint"
                minLength={2}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ptd-vis">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(v) => setVisibility(v as TemplateVisibility)}
              >
                <SelectTrigger id="ptd-vis">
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
              <Label htmlFor="ptd-cat">Category</Label>
              <Input
                id="ptd-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ptd-desc">Template description</Label>
              <Input
                id="ptd-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Space & Views */}
          <div className="space-y-3 rounded-xl border border-border p-3.5">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Space & View Configuration
            </Label>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ptd-spname">Default Space name</Label>
                <Input
                  id="ptd-spname"
                  value={spaceName}
                  onChange={(e) => setSpaceName(e.target.value)}
                  placeholder="e.g., Q1 Product Launch"
                  minLength={2}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ptd-view">Default view</Label>
                <Select
                  value={defaultView}
                  onValueChange={(v) => {
                    const nextView = v as ViewType;
                    setDefaultView(nextView);
                    setEnabledViews((prev) =>
                      Array.from(new Set([nextView, ...prev]))
                    );
                  }}
                >
                  <SelectTrigger id="ptd-view">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VIEW_OPTIONS.map((v) => (
                      <SelectItem key={v} value={v}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {VIEW_OPTIONS.map((v) => (
                <label
                  key={v}
                  className="flex cursor-pointer items-center gap-1.5 text-xs"
                >
                  <Checkbox
                    checked={enabledViews.includes(v)}
                    onCheckedChange={(c) => toggleView(v, c === true)}
                  />
                  <span>{v}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Custom Statuses & Fields */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-border p-3">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Statuses ({customStatuses.length})
              </Label>
              <div className="flex gap-1.5">
                <Input
                  value={newStatusName}
                  onChange={(e) => setNewStatusName(e.target.value)}
                  placeholder="Status name"
                  className="h-8 text-xs"
                />
                <Input
                  type="color"
                  value={newStatusColor}
                  onChange={(e) => setNewStatusColor(e.target.value)}
                  className="h-8 w-10 p-1"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={handleAddStatus}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              <Select
                value={newStatusCategory}
                onValueChange={(v) => setNewStatusCategory(v as StatusCategory)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NOT_STARTED">NOT_STARTED</SelectItem>
                  <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                  <SelectItem value="REVIEW">REVIEW</SelectItem>
                  <SelectItem value="DONE">DONE</SelectItem>
                </SelectContent>
              </Select>
              <div className="space-y-1">
                {customStatuses.map((st) => (
                  <div
                    key={st.key}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: st.color }}
                      />
                      {st.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomStatuses((prev) =>
                          prev.filter((item) => item.key !== st.key)
                        )
                      }
                      className="text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border p-3">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Custom Fields ({customFields.length})
              </Label>
              <div className="flex gap-1.5">
                <Input
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  placeholder="Field name"
                  className="h-8 text-xs"
                />
                <Select
                  value={newFieldType}
                  onValueChange={(v) => setNewFieldType(v as CustomFieldType)}
                >
                  <SelectTrigger className="h-8 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TEXT">TEXT</SelectItem>
                    <SelectItem value="NUMBER">NUMBER</SelectItem>
                    <SelectItem value="DATE">DATE</SelectItem>
                    <SelectItem value="CHECKBOX">CHECKBOX</SelectItem>
                    <SelectItem value="URL">URL</SelectItem>
                    <SelectItem value="CURRENCY">CURRENCY</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={handleAddField}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              <div className="space-y-1">
                {customFields.map((cf) => (
                  <div
                    key={cf.key}
                    className="flex items-center justify-between text-xs"
                  >
                    <span>
                      {cf.name} ({cf.type})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomFields((prev) =>
                          prev.filter((item) => item.key !== cf.key)
                        )
                      }
                      className="text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Folders & Lists */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-border p-3">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Folders ({folders.length})
              </Label>
              <div className="flex gap-1.5">
                <Input
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name (min 2 chars)"
                  className="h-8 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={handleAddFolder}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              <div className="space-y-1">
                {folders.map((f) => (
                  <div
                    key={f.key}
                    className="flex items-center justify-between text-xs"
                  >
                    <span>{f.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFolders((prev) =>
                          prev.filter((item) => item.key !== f.key)
                        );
                        setLists((prev) =>
                          prev.map((l) =>
                            l.folderKey === f.key
                              ? { ...l, folderKey: undefined }
                              : l
                          )
                        );
                      }}
                      className="text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border p-3">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Lists ({lists.length})
              </Label>
              <div className="flex gap-1.5">
                <Input
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="List name"
                  className="h-8 text-xs"
                />
                <Select
                  value={newListView}
                  onValueChange={(v) => setNewListView(v as ViewType)}
                >
                  <SelectTrigger className="h-8 w-24 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VIEW_OPTIONS.map((v) => (
                      <SelectItem key={v} value={v}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={handleAddList}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              {folders.length > 0 && (
                <Select
                  value={newListFolderKey}
                  onValueChange={setNewListFolderKey}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Folder" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="root">Space root (no folder)</SelectItem>
                    {folders.map((f) => (
                      <SelectItem key={f.key} value={f.key}>
                        Folder: {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="space-y-1">
                {lists.map((l) => (
                  <div
                    key={l.key}
                    className="flex items-center justify-between text-xs"
                  >
                    <span>
                      {l.name} ({l.defaultView})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLists((prev) =>
                          prev.filter((item) => item.key !== l.key)
                        );
                        setTasks((prev) =>
                          prev.filter((t) => t.listKey !== l.key)
                        );
                      }}
                      className="text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Starter Tasks */}
          {lists.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Starter Tasks ({tasks.length})
              </Label>
              <div className="grid gap-1.5 sm:grid-cols-4">
                <Input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Task title..."
                  className="h-8 text-xs sm:col-span-2"
                />
                <Select
                  value={newTaskListKey}
                  onValueChange={setNewTaskListKey}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="List" />
                  </SelectTrigger>
                  <SelectContent>
                    {lists.map((l) => (
                      <SelectItem key={l.key} value={l.key}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex gap-1.5">
                  <Select
                    value={newTaskPriority}
                    onValueChange={(v) => setNewTaskPriority(v as TaskPriority)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="URGENT">URGENT</SelectItem>
                      <SelectItem value="HIGH">HIGH</SelectItem>
                      <SelectItem value="NORMAL">NORMAL</SelectItem>
                      <SelectItem value="LOW">LOW</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={handleAddTask}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
              </div>
              {tasks.length > 0 && (
                <>
                  <Select
                    value={newTaskDepKey}
                    onValueChange={setNewTaskDepKey}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Blocked by (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No dependency</SelectItem>
                      {tasks.map((t) => (
                        <SelectItem key={t.key} value={t.key}>
                          Depends on: {t.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="space-y-1">
                    {tasks.map((t) => (
                      <div
                        key={t.key}
                        className="flex items-center justify-between text-xs"
                      >
                        <span>
                          {t.title} ({t.priority})
                          {t.dependsOnTaskKeys.length > 0
                            ? ` • depends on ${t.dependsOnTaskKeys.length} task`
                            : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTasks((prev) =>
                              prev
                                .filter((item) => item.key !== t.key)
                                .map((item) => ({
                                  ...item,
                                  dependsOnTaskKeys:
                                    item.dependsOnTaskKeys.filter(
                                      (k) => k !== t.key
                                    ),
                                }))
                            )
                          }
                          className="text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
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
              disabled={saving || name.trim().length < 2 || spaceName.trim().length < 2}
            >
              {saving
                ? "Saving..."
                : editingTemplate
                  ? "Update project template"
                  : "Create project template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
  );
}
