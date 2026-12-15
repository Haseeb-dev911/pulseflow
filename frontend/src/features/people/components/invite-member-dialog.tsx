"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, Shield } from "lucide-react";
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
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  usePermissionCheck,
} from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { CustomPermissionOverrides, Role } from "@/types";
import { PermissionMatrixEditor } from "./permission-matrix-editor";

type InvitableRole = Exclude<Role, "OWNER">;

const INVITABLE_ROLES: readonly InvitableRole[] = [
  "ADMIN",
  "MANAGER",
  "MEMBER",
  "GUEST",
] as const;

export interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InviteMemberDialog({
  open,
  onOpenChange,
}: InviteMemberDialogProps) {
  const teams = useWorkspaceStore((s) => s.teams);
  const memberTags = useWorkspaceStore((s) => s.memberTags);
  const inviteMember = useWorkspaceStore((s) => s.inviteMember);
  const fetchWorkspaceInvitations = useWorkspaceStore(
    (s) => s.fetchWorkspaceInvitations
  );
  const { role: actorRole, permissions: actorEffectivePermissions } =
    usePermissionCheck();

  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<InvitableRole>("MEMBER");
  const [customTagId, setCustomTagId] = React.useState<string>("__none__");
  const [teamIds, setTeamIds] = React.useState<string[]>([]);
  const [showPermissions, setShowPermissions] = React.useState(false);
  const [customPermissions, setCustomPermissions] =
    React.useState<CustomPermissionOverrides>({ grant: [], deny: [] });
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const resetForm = () => {
    setEmail("");
    setRole("MEMBER");
    setCustomTagId("__none__");
    setTeamIds([]);
    setShowPermissions(false);
    setCustomPermissions({ grant: [], deny: [] });
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleRoleSelect = (nextRole: InvitableRole) => {
    setRole(nextRole);
    // Reset overrides cleanly when switching base role so stale role diffs aren't carried over
    setCustomPermissions({ grant: [], deny: [] });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      await inviteMember({
        email: trimmedEmail,
        role,
        teamIds,
        customTagId: customTagId === "__none__" ? null : customTagId,
        customPermissions,
      });
      await fetchWorkspaceInvitations().catch(() => undefined);
      toast.success(`Invitation sent to ${trimmedEmail}`);
      resetForm();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to send invitation."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const overrideCount =
    customPermissions.grant.length + customPermissions.deny.length;

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Invite workspace member</DialogTitle>
          <DialogDescription>
            Choose a predefined RBAC role, an optional custom tag, and any
            permission grants or restrictions for this invitee.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">Email address</Label>
            <Input
              id="invite-email"
              type="email"
              placeholder="colleague@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Predefined role</Label>
              <Select
                value={role}
                onValueChange={(val) => handleRoleSelect(val as InvitableRole)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INVITABLE_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {ROLE_DESCRIPTIONS[role]}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Custom tag (optional)</Label>
              <Select value={customTagId} onValueChange={setCustomTagId}>
                <SelectTrigger>
                  <SelectValue placeholder="No tag selected" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No custom tag</SelectItem>
                  {memberTags.map((tag) => (
                    <SelectItem key={tag.id} value={tag.id}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span>{tag.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Labels specialty only; does not change permissions.
              </p>
            </div>
          </div>

          {teams.length > 0 && (
            <div className="space-y-2">
              <Label>Assign to teams (optional)</Label>
              <div className="max-h-36 space-y-2 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
                {teams.map((team) => {
                  const checked = teamIds.includes(team.id);
                  return (
                    <label
                      key={team.id}
                      className="flex cursor-pointer items-center gap-2.5 text-xs"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(next) => {
                          setTeamIds((prev) =>
                            next
                              ? [...prev, team.id]
                              : prev.filter((id) => id !== team.id)
                          );
                        }}
                      />
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: team.color }}
                      />
                      <span className="font-medium text-foreground">
                        {team.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-border bg-muted/15">
            <button
              type="button"
              onClick={() => setShowPermissions((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium text-foreground hover:bg-muted/30"
            >
              <span className="inline-flex items-center gap-2">
                <Shield className="size-3.5 text-primary" />
                <span>
                  Customize permissions{" "}
                  {overrideCount > 0 ? `(${overrideCount} overrides)` : "(optional)"}
                </span>
              </span>
              {showPermissions ? (
                <ChevronDown className="size-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="size-4 text-muted-foreground" />
              )}
            </button>

            {showPermissions && (
              <div className="border-t border-border p-3">
                <PermissionMatrixEditor
                  targetRole={role}
                  value={customPermissions}
                  onChange={setCustomPermissions}
                  actorEffectivePermissions={actorEffectivePermissions}
                  actorIsOwner={actorRole === "OWNER"}
                />
              </div>
            )}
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
              {isSubmitting ? "Sending..." : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
