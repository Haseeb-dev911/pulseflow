"use client";

import * as React from "react";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import { toast } from "sonner";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { usePermission } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";

const WORKSPACE_COLORS = [
  "#6366F1",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
] as const;

export interface WorkspaceSwitcherProps {
  collapsed?: boolean;
}

export function WorkspaceSwitcher({
  collapsed = false,
}: WorkspaceSwitcherProps) {
  const user = useAuthStore((state) => state.user);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const switchWorkspace = useWorkspaceStore((state) => state.switchWorkspace);
  const createWorkspace = useWorkspaceStore((state) => state.createWorkspace);

  const canManageWorkspace = usePermission("workspace:manage");

  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [logoColor, setLogoColor] = React.useState<string>(WORKSPACE_COLORS[0]);
  const [submitting, setSubmitting] = React.useState(false);

  const activeWorkspace = React.useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ??
      workspaces[0] ??
      null,
    [workspaces, activeWorkspaceId]
  );

  const handleSwitch = async (workspaceId: string, workspaceName: string) => {
    if (workspaceId === activeWorkspaceId) return;
    await switchWorkspace(workspaceId);
    toast.success(`Switched to ${workspaceName}`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !user) return;
    setSubmitting(true);
    try {
      const created = await createWorkspace(
        {
          name: name.trim(),
          description: description.trim() || undefined,
          logoColor,
          plan: "PRO",
        },
        user.id
      );
      toast.success(`Created workspace "${created.name}"`);
      setName("");
      setDescription("");
      setCreateOpen(false);
    } catch {
      toast.error("Could not create workspace.");
    } finally {
      setSubmitting(false);
    }
  };

  const triggerButton = (
    <Button
      type="button"
      variant="outline"
      className={cn(
        "h-10 w-full justify-between border-border bg-card/90 px-2.5 shadow-2xs hover:bg-muted/60",
        collapsed && "size-9 justify-center px-0"
      )}
      aria-label="Switch workspace"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white"
          style={{
            backgroundColor: activeWorkspace?.logoColor ?? "#6366F1",
          }}
        >
          {activeWorkspace?.logoInitials ?? "PF"}
        </span>
        {!collapsed && (
          <span className="flex min-w-0 flex-col text-left leading-tight">
            <span className="truncate text-[13px] font-medium text-foreground">
              {activeWorkspace?.name ?? "Loading workspace..."}
            </span>
            {activeWorkspace && (
              <span className="truncate text-[11px] text-muted-foreground">
                {activeWorkspace.plan} plan · {activeWorkspace.memberCount} members
              </span>
            )}
          </span>
        )}
      </span>
      {!collapsed && (
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      )}
    </Button>
  );

  return (
    <>
      <DropdownMenu>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">
              {activeWorkspace?.name ?? "Switch workspace"}
            </TooltipContent>
          </Tooltip>
        ) : (
          <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
        )}

        <DropdownMenuContent
          align="start"
          side={collapsed ? "right" : "bottom"}
          className="w-64"
        >
          <DropdownMenuLabel className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Building2 className="size-3.5" />
            <span>Workspaces</span>
          </DropdownMenuLabel>

          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspace?.id;
            return (
              <DropdownMenuItem
                key={ws.id}
                onClick={() => handleSwitch(ws.id, ws.name)}
                className="flex items-center justify-between gap-2 py-2 cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold text-white"
                    style={{ backgroundColor: ws.logoColor }}
                  >
                    {ws.logoInitials}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-foreground">
                      {ws.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>{ws.memberCount} members</span>
                      <Badge
                        variant="outline"
                        className="h-4 px-1 font-mono text-[9.5px]"
                      >
                        {ws.plan}
                      </Badge>
                    </div>
                  </div>
                </div>
                {isActive && <Check className="size-3.5 shrink-0 text-primary" />}
              </DropdownMenuItem>
            );
          })}

          {canManageWorkspace && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setCreateOpen(true)}
                className="flex items-center gap-2 text-xs font-medium text-primary cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Create workspace</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>
              Set up a separate workspace with its own spaces, lists, and statuses.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-ws-name">Workspace name</Label>
              <Input
                id="new-ws-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Platform Delivery"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-ws-desc">Description</Label>
              <Input
                id="new-ws-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional summary of this workspace"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Accent color</Label>
              <div className="flex items-center gap-2">
                {WORKSPACE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setLogoColor(color)}
                    aria-label={`Select color ${color}`}
                    className={cn(
                      "size-6 rounded-md border transition-transform",
                      logoColor === color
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
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || submitting}>
                {submitting ? "Creating..." : "Create workspace"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
