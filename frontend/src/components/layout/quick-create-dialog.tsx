"use client";

import * as React from "react";
import { LayoutTemplate, Lock, Repeat } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { ROLE_LABELS, usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import * as templateService from "@/features/templates/services/template-service";
import type { TaskPriority, TaskTemplate, ViewType } from "@/types";
import { cn } from "@/lib/utils";
import {
  buildDefaultRecurrenceDraft,
  RecurrenceConfigForm,
  type RecurrenceConfigDraft,
} from "@/features/recurring-tasks/components/recurrence-config-form";

export type QuickCreateTab = "task" | "space" | "folder" | "list";

export interface QuickCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: QuickCreateTab;
  defaultSpaceId?: string;
  defaultListId?: string;
  defaultStatusId?: string;
  defaultPriority?: TaskPriority;
  defaultStartDate?: string;
  defaultDueDate?: string;
}

const ACCENT_COLORS = [
  "#6366F1",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
] as const;

export function QuickCreateDialog({
  open,
  onOpenChange,
  defaultTab = "task",
  defaultSpaceId,
  defaultListId,
  defaultStatusId,
  defaultPriority,
  defaultStartDate,
  defaultDueDate,
}: QuickCreateDialogProps) {
  const user = useAuthStore((state) => state.user);
  const { role, can } = usePermissionCheck();

  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const allSpaces = useWorkspaceStore((state) => state.spaces);
  const allFolders = useWorkspaceStore((state) => state.folders);
  const allLists = useWorkspaceStore((state) => state.lists);
  const spaces = React.useMemo(
    () => allSpaces.filter((s) => !s.isArchived),
    [allSpaces]
  );
  const folders = React.useMemo(
    () => allFolders.filter((f) => !f.isArchived),
    [allFolders]
  );
  const lists = React.useMemo(
    () => allLists.filter((l) => !l.isArchived),
    [allLists]
  );
  const members = useWorkspaceStore((state) => state.members);
  const createTask = useWorkspaceStore((state) => state.createTask);
  const createRecurringSeries = useWorkspaceStore(
    (state) => state.createRecurringSeries
  );
  const createSpace = useWorkspaceStore((state) => state.createSpace);
  const createFolder = useWorkspaceStore((state) => state.createFolder);
  const createList = useWorkspaceStore((state) => state.createList);
  const refreshActiveWorkspace = useWorkspaceStore(
    (state) => state.refreshActiveWorkspace
  );

  const [tabOverride, setTabOverride] = React.useState<QuickCreateTab | null>(
    null
  );
  const [submitting, setSubmitting] = React.useState(false);

  // Task state
  const [taskTitle, setTaskTitle] = React.useState("");
  const [taskDescription, setTaskDescription] = React.useState("");
  const [taskListOverride, setTaskListOverride] = React.useState<string>("");
  const [taskPriorityOverride, setTaskPriorityOverride] =
    React.useState<TaskPriority | null>(null);
  const [taskAssigneeId, setTaskAssigneeId] = React.useState<string>("unassigned");
  const [taskStartDateOverride, setTaskStartDateOverride] =
    React.useState<string | null>(null);
  const [taskDueDateOverride, setTaskDueDateOverride] =
    React.useState<string | null>(null);
  const [taskEstimateHours, setTaskEstimateHours] = React.useState("");
  const [taskEstimateMinutes, setTaskEstimateMinutes] = React.useState("");
  const [isRecurring, setIsRecurring] = React.useState(false);
  const [recurrenceDraft, setRecurrenceDraft] =
    React.useState<RecurrenceConfigDraft>(() =>
      buildDefaultRecurrenceDraft(defaultDueDate, user?.timezone)
    );
  const [taskTemplates, setTaskTemplates] = React.useState<TaskTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] =
    React.useState<string>("none");
  const [tplIncludeSubtasks, setTplIncludeSubtasks] = React.useState(true);
  const [tplIncludeChecklists, setTplIncludeChecklists] = React.useState(true);
  const [tplIncludeCustomFields, setTplIncludeCustomFields] =
    React.useState(true);
  const [tplIncludeAttachments, setTplIncludeAttachments] = React.useState(true);
  const [tplIncludeDependencies, setTplIncludeDependencies] =
    React.useState(true);

  const taskPriority = taskPriorityOverride ?? defaultPriority ?? "NORMAL";
  const taskStartDate = taskStartDateOverride ?? defaultStartDate ?? "";
  const taskDueDate = taskDueDateOverride ?? defaultDueDate ?? "";

  // Space state
  const [spaceName, setSpaceName] = React.useState("");
  const [spaceDescription, setSpaceDescription] = React.useState("");
  const [spaceColor, setSpaceColor] = React.useState<string>(ACCENT_COLORS[0]);
  const [spacePrivate, setSpacePrivate] = React.useState(false);

  // Folder state
  const [folderSpaceOverride, setFolderSpaceOverride] = React.useState<string>("");
  const [folderName, setFolderName] = React.useState("");
  const [folderDescription, setFolderDescription] = React.useState("");

  // List state
  const [listSpaceOverride, setListSpaceOverride] = React.useState<string>("");
  const [listFolderId, setListFolderId] = React.useState("none");
  const [listName, setListName] = React.useState("");
  const [listView, setListView] = React.useState<ViewType>("LIST");

  const tab = tabOverride ?? defaultTab;
  const taskListId = taskListOverride || defaultListId || lists[0]?.id || "";
  const folderSpaceId =
    folderSpaceOverride || defaultSpaceId || spaces[0]?.id || "";
  const listSpaceId =
    listSpaceOverride || defaultSpaceId || spaces[0]?.id || "";

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setTabOverride(null);
        setTaskListOverride("");
        setTaskPriorityOverride(null);
        setTaskStartDateOverride(null);
        setTaskDueDateOverride(null);
        setFolderSpaceOverride("");
        setListSpaceOverride("");
        setListFolderId("none");
        setIsRecurring(false);
        setSelectedTemplateId("none");
        setRecurrenceDraft(
          buildDefaultRecurrenceDraft(defaultDueDate, user?.timezone)
        );
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange, defaultDueDate, user?.timezone]
  );

  React.useEffect(() => {
    if (!open || !activeWorkspaceId || !can("task:create")) return;
    templateService
      .listTaskTemplates(activeWorkspaceId, { isArchived: false, limit: 50 })
      .then((res) => setTaskTemplates(res.items))
      .catch(() => setTaskTemplates([]));
  }, [open, activeWorkspaceId, can]);

  const workspaceUsers = React.useMemo(() => {
    return members
      .map((m) => m.user)
      .filter((u): u is NonNullable<typeof u> => Boolean(u));
  }, [members]);

  const availableListFolders = React.useMemo(
    () => folders.filter((f) => f.spaceId === listSpaceId),
    [folders, listSpaceId]
  );

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can("task:create") || !activeWorkspaceId || !user) return;
    const targetList = lists.find((l) => l.id === taskListId) ?? lists[0];
    if (!targetList || !taskTitle.trim()) return;

    setSubmitting(true);
    try {
      const parsedHours = Number.parseInt(taskEstimateHours, 10);
      const parsedMins = Number.parseInt(taskEstimateMinutes, 10);
      const totalEstimatedMinutes =
        (Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours * 60 : 0) +
        (Number.isFinite(parsedMins) && parsedMins > 0 ? parsedMins : 0);

      const assigneeList =
        taskAssigneeId && taskAssigneeId !== "unassigned"
          ? [taskAssigneeId]
          : [];
      const parsedStart = taskStartDate
        ? new Date(`${taskStartDate}T09:00:00.000Z`).toISOString()
        : undefined;
      const parsedDue = taskDueDate
        ? new Date(`${taskDueDate}T17:00:00.000Z`).toISOString()
        : undefined;

      if (selectedTemplateId !== "none") {
        const applied = await templateService.applyTaskTemplate(
          activeWorkspaceId,
          selectedTemplateId,
          {
            listId: targetList.id,
            titleOverride: taskTitle.trim(),
            dueDate: parsedDue,
            startDate: parsedStart,
            includeSubtasks: tplIncludeSubtasks,
            includeChecklists: tplIncludeChecklists,
            includeCustomFields: tplIncludeCustomFields,
            includeAttachments: tplIncludeAttachments,
            includeDependencies: tplIncludeDependencies,
            includeAssignees: can("task:assign"),
          }
        );
        await refreshActiveWorkspace();
        toast.success(
          `Created task ${applied.task.key} from template "${applied.task.title}"`
        );
      } else if (isRecurring) {
        const startAnchorYmd =
          recurrenceDraft.startDateYmd ||
          taskDueDate ||
          new Date().toISOString().slice(0, 10);
        const startMs = taskStartDate
          ? new Date(`${taskStartDate}T09:00:00.000Z`).getTime()
          : null;
        const dueMs = taskDueDate
          ? new Date(`${taskDueDate}T17:00:00.000Z`).getTime()
          : null;
        const durationDays =
          startMs !== null && dueMs !== null && dueMs >= startMs
            ? Math.round((dueMs - startMs) / (24 * 60 * 60 * 1000))
            : undefined;

        const res = await createRecurringSeries({
          listId: targetList.id,
          spaceId: targetList.spaceId,
          folderId: targetList.folderId ?? null,
          createInitialOccurrence: true,
          template: {
            title: taskTitle.trim(),
            description: taskDescription.trim() || "",
            statusId: defaultStatusId || undefined,
            priority: taskPriority,
            assigneeIds: assigneeList,
            estimatedMinutes:
              totalEstimatedMinutes > 0 ? totalEstimatedMinutes : undefined,
            durationDays,
            copySubtasks: recurrenceDraft.copySubtasks,
          },
          schedule: {
            frequency: recurrenceDraft.frequency,
            ...(recurrenceDraft.frequency === "CUSTOM"
              ? { customUnit: recurrenceDraft.customUnit }
              : {}),
            interval: recurrenceDraft.interval,
            weekdays: recurrenceDraft.weekdays,
            monthlyMode: recurrenceDraft.monthlyMode,
            daysOfMonth: recurrenceDraft.daysOfMonth,
            ...(recurrenceDraft.frequency === "YEARLY"
              ? {
                  yearlyMonth: recurrenceDraft.yearlyMonth,
                  yearlyDay: recurrenceDraft.yearlyDay,
                }
              : {}),
            startDate: new Date(`${startAnchorYmd}T17:00:00.000Z`).toISOString(),
            timezone: recurrenceDraft.timezone || "UTC",
            endType: recurrenceDraft.endType,
            ...(recurrenceDraft.endType === "END_DATE" &&
            recurrenceDraft.endDateYmd
              ? {
                  endDate: new Date(
                    `${recurrenceDraft.endDateYmd}T23:59:59.000Z`
                  ).toISOString(),
                }
              : {}),
            ...(recurrenceDraft.endType === "AFTER_OCCURRENCES"
              ? { maxOccurrences: recurrenceDraft.maxOccurrences }
              : {}),
          },
          generation: {
            strategy: recurrenceDraft.strategy,
            ...(recurrenceDraft.strategy === "BEFORE_DUE_DATE"
              ? { daysBeforeDue: recurrenceDraft.daysBeforeDue }
              : {}),
          },
        });
        toast.success(
          `Created recurring task "${res.series.template.title}"`
        );
      } else {
        const created = await createTask(
          {
            workspaceId: activeWorkspaceId,
            spaceId: targetList.spaceId,
            folderId: targetList.folderId,
            listId: targetList.id,
            title: taskTitle.trim(),
            description: taskDescription.trim() || undefined,
            statusId: defaultStatusId || undefined,
            priority: taskPriority,
            assigneeIds: assigneeList,
            startDate: parsedStart,
            dueDate: parsedDue,
            estimatedMinutes:
              totalEstimatedMinutes > 0 ? totalEstimatedMinutes : undefined,
          },
          user.id
        );
        toast.success(`Created task "${created.title}"`);
      }

      setTaskTitle("");
      setTaskDescription("");
      setTaskPriorityOverride(null);
      setTaskStartDateOverride(null);
      setTaskDueDateOverride(null);
      setTaskEstimateHours("");
      setTaskEstimateMinutes("");
      setSelectedTemplateId("none");
      setIsRecurring(false);
      handleOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create task."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can("space:create") || !activeWorkspaceId || !user || !spaceName.trim())
      return;

    setSubmitting(true);
    try {
      const created = await createSpace(
        {
          workspaceId: activeWorkspaceId,
          name: spaceName.trim(),
          description: spaceDescription.trim() || undefined,
          color: spaceColor,
          isPrivate: spacePrivate,
          defaultView: "LIST",
        },
        user.id
      );
      toast.success(`Created space "${created.name}"`);
      setSpaceName("");
      setSpaceDescription("");
      setSpacePrivate(false);
      handleOpenChange(false);
    } catch {
      toast.error("Failed to create space.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !can("folder:create") ||
      !activeWorkspaceId ||
      !user ||
      !folderSpaceId ||
      !folderName.trim()
    )
      return;

    setSubmitting(true);
    try {
      const created = await createFolder(
        {
          workspaceId: activeWorkspaceId,
          spaceId: folderSpaceId,
          name: folderName.trim(),
          description: folderDescription.trim() || undefined,
        },
        user.id
      );
      toast.success(`Created folder "${created.name}"`);
      setFolderName("");
      setFolderDescription("");
      handleOpenChange(false);
    } catch {
      toast.error("Failed to create folder.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !can("list:create") ||
      !activeWorkspaceId ||
      !user ||
      !listSpaceId ||
      !listName.trim()
    )
      return;

    setSubmitting(true);
    try {
      const created = await createList(
        {
          workspaceId: activeWorkspaceId,
          spaceId: listSpaceId,
          folderId: listFolderId !== "none" ? listFolderId : undefined,
          name: listName.trim(),
          defaultView: listView,
        },
        user.id
      );
      toast.success(`Created list "${created.name}"`);
      setListName("");
      handleOpenChange(false);
    } catch {
      toast.error("Failed to create list.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderPermissionNotice = (requiredAction: string) => (
    <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/50 p-3.5 text-xs text-muted-foreground">
      <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <p className="font-medium text-foreground">Permission restricted</p>
        <p className="mt-0.5 leading-relaxed">
          Your active role ({role ? ROLE_LABELS[role] : "Guest"}) does not have
          permission to {requiredAction}. Contact a workspace admin if you need
          access.
        </p>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Quick create</DialogTitle>
          <DialogDescription>
            Add a task, space, folder, or list to the active workspace.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(value) => setTabOverride(value as QuickCreateTab)}
        >
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="task">Task</TabsTrigger>
            <TabsTrigger value="list">List</TabsTrigger>
            <TabsTrigger value="folder">Folder</TabsTrigger>
            <TabsTrigger value="space">Space</TabsTrigger>
          </TabsList>

          <TabsContent value="task" className="mt-4">
            {!can("task:create") ? (
              renderPermissionNotice("create tasks")
            ) : (
              <form onSubmit={handleCreateTask} className="space-y-3.5">
                {taskTemplates.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5">
                    <Label className="flex items-center gap-1.5 text-xs">
                      <LayoutTemplate className="size-3.5 text-primary" />
                      <span>Start from template (optional)</span>
                    </Label>
                    <Select
                      value={selectedTemplateId}
                      onValueChange={(tplId) => {
                        setSelectedTemplateId(tplId);
                        const found = taskTemplates.find((t) => t.id === tplId);
                        if (found) {
                          setTaskTitle(found.template.title);
                          setTaskDescription(found.template.description);
                          setTaskPriorityOverride(found.template.priority);
                          setIsRecurring(false);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Blank task" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Blank task</SelectItem>
                        {taskTemplates.map((tpl) => (
                          <SelectItem key={tpl.id} value={tpl.id}>
                            {tpl.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedTemplateId !== "none" && (
                      <div className="flex flex-wrap gap-3 pt-1">
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={tplIncludeSubtasks}
                            onCheckedChange={(v) =>
                              setTplIncludeSubtasks(v === true)
                            }
                          />
                          <span>Subtasks</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={tplIncludeChecklists}
                            onCheckedChange={(v) =>
                              setTplIncludeChecklists(v === true)
                            }
                          />
                          <span>Checklists</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={tplIncludeCustomFields}
                            onCheckedChange={(v) =>
                              setTplIncludeCustomFields(v === true)
                            }
                          />
                          <span>Custom fields</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={tplIncludeAttachments}
                            onCheckedChange={(v) =>
                              setTplIncludeAttachments(v === true)
                            }
                          />
                          <span>Attachments</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={tplIncludeDependencies}
                            onCheckedChange={(v) =>
                              setTplIncludeDependencies(v === true)
                            }
                          />
                          <span>Dependencies</span>
                        </label>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="qc-task-title">Task title</Label>
                  <Input
                    id="qc-task-title"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g. Finalize API rate-limit alert rules"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Target list</Label>
                    <Select value={taskListId} onValueChange={setTaskListOverride}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select list" />
                      </SelectTrigger>
                      <SelectContent>
                        {lists.map((list) => {
                          const sp = spaces.find((s) => s.id === list.spaceId);
                          return (
                            <SelectItem key={list.id} value={list.id}>
                              {sp ? `${sp.name} / ` : ""}
                              {list.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Priority</Label>
                    <Select
                      value={taskPriority}
                      onValueChange={(v) =>
                        setTaskPriorityOverride(v as TaskPriority)
                      }
                    >
                      <SelectTrigger>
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
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Assignee</Label>
                    <Select
                      value={taskAssigneeId}
                      onValueChange={setTaskAssigneeId}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned</SelectItem>
                        {workspaceUsers.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="qc-task-start">Start date</Label>
                    <Input
                      id="qc-task-start"
                      type="date"
                      value={taskStartDate}
                      onChange={(e) => setTaskStartDateOverride(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="qc-task-due">Due date</Label>
                    <Input
                      id="qc-task-due"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDateOverride(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="qc-task-est-hrs">
                      Estimated time (optional)
                    </Label>
                    <div className="flex items-center gap-1">
                      {[
                        { label: "30m", h: "", m: "30" },
                        { label: "1h", h: "1", m: "" },
                        { label: "2h", h: "2", m: "" },
                        { label: "4h", h: "4", m: "" },
                      ].map((preset) => (
                        <Button
                          key={preset.label}
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setTaskEstimateHours(preset.h);
                            setTaskEstimateMinutes(preset.m);
                          }}
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-2">
                      <Input
                        id="qc-task-est-hrs"
                        type="number"
                        min={0}
                        max={999}
                        value={taskEstimateHours}
                        onChange={(e) => setTaskEstimateHours(e.target.value)}
                        placeholder="0"
                      />
                      <span className="shrink-0 text-xs text-muted-foreground">
                        hrs
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        id="qc-task-est-mins"
                        type="number"
                        min={0}
                        max={59}
                        value={taskEstimateMinutes}
                        onChange={(e) => setTaskEstimateMinutes(e.target.value)}
                        placeholder="0"
                      />
                      <span className="shrink-0 text-xs text-muted-foreground">
                        mins
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qc-task-desc">Notes</Label>
                  <Input
                    id="qc-task-desc"
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder="Optional acceptance criteria or context"
                  />
                </div>

                {/* Optional Recurrence Toggle */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between rounded-lg border border-border bg-muted/25 px-3 py-2">
                    <label
                      htmlFor="qc-task-repeat-toggle"
                      className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground"
                    >
                      <Checkbox
                        id="qc-task-repeat-toggle"
                        checked={isRecurring}
                        onCheckedChange={(checked) => {
                          const enabled = checked === true;
                          setIsRecurring(enabled);
                          if (enabled) {
                            setRecurrenceDraft(
                              buildDefaultRecurrenceDraft(
                                taskDueDate || defaultDueDate,
                                user?.timezone
                              )
                            );
                          }
                        }}
                      />
                      <Repeat className="size-3.5 text-primary" />
                      <span>Make this a recurring task</span>
                    </label>
                    {isRecurring && (
                      <span className="text-[11px] text-primary">Enabled</span>
                    )}
                  </div>

                  {isRecurring && (
                    <RecurrenceConfigForm
                      value={recurrenceDraft}
                      onChange={setRecurrenceDraft}
                      disabled={submitting}
                    />
                  )}
                </div>

                <DialogFooter className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={!taskTitle.trim() || lists.length === 0 || submitting}
                  >
                    {submitting ? "Creating..." : "Create task"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </TabsContent>

          <TabsContent value="list" className="mt-4">
            {!can("list:create") ? (
              renderPermissionNotice("create lists")
            ) : (
              <form onSubmit={handleCreateList} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="qc-list-name">List name</Label>
                  <Input
                    id="qc-list-name"
                    value={listName}
                    onChange={(e) => setListName(e.target.value)}
                    placeholder="e.g. Sprint 15 Backlog"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Space</Label>
                    <Select
                      value={listSpaceId}
                      onValueChange={(value) => {
                        setListSpaceOverride(value);
                        setListFolderId("none");
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select space" />
                      </SelectTrigger>
                      <SelectContent>
                        {spaces.map((space) => (
                          <SelectItem key={space.id} value={space.id}>
                            {space.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Folder (optional)</Label>
                    <Select value={listFolderId} onValueChange={setListFolderId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          Space root (no folder)
                        </SelectItem>
                        {availableListFolders.map((folder) => (
                          <SelectItem key={folder.id} value={folder.id}>
                            {folder.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Default view</Label>
                  <Select
                    value={listView}
                    onValueChange={(v) => setListView(v as ViewType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="LIST">List view</SelectItem>
                      <SelectItem value="BOARD">Board view</SelectItem>
                      <SelectItem value="CALENDAR">Calendar view</SelectItem>
                      <SelectItem value="TABLE">Table view</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <DialogFooter className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={!listName.trim() || !listSpaceId || submitting}
                  >
                    {submitting ? "Creating..." : "Create list"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </TabsContent>

          <TabsContent value="folder" className="mt-4">
            {!can("folder:create") ? (
              renderPermissionNotice("create folders")
            ) : (
              <form onSubmit={handleCreateFolder} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label>Parent space</Label>
                  <Select value={folderSpaceId} onValueChange={setFolderSpaceOverride}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select space" />
                    </SelectTrigger>
                    <SelectContent>
                      {spaces.map((space) => (
                        <SelectItem key={space.id} value={space.id}>
                          {space.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qc-folder-name">Folder name</Label>
                  <Input
                    id="qc-folder-name"
                    value={folderName}
                    onChange={(e) => setFolderName(e.target.value)}
                    placeholder="e.g. Q1 Security Initiatives"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qc-folder-desc">Description</Label>
                  <Input
                    id="qc-folder-desc"
                    value={folderDescription}
                    onChange={(e) => setFolderDescription(e.target.value)}
                    placeholder="Optional folder summary"
                  />
                </div>

                <DialogFooter className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={!folderName.trim() || !folderSpaceId || submitting}
                  >
                    {submitting ? "Creating..." : "Create folder"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </TabsContent>

          <TabsContent value="space" className="mt-4">
            {!can("space:create") ? (
              renderPermissionNotice("create spaces")
            ) : (
              <form onSubmit={handleCreateSpace} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="qc-space-name">Space name</Label>
                  <Input
                    id="qc-space-name"
                    value={spaceName}
                    onChange={(e) => setSpaceName(e.target.value)}
                    placeholder="e.g. Mobile Platform"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qc-space-desc">Description</Label>
                  <Input
                    id="qc-space-desc"
                    value={spaceDescription}
                    onChange={(e) => setSpaceDescription(e.target.value)}
                    placeholder="What work lives in this space?"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Space color</Label>
                  <div className="flex items-center gap-2">
                    {ACCENT_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSpaceColor(color)}
                        aria-label={`Select space color ${color}`}
                        className={cn(
                          "size-6 rounded-md border transition-transform",
                          spaceColor === color
                            ? "scale-110 border-foreground ring-2 ring-ring/40"
                            : "border-transparent opacity-80 hover:opacity-100"
                        )}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <Checkbox
                    checked={spacePrivate}
                    onCheckedChange={(checked) =>
                      setSpacePrivate(Boolean(checked))
                    }
                  />
                  <span>Make space private to invited members</span>
                </label>

                <DialogFooter className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={!spaceName.trim() || submitting}
                  >
                    {submitting ? "Creating..." : "Create space"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
