"use client";

import * as React from "react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ROLE_LABELS, usePermissionCheck } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { CustomPermissionOverrides, Role, WorkspaceMember } from "@/types";
import { PermissionMatrixEditor } from "./permission-matrix-editor";

type InvitableRole = Exclude<Role, "OWNER">;

const INVITABLE_ROLES: readonly InvitableRole[] = [
  "ADMIN",
  "MANAGER",
  "MEMBER",
  "GUEST",
] as const;

export interface MemberAccessDialogProps {
  member: WorkspaceMember | null;
  onOpenChange: (open: boolean) => void;
  canManageMembers: boolean;
  isSelf: boolean;
}

export function MemberAccessDialog({
  member,
  onOpenChange,
  canManageMembers,
  isSelf,
}: MemberAccessDialogProps) {
  if (!member) return null;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <MemberAccessDialogBody
        key={member.id}
        member={member}
        onOpenChange={onOpenChange}
        canManageMembers={canManageMembers}
        isSelf={isSelf}
      />
    </Dialog>
  );
}

function MemberAccessDialogBody({
  member,
  onOpenChange,
  canManageMembers,
  isSelf,
}: {
  member: WorkspaceMember;
  onOpenChange: (open: boolean) => void;
  canManageMembers: boolean;
  isSelf: boolean;
}) {
  const memberTags = useWorkspaceStore((s) => s.memberTags);
  const updateMemberAccess = useWorkspaceStore((s) => s.updateMemberAccess);
  const { role: actorRole, permissions: actorEffectivePermissions } =
    usePermissionCheck();

  const [role, setRole] = React.useState<Role>(member.role);
  const [customTagId, setCustomTagId] = React.useState<string>(
    member.customTagId ?? "__none__"
  );
  const [customPermissions, setCustomPermissions] =
    React.useState<CustomPermissionOverrides>({
      grant: [...(member.customPermissions?.grant ?? [])],
      deny: [...(member.customPermissions?.deny ?? [])],
    });
  const [isSaving, setIsSaving] = React.useState(false);

  const isOwnerTarget = member.role === "OWNER";
  const canEditRoleAndPerms = canManageMembers && !isOwnerTarget && !isSelf;
  const canEditTagOnly = canManageMembers;
  const memberName = member.user?.name ?? "Workspace Member";

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    setCustomPermissions({ grant: [], deny: [] });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTagOnly) return;

    setIsSaving(true);
    try {
      const nextTagId = customTagId === "__none__" ? null : customTagId;
      await updateMemberAccess(member.id, {
        ...(canEditRoleAndPerms ? { role, customPermissions } : {}),
        customTagId: nextTagId,
      });
      toast.success(`Updated access settings for ${memberName}`);
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to update member access settings."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>
          {canManageMembers
            ? `Access & tag: ${memberName}`
            : `Effective permissions: ${memberName}`}
        </DialogTitle>
        <DialogDescription>
          {isOwnerTarget
            ? "Workspace Owners retain full immutable access. Only their organizational custom tag can be updated."
            : isSelf
              ? "You can view your effective permissions and update your tag, but cannot escalate your own role or overrides."
              : "Adjust predefined role, custom tag label, and per-member permission grants or restrictions."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Predefined role</Label>
            {canEditRoleAndPerms ? (
              <Select
                value={role}
                onValueChange={(val) => handleRoleChange(val as Role)}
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
            ) : (
              <div className="flex h-9 items-center rounded-md border border-border bg-muted/30 px-3">
                <Badge variant="outline" className="font-mono text-xs">
                  {ROLE_LABELS[member.role]}
                </Badge>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Custom tag</Label>
            {canEditTagOnly ? (
              <Select value={customTagId} onValueChange={setCustomTagId}>
                <SelectTrigger>
                  <SelectValue placeholder="No custom tag" />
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
            ) : (
              <div className="flex h-9 items-center rounded-md border border-border bg-muted/30 px-3 text-xs text-muted-foreground">
                {member.customTag ? member.customTag.name : "No custom tag"}
              </div>
            )}
          </div>
        </div>

        <PermissionMatrixEditor
          targetRole={role}
          value={customPermissions}
          onChange={canEditRoleAndPerms ? setCustomPermissions : undefined}
          actorEffectivePermissions={actorEffectivePermissions}
          actorIsOwner={actorRole === "OWNER"}
          readOnly={!canEditRoleAndPerms}
        />

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {canManageMembers && (
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : "Save changes"}
            </Button>
          )}
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
