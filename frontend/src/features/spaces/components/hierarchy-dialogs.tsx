"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Lock } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Folder, List, Space, ViewType, Workspace, WorkspacePlan } from "@/types";

export const HIERARCHY_COLORS = [
  "#6366F1",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#EF4444",
  "#14B8A6",
] as const;

export const SPACE_ICONS = [
  "Layers",
  "Cpu",
  "Palette",
  "Headset",
  "Rocket",
  "FolderKanban",
  "Shield",
  "Sparkles",
] as const;

/* ---------------- Workspace Dialog ---------------- */

const workspaceSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters."),
  description: z.string().trim().max(240, "Keep description under 240 characters.").optional(),
  logoColor: z.string().min(1),
  plan: z.enum(["FREE", "PRO", "BUSINESS", "ENTERPRISE"]),
});

type WorkspaceFormValues = z.infer<typeof workspaceSchema>;

export function WorkspaceFormDialog({
  open,
  onOpenChange,
  workspace,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace | null;
}) {
  const updateWorkspace = useWorkspaceStore((state) => state.updateWorkspace);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<WorkspaceFormValues>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: {
      name: workspace?.name ?? "",
      description: workspace?.description ?? "",
      logoColor: workspace?.logoColor ?? HIERARCHY_COLORS[0],
      plan: workspace?.plan ?? "PRO",
    },
  });

  React.useEffect(() => {
    if (open && workspace) {
      reset({
        name: workspace.name,
        description: workspace.description,
        logoColor: workspace.logoColor,
        plan: workspace.plan,
      });
    }
  }, [open, workspace, reset]);

  const activeColor = useWatch({ control, name: "logoColor" });
  const activePlan = useWatch({ control, name: "plan" });

  const onSubmit = async (values: WorkspaceFormValues) => {
    if (!workspace) return;
    await updateWorkspace(workspace.id, {
      name: values.name,
      description: values.description ?? "",
      logoColor: values.logoColor,
      plan: values.plan as WorkspacePlan,
    });
    toast.success(`Saved changes to "${values.name}"`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit workspace</DialogTitle>
          <DialogDescription>
            Update the workspace name, accent color, and plan metadata.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-ws-name">Workspace name</Label>
            <Input id="edit-ws-name" {...register("name")} />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-ws-desc">Description</Label>
            <Input id="edit-ws-desc" {...register("description")} />
            {errors.description && (
              <p className="text-xs text-destructive">
                {errors.description.message}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Plan tier</Label>
              <Select
                value={activePlan}
                onValueChange={(value) =>
                  setValue("plan", value as WorkspacePlan)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FREE">Free</SelectItem>
                  <SelectItem value="PRO">Pro</SelectItem>
                  <SelectItem value="BUSINESS">Business</SelectItem>
                  <SelectItem value="ENTERPRISE">Enterprise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Accent color</Label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {HIERARCHY_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setValue("logoColor", color)}
                    aria-label={`Select color ${color}`}
                    className={cn(
                      "size-6 rounded-md border transition-transform",
                      activeColor === color
                        ? "scale-110 border-foreground ring-2 ring-ring/40"
                        : "border-transparent opacity-80 hover:opacity-100"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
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
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Space Dialog ---------------- */

const spaceSchema = z.object({
  name: z.string().trim().min(2, "Space name must be at least 2 characters."),
  description: z.string().trim().max(240).optional(),
  color: z.string().min(1),
  icon: z.string().min(1),
  defaultView: z.enum(["LIST", "BOARD", "CALENDAR", "TIMELINE", "TABLE"]),
  isPrivate: z.boolean(),
});

type SpaceFormValues = z.infer<typeof spaceSchema>;

export function SpaceFormDialog({
  open,
  onOpenChange,
  space,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  space?: Space | null;
}) {
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const createSpace = useWorkspaceStore((state) => state.createSpace);
  const updateSpace = useWorkspaceStore((state) => state.updateSpace);

  const isEdit = Boolean(space);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SpaceFormValues>({
    resolver: zodResolver(spaceSchema),
    defaultValues: {
      name: space?.name ?? "",
      description: space?.description ?? "",
      color: space?.color ?? HIERARCHY_COLORS[0],
      icon: space?.icon ?? SPACE_ICONS[0],
      defaultView: space?.defaultView ?? "LIST",
      isPrivate: space?.isPrivate ?? false,
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        name: space?.name ?? "",
        description: space?.description ?? "",
        color: space?.color ?? HIERARCHY_COLORS[0],
        icon: space?.icon ?? SPACE_ICONS[0],
        defaultView: space?.defaultView ?? "LIST",
        isPrivate: space?.isPrivate ?? false,
      });
    }
  }, [open, space, reset]);

  const activeColor = useWatch({ control, name: "color" });
  const activeIcon = useWatch({ control, name: "icon" });
  const activeView = useWatch({ control, name: "defaultView" });
  const isPrivate = useWatch({ control, name: "isPrivate" });

  const onSubmit = async (values: SpaceFormValues) => {
    if (space) {
      await updateSpace(space.id, {
        name: values.name,
        description: values.description ?? "",
        color: values.color,
        icon: values.icon,
        defaultView: values.defaultView as ViewType,
        isPrivate: values.isPrivate,
      });
      toast.success(`Updated space "${values.name}"`);
    } else if (activeWorkspaceId && user) {
      const created = await createSpace(
        {
          workspaceId: activeWorkspaceId,
          name: values.name,
          description: values.description ?? "",
          color: values.color,
          icon: values.icon,
          defaultView: values.defaultView as ViewType,
          isPrivate: values.isPrivate,
        },
        user.id
      );
      toast.success(`Created space "${created.name}"`);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit space" : "Create space"}</DialogTitle>
          <DialogDescription>
            Spaces group folders, direct lists, statuses, and team permissions.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sp-form-name">Space name</Label>
            <Input
              id="sp-form-name"
              placeholder="e.g. Mobile Platform"
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sp-form-desc">Description</Label>
            <Input
              id="sp-form-desc"
              placeholder="What teams or deliverables live here?"
              {...register("description")}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Icon</Label>
              <Select
                value={activeIcon}
                onValueChange={(v) => setValue("icon", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPACE_ICONS.map((icon) => (
                    <SelectItem key={icon} value={icon}>
                      {icon}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Default view</Label>
              <Select
                value={activeView}
                onValueChange={(v) => setValue("defaultView", v as ViewType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LIST">List</SelectItem>
                  <SelectItem value="BOARD">Board</SelectItem>
                  <SelectItem value="CALENDAR">Calendar</SelectItem>
                  <SelectItem value="TIMELINE">Timeline</SelectItem>
                  <SelectItem value="TABLE">Table</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2">
              {HIERARCHY_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setValue("color", color)}
                  aria-label={`Select space color ${color}`}
                  className={cn(
                    "size-6 rounded-md border transition-transform",
                    activeColor === color
                      ? "scale-110 border-foreground ring-2 ring-ring/40"
                      : "border-transparent opacity-80 hover:opacity-100"
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs cursor-pointer">
            <Checkbox
              checked={isPrivate}
              onCheckedChange={(checked) =>
                setValue("isPrivate", Boolean(checked))
              }
              className="mt-0.5"
            />
            <span>
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Lock className="size-3.5 text-muted-foreground" />
                Private space
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                Only invited space members and workspace admins can view it.
              </span>
            </span>
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : isEdit
                  ? "Save changes"
                  : "Create space"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Folder Dialog ---------------- */

const folderSchema = z.object({
  name: z.string().trim().min(2, "Folder name must be at least 2 characters."),
  description: z.string().trim().max(240).optional(),
  spaceId: z.string().min(1, "Select a parent space."),
  color: z.string().min(1),
});

type FolderFormValues = z.infer<typeof folderSchema>;

export function FolderFormDialog({
  open,
  onOpenChange,
  folder,
  defaultSpaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folder?: Folder | null;
  defaultSpaceId?: string;
}) {
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const spaces = useWorkspaceStore((state) => state.spaces);
  const createFolder = useWorkspaceStore((state) => state.createFolder);
  const updateFolder = useWorkspaceStore((state) => state.updateFolder);

  const activeSpaces = React.useMemo(
    () => spaces.filter((s) => !s.isArchived),
    [spaces]
  );

  const isEdit = Boolean(folder);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FolderFormValues>({
    resolver: zodResolver(folderSchema),
    defaultValues: {
      name: folder?.name ?? "",
      description: folder?.description ?? "",
      spaceId: folder?.spaceId ?? defaultSpaceId ?? activeSpaces[0]?.id ?? "",
      color: folder?.color ?? HIERARCHY_COLORS[0],
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        name: folder?.name ?? "",
        description: folder?.description ?? "",
        spaceId: folder?.spaceId ?? defaultSpaceId ?? activeSpaces[0]?.id ?? "",
        color: folder?.color ?? HIERARCHY_COLORS[0],
      });
    }
  }, [open, folder, defaultSpaceId, activeSpaces, reset]);

  const activeSpaceId = useWatch({ control, name: "spaceId" });
  const activeColor = useWatch({ control, name: "color" });

  const onSubmit = async (values: FolderFormValues) => {
    if (folder) {
      await updateFolder(folder.id, {
        name: values.name,
        description: values.description ?? "",
        spaceId: values.spaceId,
        color: values.color,
      });
      toast.success(`Updated folder "${values.name}"`);
    } else if (activeWorkspaceId && user) {
      const created = await createFolder(
        {
          workspaceId: activeWorkspaceId,
          spaceId: values.spaceId,
          name: values.name,
          description: values.description ?? "",
          color: values.color,
        },
        user.id
      );
      toast.success(`Created folder "${created.name}"`);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit folder" : "Create folder"}</DialogTitle>
          <DialogDescription>
            Folders optionally group related task lists inside a space.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Parent space</Label>
            <Select
              value={activeSpaceId}
              onValueChange={(v) => setValue("spaceId", v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select space" />
              </SelectTrigger>
              <SelectContent>
                {activeSpaces.map((sp) => (
                  <SelectItem key={sp.id} value={sp.id}>
                    {sp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fld-form-name">Folder name</Label>
            <Input
              id="fld-form-name"
              placeholder="e.g. Q1 Security Initiatives"
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fld-form-desc">Description</Label>
            <Input
              id="fld-form-desc"
              placeholder="Optional folder summary"
              {...register("description")}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2">
              {HIERARCHY_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setValue("color", color)}
                  aria-label={`Select folder color ${color}`}
                  className={cn(
                    "size-6 rounded-md border transition-transform",
                    activeColor === color
                      ? "scale-110 border-foreground ring-2 ring-ring/40"
                      : "border-transparent opacity-80 hover:opacity-100"
                  )}
                  style={{ backgroundColor: color }}
                />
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
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : isEdit
                  ? "Save changes"
                  : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- List Dialog ---------------- */

const listSchema = z.object({
  name: z.string().trim().min(2, "List name must be at least 2 characters."),
  description: z.string().trim().max(240).optional(),
  spaceId: z.string().min(1, "Select a parent space."),
  folderId: z.string(),
  color: z.string().min(1),
  defaultView: z.enum(["LIST", "BOARD", "CALENDAR", "TIMELINE", "TABLE"]),
});

type ListFormValues = z.infer<typeof listSchema>;

export function ListFormDialog({
  open,
  onOpenChange,
  list,
  defaultSpaceId,
  defaultFolderId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  list?: List | null;
  defaultSpaceId?: string;
  defaultFolderId?: string;
}) {
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const spaces = useWorkspaceStore((state) => state.spaces);
  const folders = useWorkspaceStore((state) => state.folders);
  const createList = useWorkspaceStore((state) => state.createList);
  const updateList = useWorkspaceStore((state) => state.updateList);

  const activeSpaces = React.useMemo(
    () => spaces.filter((s) => !s.isArchived),
    [spaces]
  );

  const isEdit = Boolean(list);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ListFormValues>({
    resolver: zodResolver(listSchema),
    defaultValues: {
      name: list?.name ?? "",
      description: list?.description ?? "",
      spaceId: list?.spaceId ?? defaultSpaceId ?? activeSpaces[0]?.id ?? "",
      folderId: list?.folderId ?? defaultFolderId ?? "none",
      color: list?.color ?? HIERARCHY_COLORS[0],
      defaultView: list?.defaultView ?? "LIST",
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        name: list?.name ?? "",
        description: list?.description ?? "",
        spaceId: list?.spaceId ?? defaultSpaceId ?? activeSpaces[0]?.id ?? "",
        folderId: list?.folderId ?? defaultFolderId ?? "none",
        color: list?.color ?? HIERARCHY_COLORS[0],
        defaultView: list?.defaultView ?? "LIST",
      });
    }
  }, [open, list, defaultSpaceId, defaultFolderId, activeSpaces, reset]);

  const selectedSpaceId = useWatch({ control, name: "spaceId" });
  const selectedFolderId = useWatch({ control, name: "folderId" });
  const activeColor = useWatch({ control, name: "color" });
  const activeView = useWatch({ control, name: "defaultView" });

  const spaceFolders = React.useMemo(
    () =>
      folders.filter((f) => f.spaceId === selectedSpaceId && !f.isArchived),
    [folders, selectedSpaceId]
  );

  const onSubmit = async (values: ListFormValues) => {
    const resolvedFolderId =
      values.folderId === "none" ? undefined : values.folderId;

    if (list) {
      await updateList(list.id, {
        name: values.name,
        description: values.description ?? "",
        spaceId: values.spaceId,
        folderId: values.folderId === "none" ? null : values.folderId,
        color: values.color,
        defaultView: values.defaultView as ViewType,
      });
      toast.success(`Updated list "${values.name}"`);
    } else if (activeWorkspaceId && user) {
      const created = await createList(
        {
          workspaceId: activeWorkspaceId,
          spaceId: values.spaceId,
          folderId: resolvedFolderId,
          name: values.name,
          description: values.description ?? "",
          color: values.color,
          defaultView: values.defaultView as ViewType,
        },
        user.id
      );
      toast.success(`Created list "${created.name}"`);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit list" : "Create list"}</DialogTitle>
          <DialogDescription>
            Place a list inside a folder or directly at the space root.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lst-form-name">List name</Label>
            <Input
              id="lst-form-name"
              placeholder="e.g. Sprint 15 Execution"
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lst-form-desc">Description</Label>
            <Input
              id="lst-form-desc"
              placeholder="Optional list scope or notes"
              {...register("description")}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Parent space</Label>
              <Select
                value={selectedSpaceId}
                onValueChange={(v) => {
                  setValue("spaceId", v);
                  setValue("folderId", "none");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select space" />
                </SelectTrigger>
                <SelectContent>
                  {activeSpaces.map((sp) => (
                    <SelectItem key={sp.id} value={sp.id}>
                      {sp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Folder (optional)</Label>
              <Select
                value={selectedFolderId}
                onValueChange={(v) => setValue("folderId", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Space root (no folder)</SelectItem>
                  {spaceFolders.map((fl) => (
                    <SelectItem key={fl.id} value={fl.id}>
                      {fl.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Default view</Label>
              <Select
                value={activeView}
                onValueChange={(v) => setValue("defaultView", v as ViewType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LIST">List</SelectItem>
                  <SelectItem value="BOARD">Board</SelectItem>
                  <SelectItem value="CALENDAR">Calendar</SelectItem>
                  <SelectItem value="TIMELINE">Timeline</SelectItem>
                  <SelectItem value="TABLE">Table</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Color</Label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {HIERARCHY_COLORS.slice(0, 6).map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setValue("color", color)}
                    aria-label={`Select list color ${color}`}
                    className={cn(
                      "size-6 rounded-md border transition-transform",
                      activeColor === color
                        ? "scale-110 border-foreground ring-2 ring-ring/40"
                        : "border-transparent opacity-80 hover:opacity-100"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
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
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? "Saving..."
                : isEdit
                  ? "Save changes"
                  : "Create list"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Delete Confirmation Dialog ---------------- */

export function DeleteHierarchyDialog({
  open,
  onOpenChange,
  entityType,
  entityName,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityType: "workspace" | "space" | "folder" | "list";
  entityName: string;
  onConfirm: (deleteFolderLists: boolean) => Promise<void>;
}) {
  const [deleteFolderLists, setDeleteFolderLists] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) setDeleteFolderLists(false);
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const descriptionMap = {
    workspace:
      "Deleting this workspace removes all spaces, folders, lists, and tasks inside it.",
    space:
      "Deleting this space permanently removes its folders, lists, tasks, and space-level fields.",
    folder:
      "By default, lists inside this folder move safely to the space root.",
    list: "Deleting this list permanently removes all tasks contained in it.",
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-destructive" />
            <span>Delete {entityType}</span>
          </DialogTitle>
          <DialogDescription>
            Confirm deletion of <strong>{entityName}</strong>.{" "}
            {descriptionMap[entityType]}
          </DialogDescription>
        </DialogHeader>

        {entityType === "folder" && (
          <label className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs cursor-pointer">
            <Checkbox
              checked={deleteFolderLists}
              onCheckedChange={(checked) =>
                setDeleteFolderLists(Boolean(checked))
              }
              className="mt-0.5"
            />
            <span>
              <span className="font-medium text-foreground">
                Also delete child lists and tasks
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                Leave unchecked to preserve lists at the parent space root.
              </span>
            </span>
          </label>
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
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                await onConfirm(deleteFolderLists);
                onOpenChange(false);
              } finally {
                setDeleting(false);
              }
            }}
          >
            {deleting ? "Deleting..." : `Delete ${entityType}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
