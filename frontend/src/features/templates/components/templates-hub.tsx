"use client";

import * as React from "react";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Eye,
  LayoutGrid,
  LayoutTemplate,
  List as ListIcon,
  Lock,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermissionCheck } from "@/features/permissions";
import * as templateService from "@/features/templates/services/template-service";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type {
  ProjectTemplate,
  TaskTemplate,
  TemplateVisibility,
} from "@/types";
import { ApplyProjectTemplateDialog } from "./apply-project-template-dialog";
import { ApplyTaskTemplateDialog } from "./apply-task-template-dialog";
import { ProjectTemplateDialog } from "./project-template-dialog";
import { TaskTemplateDialog } from "./task-template-dialog";
import {
  TemplatePreviewDialog,
  type PreviewTarget,
} from "./template-preview-dialog";

type SortMode = "-updatedAt" | "-usageCount" | "name" | "-createdAt";

export function TemplatesHub() {
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const { can } = usePermissionCheck();

  const canManageWorkspace = can("workspace:manage");
  const canCreateTask = can("task:create");
  const canUpdateTask = can("task:update");
  const canDeleteTask = can("task:delete");
  const canCreateSpace = can("space:create");
  const canUpdateSpace = can("space:update");
  const canDeleteSpace = can("space:delete");

  const [tab, setTab] = React.useState<"tasks" | "projects">("tasks");
  const [search, setSearch] = React.useState("");
  const [visibilityFilter, setVisibilityFilter] = React.useState<
    "ALL" | TemplateVisibility
  >("ALL");
  const [showArchived, setShowArchived] = React.useState(false);
  const [sort, setSort] = React.useState<SortMode>("-updatedAt");
  const [layoutMode, setLayoutMode] = React.useState<"grid" | "list">("grid");

  const [taskTemplates, setTaskTemplates] = React.useState<TaskTemplate[]>([]);
  const [projectTemplates, setProjectTemplates] = React.useState<
    ProjectTemplate[]
  >([]);
  const [loadedQueryKey, setLoadedQueryKey] = React.useState<string>("");
  const [refreshTick, setRefreshTick] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);

  const [taskDialogOpen, setTaskDialogOpen] = React.useState(false);
  const [editingTaskTemplate, setEditingTaskTemplate] =
    React.useState<TaskTemplate | null>(null);
  const [applyTaskTarget, setApplyTaskTarget] =
    React.useState<TaskTemplate | null>(null);

  const [projectDialogOpen, setProjectDialogOpen] = React.useState(false);
  const [editingProjectTemplate, setEditingProjectTemplate] =
    React.useState<ProjectTemplate | null>(null);
  const [applyProjectTarget, setApplyProjectTarget] =
    React.useState<ProjectTemplate | null>(null);

  const [previewTarget, setPreviewTarget] =
    React.useState<PreviewTarget>(null);

  const currentQueryKey = `${activeWorkspaceId ?? ""}::${search.trim()}::${visibilityFilter}::${String(showArchived)}::${sort}::${refreshTick}`;
  const loading = Boolean(activeWorkspaceId) && loadedQueryKey !== currentQueryKey;

  const fetchTemplates = React.useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  React.useEffect(() => {
    if (!activeWorkspaceId) return;
    let cancelled = false;
    const params = {
      search: search.trim() || undefined,
      visibility: visibilityFilter === "ALL" ? undefined : visibilityFilter,
      isArchived: showArchived,
      sort,
      limit: 50,
    };
    Promise.all([
      templateService.listTaskTemplates(activeWorkspaceId, params),
      templateService.listProjectTemplates(activeWorkspaceId, params),
    ])
      .then(([taskRes, projectRes]) => {
        if (cancelled) return;
        setTaskTemplates(taskRes.items);
        setProjectTemplates(projectRes.items);
        setError(null);
        setLoadedQueryKey(currentQueryKey);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load templates."
        );
        setLoadedQueryKey(currentQueryKey);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeWorkspaceId,
    search,
    visibilityFilter,
    showArchived,
    sort,
    currentQueryKey,
  ]);

  const canEditTaskTpl = (tpl: TaskTemplate) => {
    const isCreator = tpl.createdById === user?.id;
    if (tpl.visibility === "PRIVATE") return isCreator && canUpdateTask;
    return canManageWorkspace || (isCreator && canUpdateTask);
  };

  const canDeleteTaskTpl = (tpl: TaskTemplate) => {
    const isCreator = tpl.createdById === user?.id;
    if (tpl.visibility === "PRIVATE") return isCreator && canCreateTask;
    return canManageWorkspace || (isCreator && canDeleteTask);
  };

  const canEditProjectTpl = (tpl: ProjectTemplate) => {
    const isCreator = tpl.createdById === user?.id;
    if (tpl.visibility === "PRIVATE") return isCreator && canUpdateSpace;
    return canManageWorkspace || (isCreator && canUpdateSpace);
  };

  const canDeleteProjectTpl = (tpl: ProjectTemplate) => {
    const isCreator = tpl.createdById === user?.id;
    if (tpl.visibility === "PRIVATE") return isCreator && canCreateSpace;
    return canManageWorkspace || (isCreator && canDeleteSpace);
  };

  const handleDuplicateTask = async (tpl: TaskTemplate) => {
    if (!activeWorkspaceId) return;
    try {
      const copy = await templateService.duplicateTaskTemplate(
        activeWorkspaceId,
        tpl.id
      );
      toast.success(`Duplicated "${copy.name}".`);
      void fetchTemplates();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to duplicate template."
      );
    }
  };

  const handleArchiveTask = async (tpl: TaskTemplate) => {
    if (!activeWorkspaceId) return;
    try {
      if (tpl.isArchived) {
        await templateService.restoreTaskTemplate(activeWorkspaceId, tpl.id);
        toast.success(`Restored "${tpl.name}".`);
      } else {
        await templateService.archiveTaskTemplate(activeWorkspaceId, tpl.id);
        toast.success(`Archived "${tpl.name}".`);
      }
      void fetchTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleDeleteTask = async (tpl: TaskTemplate) => {
    if (!activeWorkspaceId) return;
    try {
      await templateService.deleteTaskTemplate(activeWorkspaceId, tpl.id);
      toast.success(`Deleted "${tpl.name}".`);
      void fetchTemplates();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete template."
      );
    }
  };

  const handleDuplicateProject = async (tpl: ProjectTemplate) => {
    if (!activeWorkspaceId) return;
    try {
      const copy = await templateService.duplicateProjectTemplate(
        activeWorkspaceId,
        tpl.id
      );
      toast.success(`Duplicated "${copy.name}".`);
      void fetchTemplates();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to duplicate template."
      );
    }
  };

  const handleArchiveProject = async (tpl: ProjectTemplate) => {
    if (!activeWorkspaceId) return;
    try {
      if (tpl.isArchived) {
        await templateService.restoreProjectTemplate(activeWorkspaceId, tpl.id);
        toast.success(`Restored "${tpl.name}".`);
      } else {
        await templateService.archiveProjectTemplate(activeWorkspaceId, tpl.id);
        toast.success(`Archived "${tpl.name}".`);
      }
      void fetchTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleDeleteProject = async (tpl: ProjectTemplate) => {
    if (!activeWorkspaceId) return;
    try {
      await templateService.deleteProjectTemplate(activeWorkspaceId, tpl.id);
      toast.success(`Deleted "${tpl.name}".`);
      void fetchTemplates();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete template."
      );
    }
  };

  if (!activeWorkspaceId) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Templates Center"
        description="Save repeatable tasks and full Space architectures as reusable workspace or private templates."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreateTask && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingTaskTemplate(null);
                  setTaskDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 size-4" />
                New Task Template
              </Button>
            )}
            {canCreateSpace && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingProjectTemplate(null);
                  setProjectDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 size-4" />
                New Project Template
              </Button>
            )}
          </div>
        }
      />

      {/* Filter & View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates by name, category, or tag..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={visibilityFilter}
            onValueChange={(v) =>
              setVisibilityFilter(v as "ALL" | TemplateVisibility)
            }
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All visibility</SelectItem>
              <SelectItem value="WORKSPACE">Workspace shared</SelectItem>
              <SelectItem value="PRIVATE">Private to me</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={sort}
            onValueChange={(v) => setSort(v as SortMode)}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-updatedAt">Recently updated</SelectItem>
              <SelectItem value="-usageCount">Most used</SelectItem>
              <SelectItem value="name">Name (A-Z)</SelectItem>
              <SelectItem value="-createdAt">Newest first</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            size="sm"
            variant={showArchived ? "secondary" : "outline"}
            onClick={() => setShowArchived((prev) => !prev)}
          >
            <Archive className="mr-1.5 size-3.5" />
            {showArchived ? "Showing Archived" : "Active Only"}
          </Button>

          <div className="flex rounded-md border border-border">
            <Button
              type="button"
              size="icon"
              variant={layoutMode === "grid" ? "secondary" : "ghost"}
              className="size-8 rounded-r-none"
              onClick={() => setLayoutMode("grid")}
              aria-label="Grid layout"
            >
              <LayoutGrid className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={layoutMode === "list" ? "secondary" : "ghost"}
              className="size-8 rounded-l-none"
              onClick={() => setLayoutMode("list")}
              aria-label="List layout"
            >
              <ListIcon className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Unable to load templates"
          description={error}
          onRetry={() => void fetchTemplates()}
        />
      )}

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as "tasks" | "projects")}
      >
        <TabsList>
          <TabsTrigger value="tasks">
            Task Templates ({taskTemplates.length})
          </TabsTrigger>
          <TabsTrigger value="projects">
            Project Templates ({projectTemplates.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tasks" className="mt-4">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 animate-pulse rounded-xl border border-border bg-muted/40"
                />
              ))}
            </div>
          ) : taskTemplates.length === 0 ? (
            <EmptyState
              icon={LayoutTemplate}
              title={
                showArchived
                  ? "No archived task templates"
                  : "No task templates yet"
              }
              description="Save any task as a template from its detail dialog or create one from scratch."
              actionLabel={
                !showArchived && canCreateTask
                  ? "Create Task Template"
                  : undefined
              }
              onAction={
                !showArchived && canCreateTask
                  ? () => {
                      setEditingTaskTemplate(null);
                      setTaskDialogOpen(true);
                    }
                  : undefined
              }
            />
          ) : (
            <div
              className={
                layoutMode === "grid"
                  ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                  : "space-y-3"
              }
            >
              {taskTemplates.map((tpl) => (
                <Card key={tpl.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{tpl.name}</CardTitle>
                      <Badge variant="outline" className="shrink-0 gap-1">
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
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {tpl.description || tpl.template.title}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-0">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{tpl.category}</Badge>
                      <Badge variant="outline">
                        {tpl.template.subtasks.length} subtasks
                      </Badge>
                      <Badge variant="outline">
                        {tpl.template.checklistItems.length} checks
                      </Badge>
                      <Badge variant="outline">Used {tpl.usageCount}x</Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {canCreateTask && !tpl.isArchived && (
                        <Button
                          size="sm"
                          onClick={() => setApplyTaskTarget(tpl)}
                        >
                          <Play className="mr-1 size-3.5" />
                          Apply
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setPreviewTarget({ kind: "TASK", template: tpl })
                        }
                      >
                        <Eye className="mr-1 size-3.5" />
                        Preview
                      </Button>
                      {canEditTaskTpl(tpl) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Edit template"
                          onClick={() => {
                            setEditingTaskTemplate(tpl);
                            setTaskDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      )}
                      {canCreateTask && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Duplicate template"
                          onClick={() => void handleDuplicateTask(tpl)}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                      )}
                      {canEditTaskTpl(tpl) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label={tpl.isArchived ? "Restore" : "Archive"}
                          onClick={() => void handleArchiveTask(tpl)}
                        >
                          {tpl.isArchived ? (
                            <ArchiveRestore className="size-3.5" />
                          ) : (
                            <Archive className="size-3.5" />
                          )}
                        </Button>
                      )}
                      {canDeleteTaskTpl(tpl) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 text-destructive"
                          aria-label="Delete template"
                          onClick={() => void handleDeleteTask(tpl)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="projects" className="mt-4">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 animate-pulse rounded-xl border border-border bg-muted/40"
                />
              ))}
            </div>
          ) : projectTemplates.length === 0 ? (
            <EmptyState
              icon={LayoutTemplate}
              title={
                showArchived
                  ? "No archived project templates"
                  : "No project templates yet"
              }
              description="Save any Space as a Project Template from the Spaces hub or design a blueprint from scratch."
              actionLabel={
                !showArchived && canCreateSpace
                  ? "Create Project Template"
                  : undefined
              }
              onAction={
                !showArchived && canCreateSpace
                  ? () => {
                      setEditingProjectTemplate(null);
                      setProjectDialogOpen(true);
                    }
                  : undefined
              }
            />
          ) : (
            <div
              className={
                layoutMode === "grid"
                  ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                  : "space-y-3"
              }
            >
              {projectTemplates.map((tpl) => (
                <Card key={tpl.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{tpl.name}</CardTitle>
                      <Badge variant="outline" className="shrink-0 gap-1">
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
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {tpl.description ||
                        `Space blueprint: ${tpl.spaceConfig.name}`}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-0">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{tpl.category}</Badge>
                      <Badge variant="outline">
                        {tpl.folders.length} folders
                      </Badge>
                      <Badge variant="outline">{tpl.lists.length} lists</Badge>
                      <Badge variant="outline">{tpl.tasks.length} tasks</Badge>
                      <Badge variant="outline">Used {tpl.usageCount}x</Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {canCreateSpace && !tpl.isArchived && (
                        <Button
                          size="sm"
                          onClick={() => setApplyProjectTarget(tpl)}
                        >
                          <Play className="mr-1 size-3.5" />
                          Apply
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setPreviewTarget({ kind: "PROJECT", template: tpl })
                        }
                      >
                        <Eye className="mr-1 size-3.5" />
                        Preview
                      </Button>
                      {canEditProjectTpl(tpl) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Edit project template"
                          onClick={() => {
                            setEditingProjectTemplate(tpl);
                            setProjectDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      )}
                      {canCreateSpace && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Duplicate project template"
                          onClick={() => void handleDuplicateProject(tpl)}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                      )}
                      {canEditProjectTpl(tpl) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label={tpl.isArchived ? "Restore" : "Archive"}
                          onClick={() => void handleArchiveProject(tpl)}
                        >
                          {tpl.isArchived ? (
                            <ArchiveRestore className="size-3.5" />
                          ) : (
                            <Archive className="size-3.5" />
                          )}
                        </Button>
                      )}
                      {canDeleteProjectTpl(tpl) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 text-destructive"
                          aria-label="Delete project template"
                          onClick={() => void handleDeleteProject(tpl)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <TaskTemplateDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        workspaceId={activeWorkspaceId}
        editingTemplate={editingTaskTemplate}
        onSaved={() => void fetchTemplates()}
      />

      <ProjectTemplateDialog
        open={projectDialogOpen}
        onOpenChange={setProjectDialogOpen}
        workspaceId={activeWorkspaceId}
        editingTemplate={editingProjectTemplate}
        onSaved={() => void fetchTemplates()}
      />

      <ApplyTaskTemplateDialog
        open={Boolean(applyTaskTarget)}
        onOpenChange={(v) => {
          if (!v) setApplyTaskTarget(null);
        }}
        workspaceId={activeWorkspaceId}
        template={applyTaskTarget}
        onApplied={() => void fetchTemplates()}
      />

      <ApplyProjectTemplateDialog
        open={Boolean(applyProjectTarget)}
        onOpenChange={(v) => {
          if (!v) setApplyProjectTarget(null);
        }}
        workspaceId={activeWorkspaceId}
        template={applyProjectTarget}
        onApplied={() => void fetchTemplates()}
      />

      <TemplatePreviewDialog
        target={previewTarget}
        open={Boolean(previewTarget)}
        onOpenChange={(v) => {
          if (!v) setPreviewTarget(null);
        }}
        canApply={
          previewTarget?.kind === "PROJECT" ? canCreateSpace : canCreateTask
        }
        onApply={() => {
          if (!previewTarget) return;
          if (previewTarget.kind === "TASK") {
            setApplyTaskTarget(previewTarget.template);
          } else {
            setApplyProjectTarget(previewTarget.template);
          }
        }}
      />
    </div>
  );
}
