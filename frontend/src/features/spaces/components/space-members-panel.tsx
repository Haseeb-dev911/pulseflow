"use client";

import * as React from "react";
import { Globe, Lock, UserMinus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getDevUsers } from "@/features/auth/services/auth-service";
import { ROLE_LABELS, usePermission } from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Space } from "@/types";

export interface SpaceMembersPanelProps {
  space: Space;
}

export function SpaceMembersPanel({ space }: SpaceMembersPanelProps) {
  const members = useWorkspaceStore((state) => state.members);
  const updateSpace = useWorkspaceStore((state) => state.updateSpace);
  const addSpaceMember = useWorkspaceStore((state) => state.addSpaceMember);
  const removeSpaceMember = useWorkspaceStore((state) => state.removeSpaceMember);

  const canUpdateSpace = usePermission("space:update");
  const devUsers = React.useMemo(() => getDevUsers(), []);
  const [selectedUserId, setSelectedUserId] = React.useState<string>("");

  const spaceMembers = React.useMemo(() => {
    return space.memberIds
      .map((userId) => {
        const membership = members.find((m) => m.userId === userId);
        const profile = devUsers.find((u) => u.id === userId);
        if (!profile) return null;
        return { profile, membership };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [space.memberIds, members, devUsers]);

  const availableWorkspaceUsers = React.useMemo(() => {
    return members
      .filter((m) => !space.memberIds.includes(m.userId))
      .map((m) => ({
        membership: m,
        profile: devUsers.find((u) => u.id === m.userId),
      }))
      .filter(
        (
          item
        ): item is {
          membership: (typeof members)[number];
          profile: NonNullable<(typeof devUsers)[number]>;
        } => Boolean(item.profile)
      );
  }, [members, space.memberIds, devUsers]);

  const handleTogglePrivacy = async (isPrivate: boolean) => {
    if (!canUpdateSpace) return;
    await updateSpace(space.id, { isPrivate });
    toast.success(
      isPrivate
        ? `"${space.name}" is now private to invited members`
        : `"${space.name}" is now shared with the workspace`
    );
  };

  const handleAddMember = async () => {
    if (!canUpdateSpace || !selectedUserId) return;
    await addSpaceMember(space.id, selectedUserId);
    const added = devUsers.find((u) => u.id === selectedUserId);
    setSelectedUserId("");
    toast.success(
      `Added ${added?.name ?? "member"} to "${space.name}"`
    );
  };

  const handleRemoveMember = async (userId: string, name: string) => {
    if (!canUpdateSpace) return;
    if (space.memberIds.length <= 1) {
      toast.error("A space must keep at least one member.");
      return;
    }
    await removeSpaceMember(space.id, userId);
    toast.success(`Removed ${name} from "${space.name}"`);
  };

  return (
    <div className="space-y-5">
      {/* Privacy Mode Selector */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Space visibility
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Control whether every workspace member can browse this space or only selected members.
            </p>
          </div>
          <Badge variant={space.isPrivate ? "secondary" : "outline"} className="gap-1.5">
            {space.isPrivate ? (
              <>
                <Lock className="size-3" />
                <span>Private</span>
              </>
            ) : (
              <>
                <Globe className="size-3" />
                <span>Public to workspace</span>
              </>
            )}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!canUpdateSpace}
            onClick={() => handleTogglePrivacy(false)}
            className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
              !space.isPrivate
                ? "border-primary bg-accent/40"
                : "border-border hover:bg-muted/50"
            } ${!canUpdateSpace ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
          >
            <Globe className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <div className="text-xs font-semibold text-foreground">
                Public space
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                Visible in the sidebar to all active members of this workspace.
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={!canUpdateSpace}
            onClick={() => handleTogglePrivacy(true)}
            className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
              space.isPrivate
                ? "border-primary bg-accent/40"
                : "border-border hover:bg-muted/50"
            } ${!canUpdateSpace ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
          >
            <Lock className="mt-0.5 size-4 shrink-0 text-amber-500" />
            <div>
              <div className="text-xs font-semibold text-foreground">
                Private space
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                Hidden from non-members (except workspace owners and admins).
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Space Members List */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">
              Space members ({spaceMembers.length})
            </h3>
          </div>

          {canUpdateSpace && availableWorkspaceUsers.length > 0 && (
            <div className="flex items-center gap-2">
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className="h-8 w-48 text-xs">
                  <SelectValue placeholder="Add workspace member..." />
                </SelectTrigger>
                <SelectContent>
                  {availableWorkspaceUsers.map(({ profile, membership }) => (
                    <SelectItem key={profile.id} value={profile.id}>
                      {profile.name} ({membership.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                disabled={!selectedUserId}
                onClick={handleAddMember}
              >
                <UserPlus className="size-3.5" />
                <span>Add</span>
              </Button>
            </div>
          )}
        </div>

        <div className="divide-y divide-border">
          {spaceMembers.map(({ profile, membership }) => {
            const roleLabel = membership
              ? ROLE_LABELS[membership.role]
              : ROLE_LABELS[profile.role];
            const isCreator = space.createdById === profile.id;

            return (
              <div
                key={profile.id}
                className="flex items-center justify-between gap-3 px-5 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="size-8 shrink-0">
                    <AvatarFallback
                      className="text-xs font-semibold text-white"
                      style={{ backgroundColor: profile.avatarColor }}
                    >
                      {profile.initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {profile.name}
                      </span>
                      {isCreator && (
                        <Badge variant="secondary" className="text-[10px]">
                          Creator
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {profile.email} · {roleLabel}
                    </p>
                  </div>
                </div>

                {canUpdateSpace && !isCreator && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      handleRemoveMember(profile.id, profile.name)
                    }
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <UserMinus className="size-3.5" />
                    <span>Remove</span>
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
