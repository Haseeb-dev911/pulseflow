"use client";

import * as React from "react";
import { Check, Lock, Settings as SettingsIcon, Shield } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ALL_ROLES,
  can,
  PermissionGuard,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  usePermissionCheck,
} from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Permission } from "@/types";
import { cn } from "@/lib/utils";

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
  const { role, permissions } = usePermissionCheck();
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId),
    [workspaces, activeWorkspaceId]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Workspace metadata, active role capabilities, and RBAC permission matrix preview."
        icon={SettingsIcon}
        badge="Module 19 · RBAC & Config"
        actions={
          <PermissionGuard
            permission="settings:manage"
            mode="disable"
            disabledTooltip="Only Owners and Admins can save workspace settings"
          >
            <Button
              size="sm"
              onClick={() =>
                toast.success("Workspace settings preferences synced (mock)")
              }
            >
              Save changes
            </Button>
          </PermissionGuard>
        }
      />

      {/* Active Workspace Summary */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            Workspace profile
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Name</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {activeWorkspace?.name ?? "PulseFlow Studio"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Slug</dt>
              <dd className="mt-0.5 font-mono text-foreground">
                /{activeWorkspace?.slug ?? "pulseflow-studio"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Plan tier</dt>
              <dd className="mt-0.5">
                <Badge variant="secondary" className="font-mono text-[10.5px]">
                  {activeWorkspace?.plan ?? "PRO"}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Members</dt>
              <dd className="mt-0.5 font-mono text-foreground">
                {activeWorkspace?.memberCount ?? 0}
              </dd>
            </div>
          </dl>
        </div>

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
      </div>

      {/* RBAC Matrix Preview */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            RBAC permission matrix
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Switch roles in the profile menu to verify navigation filtering and action guards live.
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
                    const allowed = can(r, perm.key);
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
    </div>
  );
}
