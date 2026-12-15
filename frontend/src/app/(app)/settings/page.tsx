"use client";

import * as React from "react";
import {
  ArrowRightLeft,
  Check,
  Crown,
  Lock,
  Settings as SettingsIcon,
  Shield,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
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
import {
  ALL_ROLES,
  can as canRole,
  PermissionGuard,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  usePermissionCheck,
} from "@/features/permissions";
import { HIERARCHY_COLORS } from "@/features/spaces/components/hierarchy-dialogs";
import { AutomationActivityPanel } from "@/features/settings/components/automation-activity-panel";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Permission } from "@/types";

const KEY_PERMISSIONS: readonly { key: Permission; label: string }[] = [
  { key: "workspace:manage", label: "Manage workspace settings" },
  { key: "workspace:delete", label: "Delete workspace" },
  { key: "member:invite", label: "Invite members" },
  { key: "space:create", label: "Create spaces" },
  { key: "list:create", label: "Create lists & folders" },
  { key: "task:create", label: "Create tasks" },
  { key: "task:update", label: "Edit tasks & statuses" },
  { key: "task:delete", label: "Delete tasks" },
  { key: "dashboard:create", label: "Create dashboards" },
  { key: "time:view_all", label: "View team time logs" },
];

export default function SettingsPage() {
  const user = useAuthStore((state) => state.user);
  const { role, permissions, can } = usePermissionCheck();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const members = useWorkspaceStore((state) => state.members);
  const updateWorkspace = useWorkspaceStore((state) => state.updateWorkspace);
  const transferOwnership = useWorkspaceStore(
    (state) => state.transferOwnership
  );

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId),
    [workspaces, activeWorkspaceId]
  );

  const canManageWorkspace =
    can("settings:manage") || can("workspace:manage");
  const isOwner = role === "OWNER";

  const [wsDraft, setWsDraft] = React.useState<{
    workspaceId: string;
    name: string;
    description: string;
    logoColor: string;
  } | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const [selectedOwnerId, setSelectedOwnerId] = React.useState("");
  const [transferConfirmOpen, setTransferConfirmOpen] = React.useState(false);
  const [isTransferring, setIsTransferring] = React.useState(false);

  const wsName =
    wsDraft && wsDraft.workspaceId === activeWorkspaceId
      ? wsDraft.name
      : (activeWorkspace?.name ?? "");
  const wsDescription =
    wsDraft && wsDraft.workspaceId === activeWorkspaceId
      ? wsDraft.description
      : (activeWorkspace?.description ?? "");
  const wsLogoColor =
    wsDraft && wsDraft.workspaceId === activeWorkspaceId
      ? wsDraft.logoColor
      : (activeWorkspace?.logoColor || HIERARCHY_COLORS[0]);

  const updateDraft = (
    patch: Partial<{ name: string; description: string; logoColor: string }>
  ) => {
    if (!activeWorkspaceId) return;
    setWsDraft({
      workspaceId: activeWorkspaceId,
      name: patch.name ?? wsName,
      description: patch.description ?? wsDescription,
      logoColor: patch.logoColor ?? wsLogoColor,
    });
  };

  const transferCandidates = React.useMemo(
    () =>
      members.filter(
        (m) =>
          m.inviteStatus === "ACTIVE" &&
          m.role !== "OWNER" &&
          m.userId !== user?.id
      ),
    [members, user?.id]
  );

  const targetOwnerId = React.useMemo(() => {
    if (
      selectedOwnerId &&
      transferCandidates.some((m) => m.userId === selectedOwnerId)
    ) {
      return selectedOwnerId;
    }
    return transferCandidates[0]?.userId ?? "";
  }, [selectedOwnerId, transferCandidates]);

  const selectedCandidate = React.useMemo(
    () => transferCandidates.find((m) => m.userId === targetOwnerId),
    [transferCandidates, targetOwnerId]
  );

  const handleSaveChanges = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeWorkspaceId || !canManageWorkspace) return;
    const trimmedName = wsName.trim();
    if (trimmedName.length < 2) {
      toast.error("Workspace name must be at least 2 characters.");
      return;
    }

    setIsSaving(true);
    try {
      await updateWorkspace(activeWorkspaceId, {
        name: trimmedName,
        description: wsDescription.trim(),
        logoColor: wsLogoColor,
      });
      setWsDraft(null);
      toast.success("Workspace settings updated");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to save workspace settings."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmTransferOwnership = async () => {
    if (!activeWorkspaceId || !targetOwnerId || !isOwner) return;
    setIsTransferring(true);
    try {
      await transferOwnership(targetOwnerId, activeWorkspaceId);
      const targetName = selectedCandidate?.user?.name ?? "selected member";
      toast.success(`Transferred workspace ownership to ${targetName}`);
      setTransferConfirmOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to transfer workspace ownership."
      );
    } finally {
      setIsTransferring(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Workspace profile, ownership controls, active role capabilities, and RBAC permission matrix."
        icon={SettingsIcon}
        badge="RBAC & Config"
        actions={
          <PermissionGuard permission="settings:manage" mode="hide">
            <Button
              type="button"
              size="sm"
              disabled={!activeWorkspaceId || isSaving}
              onClick={() => void handleSaveChanges()}
            >
              {isSaving ? "Saving..." : "Save changes"}
            </Button>
          </PermissionGuard>
        }
      />

      {/* Workspace Profile & Active Role Summary */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleSaveChanges}
          className="rounded-xl border border-border bg-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Workspace profile
            </h2>
            {activeWorkspace && (
              <Badge variant="secondary" className="font-mono text-[10.5px]">
                {activeWorkspace.plan}
              </Badge>
            )}
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ws-settings-name" className="text-xs">
                Workspace name
              </Label>
              <Input
                id="ws-settings-name"
                value={wsName}
                onChange={(e) => updateDraft({ name: e.target.value })}
                disabled={!canManageWorkspace || isSaving}
                placeholder="Workspace name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-settings-desc" className="text-xs">
                Description
              </Label>
              <Input
                id="ws-settings-desc"
                value={wsDescription}
                onChange={(e) => updateDraft({ description: e.target.value })}
                disabled={!canManageWorkspace || isSaving}
                placeholder="Describe this workspace's focus"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Accent color</Label>
              <div className="flex flex-wrap gap-2 pt-0.5">
                {HIERARCHY_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    disabled={!canManageWorkspace || isSaving}
                    onClick={() => updateDraft({ logoColor: color })}
                    aria-label={`Select workspace color ${color}`}
                    className={cn(
                      "size-6 rounded-md border transition-transform",
                      wsLogoColor === color
                        ? "scale-110 border-foreground ring-2 ring-ring/40"
                        : "border-transparent opacity-80 hover:opacity-100",
                      !canManageWorkspace && "cursor-not-allowed opacity-50"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Slug</dt>
              <dd className="mt-0.5 font-mono text-foreground">
                /{activeWorkspace?.slug ?? "workspace"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Members</dt>
              <dd className="mt-0.5 font-mono text-foreground">
                {activeWorkspace?.memberCount ?? members.length}
              </dd>
            </div>
          </dl>
        </form>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                {role ? ROLE_LABELS[role] : "Workspace Member"}
              </h2>
              <Badge className="font-mono text-[10.5px]">
                {role ?? "MEMBER"}
              </Badge>
            </div>
            <p className="text-[13px] text-muted-foreground">
              {role ? ROLE_DESCRIPTIONS[role] : "Standard workspace access."}
            </p>
            <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
              <Shield className="size-3.5 text-primary" />
              <span>
                <strong className="font-semibold text-foreground">
                  {permissions.length}
                </strong>{" "}
                enabled capabilities in this workspace
              </span>
            </div>
          </div>

          {/* Transfer Ownership Card (strictly OWNER only) */}
          {isOwner && (
            <div className="rounded-xl border border-amber-500/35 bg-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="size-4 text-amber-500" />
                  <h2 className="font-heading text-sm font-semibold text-foreground">
                    Transfer ownership
                  </h2>
                </div>
                <Badge
                  variant="outline"
                  className="border-amber-500/40 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                >
                  OWNER ONLY
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Promote another active workspace member to Workspace Owner. Your
                role will become Admin immediately after transfer.
              </p>

              {transferCandidates.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
                  Invite and onboard at least one additional active member
                  before transferring ownership.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <Select
                    value={targetOwnerId}
                    onValueChange={setSelectedOwnerId}
                  >
                    <SelectTrigger className="flex-1 text-xs">
                      <SelectValue placeholder="Select new owner..." />
                    </SelectTrigger>
                    <SelectContent>
                      {transferCandidates.map((m) => (
                        <SelectItem key={m.userId} value={m.userId}>
                          {m.user?.name ?? "Workspace Member"} (
                          {ROLE_LABELS[m.role]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!targetOwnerId || isTransferring}
                    onClick={() => setTransferConfirmOpen(true)}
                  >
                    <ArrowRightLeft className="size-3.5" />
                    <span>Transfer ownership</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RBAC Matrix Preview */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            RBAC permission matrix
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Overview of capabilities granted across each workspace role.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Capability</th>
                {ALL_ROLES.map((r) => (
                  <th
                    key={r}
                    className={cn(
                      "px-3 py-2.5 text-center font-mono font-medium",
                      r === role && "text-primary"
                    )}
                  >
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {KEY_PERMISSIONS.map((perm) => (
                <tr key={perm.key} className="hover:bg-muted/30">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-foreground">
                      {perm.label}
                    </div>
                    <div className="font-mono text-[10.5px] text-muted-foreground">
                      {perm.key}
                    </div>
                  </td>
                  {ALL_ROLES.map((r) => {
                    const allowed = canRole(r, perm.key);
                    return (
                      <td key={r} className="px-3 py-2.5 text-center">
                        {allowed ? (
                          <Check className="mx-auto size-4 text-emerald-500" />
                        ) : (
                          <Lock className="mx-auto size-3.5 text-muted-foreground/40" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Read-only Backend Workflow Automation Audit (authorized admins only) */}
      {activeWorkspaceId && (
        <PermissionGuard permission="workspace:manage" mode="hide">
          <AutomationActivityPanel workspaceId={activeWorkspaceId} />
        </PermissionGuard>
      )}

      {/* Transfer Ownership Confirmation Dialog */}
      <Dialog open={transferConfirmOpen} onOpenChange={setTransferConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm ownership transfer</DialogTitle>
            <DialogDescription>
              {selectedCandidate
                ? `Transfer ownership of "${activeWorkspace?.name ?? "this workspace"}" to ${selectedCandidate.user?.name ?? "the selected member"}? You will be downgraded to Admin.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTransferConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isTransferring}
              onClick={handleConfirmTransferOwnership}
            >
              {isTransferring ? "Transferring..." : "Confirm transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
