"use client";

import * as React from "react";
import {
  Crown,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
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
import {
  PermissionGuard,
  ROLE_LABELS,
  usePermission,
} from "@/features/permissions";
import { HIERARCHY_COLORS } from "@/features/spaces/components/hierarchy-dialogs";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import { cn } from "@/lib/utils";
import type { Role, Team, WorkspaceMember } from "@/types";
import type { UserSummary, WorkspaceInvitation } from "@/types/workspace";

type InvitableRole = Exclude<Role, "OWNER">;

const INVITABLE_ROLES: readonly InvitableRole[] = [
  "ADMIN",
  "MANAGER",
  "MEMBER",
  "GUEST",
] as const;

function resolveMemberUser(member: WorkspaceMember): UserSummary {
  return (
    member.user ?? {
      id: member.userId,
      name: "Workspace Member",
      email: "",
      title: "Member",
      avatarColor: "#6366F1",
      initials: "WM",
      status: "ACTIVE",
    }
  );
}

export default function PeoplePage() {
  const currentUser = useAuthStore((state) => state.user);
  const canViewMembers = usePermission("member:view");
  const canInviteMembers = usePermission("member:invite");
  const canManageMembers = usePermission("member:manage");
  const canManageTeams = usePermission("team:manage");

  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const members = useWorkspaceStore((state) => state.members);
  const teams = useWorkspaceStore((state) => state.teams);
  const workspaceInvitations = useWorkspaceStore(
    (state) => state.workspaceInvitations
  );

  const fetchWorkspaceInvitations = useWorkspaceStore(
    (state) => state.fetchWorkspaceInvitations
  );
  const inviteMember = useWorkspaceStore((state) => state.inviteMember);
  const resendInvitation = useWorkspaceStore((state) => state.resendInvitation);
  const revokeInvitation = useWorkspaceStore((state) => state.revokeInvitation);
  const updateMemberRole = useWorkspaceStore((state) => state.updateMemberRole);
  const removeMember = useWorkspaceStore((state) => state.removeMember);
  const createTeam = useWorkspaceStore((state) => state.createTeam);
  const updateTeam = useWorkspaceStore((state) => state.updateTeam);
  const deleteTeam = useWorkspaceStore((state) => state.deleteTeam);

  // Invite modal state
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<InvitableRole>("MEMBER");
  const [inviteTeamIds, setInviteTeamIds] = React.useState<string[]>([]);
  const [isInviting, setIsInviting] = React.useState(false);

  // Invitation row action state
  const [busyInvitationId, setBusyInvitationId] = React.useState<string | null>(
    null
  );

  // Member role/remove state
  const [updatingMemberId, setUpdatingMemberId] = React.useState<string | null>(
    null
  );
  const [removeTarget, setRemoveTarget] =
    React.useState<WorkspaceMember | null>(null);
  const [isRemovingMember, setIsRemovingMember] = React.useState(false);

  // Team create/edit/delete state
  const [teamModalOpen, setTeamModalOpen] = React.useState(false);
  const [editingTeam, setEditingTeam] = React.useState<Team | null>(null);
  const [teamName, setTeamName] = React.useState("");
  const [teamDescription, setTeamDescription] = React.useState("");
  const [teamColor, setTeamColor] = React.useState<string>(HIERARCHY_COLORS[0]);
  const [teamLeadId, setTeamLeadId] = React.useState<string>("");
  const [teamMemberIds, setTeamMemberIds] = React.useState<string[]>([]);
  const [isSavingTeam, setIsSavingTeam] = React.useState(false);
  const [deleteTeamTarget, setDeleteTeamTarget] = React.useState<Team | null>(
    null
  );
  const [isDeletingTeam, setIsDeletingTeam] = React.useState(false);

  React.useEffect(() => {
    if (!canInviteMembers || !activeWorkspaceId) return;
    void fetchWorkspaceInvitations(activeWorkspaceId).catch(() => undefined);
  }, [canInviteMembers, activeWorkspaceId, fetchWorkspaceInvitations]);

  const pendingWorkspaceInvitations = React.useMemo(
    () => workspaceInvitations.filter((inv) => inv.status === "PENDING"),
    [workspaceInvitations]
  );

  const openInviteModal = () => {
    setInviteEmail("");
    setInviteRole("MEMBER");
    setInviteTeamIds([]);
    setInviteOpen(true);
  };

  const handleSubmitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setIsInviting(true);
    try {
      await inviteMember({
        email: trimmedEmail,
        role: inviteRole,
        teamIds: inviteTeamIds,
      });
      await fetchWorkspaceInvitations().catch(() => undefined);
      toast.success(`Invitation sent to ${trimmedEmail}`);
      setInviteOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to send invitation."
      );
    } finally {
      setIsInviting(false);
    }
  };

  const handleResendInvitation = async (inv: WorkspaceInvitation) => {
    setBusyInvitationId(inv.id);
    try {
      await resendInvitation(inv.id);
      toast.success(`Resent invitation to ${inv.email}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to resend invitation."
      );
    } finally {
      setBusyInvitationId(null);
    }
  };

  const handleRevokeInvitation = async (inv: WorkspaceInvitation) => {
    setBusyInvitationId(inv.id);
    try {
      await revokeInvitation(inv.id);
      toast.success(`Revoked invitation for ${inv.email}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to revoke invitation."
      );
    } finally {
      setBusyInvitationId(null);
    }
  };

  const handleRoleChange = async (member: WorkspaceMember, nextRole: Role) => {
    if (member.role === "OWNER" || nextRole === "OWNER") return;
    if (member.role === nextRole) return;
    setUpdatingMemberId(member.id);
    try {
      await updateMemberRole(member.id, nextRole);
      const profile = resolveMemberUser(member);
      toast.success(
        `Updated ${profile.name}'s role to ${ROLE_LABELS[nextRole]}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update member role."
      );
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!removeTarget) return;
    setIsRemovingMember(true);
    try {
      const profile = resolveMemberUser(removeTarget);
      await removeMember(removeTarget.id);
      toast.success(`Removed ${profile.name} from workspace`);
      setRemoveTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove member."
      );
    } finally {
      setIsRemovingMember(false);
    }
  };

  const openTeamModal = (team: Team | null) => {
    setEditingTeam(team);
    if (team) {
      setTeamName(team.name);
      setTeamDescription(team.description);
      setTeamColor(team.color || HIERARCHY_COLORS[0]);
      setTeamLeadId(team.leadId);
      setTeamMemberIds(
        Array.from(new Set([...team.memberIds, team.leadId])).filter(Boolean)
      );
    } else {
      const defaultLead =
        members.find((m) => m.userId === currentUser?.id)?.userId ??
        members[0]?.userId ??
        "";
      setTeamName("");
      setTeamDescription("");
      setTeamColor(HIERARCHY_COLORS[0]);
      setTeamLeadId(defaultLead);
      setTeamMemberIds(defaultLead ? [defaultLead] : []);
    }
    setTeamModalOpen(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = teamName.trim();
    if (trimmedName.length < 2) {
      toast.error("Team name must be at least 2 characters.");
      return;
    }
    if (!teamLeadId) {
      toast.error("Please select a team lead.");
      return;
    }

    const finalMemberIds = Array.from(
      new Set([...teamMemberIds, teamLeadId])
    ).filter(Boolean);

    setIsSavingTeam(true);
    try {
      if (editingTeam) {
        await updateTeam(editingTeam.id, {
          name: trimmedName,
          description: teamDescription.trim(),
          color: teamColor,
          leadId: teamLeadId,
          memberIds: finalMemberIds,
        });
        toast.success(`Updated team "${trimmedName}"`);
      } else {
        await createTeam({
          name: trimmedName,
          description: teamDescription.trim(),
          color: teamColor,
          leadId: teamLeadId,
          memberIds: finalMemberIds,
        });
        toast.success(`Created team "${trimmedName}"`);
      }
      setTeamModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save team.");
    } finally {
      setIsSavingTeam(false);
    }
  };

  const handleConfirmDeleteTeam = async () => {
    if (!deleteTeamTarget) return;
    setIsDeletingTeam(true);
    try {
      await deleteTeam(deleteTeamTarget.id);
      toast.success(`Deleted team "${deleteTeamTarget.name}"`);
      setDeleteTeamTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete team."
      );
    } finally {
      setIsDeletingTeam(false);
    }
  };

  if (!canViewMembers) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="People"
          description="Workspace directory, team groupings, and role assignments."
          icon={Users}
          badge="Directory"
        />
        <EmptyState
          icon={Users}
          title="Member directory requires Member access or higher"
          description="Guest accounts cannot browse the full workspace roster."
          actionLabel="Return to Home"
          actionHref="/home"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="People"
        description="Manage workspace members, pending invitations, teams, and RBAC roles."
        icon={Users}
        badge="Directory & Teams"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PermissionGuard permission="team:manage" mode="hide">
              <Button
                variant="outline"
                size="sm"
                onClick={() => openTeamModal(null)}
              >
                <Plus className="size-3.5" />
                <span>New team</span>
              </Button>
            </PermissionGuard>

            <PermissionGuard permission="member:invite" mode="hide">
              <Button size="sm" onClick={openInviteModal}>
                <UserPlus className="size-3.5" />
                <span>Invite member</span>
              </Button>
            </PermissionGuard>
          </div>
        }
      />

      {/* Teams Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            Teams ({teams.length})
          </h2>
        </div>

        {teams.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
            No teams created yet. Group members into functional teams for
            reporting and time tracking visibility.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => {
              const leadMember = members.find((m) => m.userId === team.leadId);
              const leadUser = leadMember
                ? resolveMemberUser(leadMember)
                : null;
              return (
                <div
                  key={team.id}
                  className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: team.color }}
                        />
                        <h3 className="truncate font-heading text-sm font-semibold text-foreground">
                          {team.name}
                        </h3>
                      </div>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {team.memberIds.length} members
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {team.description || "No team description"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                    <span className="truncate text-[11px] text-muted-foreground">
                      Lead:{" "}
                      <strong className="font-medium text-foreground">
                        {leadUser?.name ?? "Member"}
                      </strong>
                    </span>

                    {canManageTeams && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Edit team ${team.name}`}
                          onClick={() => openTeamModal(team)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Delete team ${team.name}`}
                          onClick={() => setDeleteTeamTarget(team)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Pending Invitations Panel (visible to member:invite users) */}
      {canInviteMembers && (
        <section className="rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Mail className="size-4 text-primary" />
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Pending Invitations ({pendingWorkspaceInvitations.length})
              </h2>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() =>
                void fetchWorkspaceInvitations().catch(() => undefined)
              }
            >
              <RefreshCw className="size-3" />
              <span>Refresh</span>
            </Button>
          </div>

          {workspaceInvitations.length === 0 ? (
            <p className="px-4 py-4 text-xs text-muted-foreground">
              No workspace invitations have been sent yet.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {workspaceInvitations.map((inv) => {
                const isBusy = busyInvitationId === inv.id;
                const isPending = inv.status === "PENDING";
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-foreground">
                          {inv.email}
                        </span>
                        <Badge
                          variant="outline"
                          className="font-mono text-[10.5px]"
                        >
                          {ROLE_LABELS[inv.role]}
                        </Badge>
                        <Badge
                          variant={isPending ? "secondary" : "outline"}
                          className="font-mono text-[10px]"
                        >
                          {inv.status}
                        </Badge>
                      </div>
                      <p className="text-[11.5px] text-muted-foreground">
                        Invited by {inv.invitedBy?.name ?? "Admin"} · Expires{" "}
                        {new Date(inv.expiresAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </p>
                    </div>

                    {isPending && (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={isBusy}
                          onClick={() => handleResendInvitation(inv)}
                        >
                          <RefreshCw className="size-3" />
                          <span>Resend</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={isBusy}
                          onClick={() => handleRevokeInvitation(inv)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <XCircle className="size-3.5" />
                          <span>Revoke</span>
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Workspace Members Roster */}
      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Shield className="size-4 text-muted-foreground" />
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Workspace Members ({members.length})
            </h2>
          </div>
          {canManageMembers && (
            <span className="text-[11px] text-muted-foreground">
              Workspace Owner role is protected and transferred in Settings
            </span>
          )}
        </div>

        <div className="divide-y divide-border">
          {members.map((member) => {
            const profile = resolveMemberUser(member);
            const memberTeams = teams.filter((t) =>
              member.teamIds.includes(t.id)
            );
            const isOwner = member.role === "OWNER";
            const isSelf = currentUser?.id === member.userId;
            const isUpdating = updatingMemberId === member.id;

            return (
              <div
                key={member.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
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
                      <span className="truncate text-sm font-medium text-foreground">
                        {profile.name}
                      </span>
                      {isSelf && (
                        <Badge variant="secondary" className="text-[10px]">
                          You
                        </Badge>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {profile.title}
                      {profile.email ? ` · ${profile.email}` : ""}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-11 sm:pl-0">
                  {memberTeams.map((team) => (
                    <Badge
                      key={team.id}
                      variant="secondary"
                      className="text-[11px]"
                    >
                      {team.name}
                    </Badge>
                  ))}

                  {isOwner ? (
                    <Badge
                      variant="outline"
                      className="gap-1 border-amber-500/40 bg-amber-500/10 font-mono text-[10.5px] text-amber-600 dark:text-amber-400"
                    >
                      <Crown className="size-3" />
                      <span>{ROLE_LABELS.OWNER}</span>
                    </Badge>
                  ) : canManageMembers ? (
                    <>
                      <Select
                        value={member.role}
                        disabled={isUpdating || isSelf}
                        onValueChange={(next) =>
                          handleRoleChange(member, next as Role)
                        }
                      >
                        <SelectTrigger
                          aria-label={`Role for ${profile.name}`}
                          className="h-7.5 w-40 text-xs"
                        >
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

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={isSelf || isUpdating}
                        aria-label={`Remove ${profile.name}`}
                        title={
                          isSelf
                            ? "You cannot remove yourself"
                            : `Remove ${profile.name}`
                        }
                        onClick={() => setRemoveTarget(member)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <UserMinus className="size-3.5" />
                      </Button>
                    </>
                  ) : (
                    <Badge variant="outline" className="font-mono text-[10.5px]">
                      {ROLE_LABELS[member.role]}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Invite Member Modal */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invite member</DialogTitle>
            <DialogDescription>
              Send an email invitation to join this workspace with an assigned
              role and optional team memberships.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitInvite} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={inviteRole}
                onValueChange={(val) => setInviteRole(val as InvitableRole)}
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
            </div>

            {teams.length > 0 && (
              <div className="space-y-2">
                <Label>Assign to teams (optional)</Label>
                <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
                  {teams.map((team) => {
                    const checked = inviteTeamIds.includes(team.id);
                    return (
                      <label
                        key={team.id}
                        className="flex items-center gap-2.5 text-xs cursor-pointer"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(next) => {
                            setInviteTeamIds((prev) =>
                              next
                                ? [...prev, team.id]
                                : prev.filter((id) => id !== team.id)
                            );
                          }}
                        />
                        <span
                          className="size-2 rounded-full shrink-0"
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

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setInviteOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isInviting}>
                {isInviting ? "Sending..." : "Send invitation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirmation Modal */}
      <Dialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove workspace member</DialogTitle>
            <DialogDescription>
              {removeTarget
                ? `Remove ${resolveMemberUser(removeTarget).name} from this workspace? They will lose access to all spaces, lists, and tasks.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isRemovingMember}
              onClick={handleConfirmRemoveMember}
            >
              {isRemovingMember ? "Removing..." : "Remove member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Team Modal */}
      <Dialog open={teamModalOpen} onOpenChange={setTeamModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingTeam ? "Edit team" : "Create team"}
            </DialogTitle>
            <DialogDescription>
              Organize workspace members under a team lead.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTeam} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="team-name">Team name</Label>
              <Input
                id="team-name"
                placeholder="e.g. Core Platform"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="team-desc">Description</Label>
              <Input
                id="team-desc"
                placeholder="What does this team own?"
                value={teamDescription}
                onChange={(e) => setTeamDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Accent color</Label>
              <div className="flex flex-wrap gap-2">
                {HIERARCHY_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setTeamColor(color)}
                    aria-label={`Select team color ${color}`}
                    className={cn(
                      "size-6 rounded-md border transition-transform",
                      teamColor === color
                        ? "scale-110 border-foreground ring-2 ring-ring/40"
                        : "border-transparent opacity-80 hover:opacity-100"
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Team lead</Label>
              <Select
                value={teamLeadId}
                onValueChange={(val) => {
                  setTeamLeadId(val);
                  setTeamMemberIds((prev) =>
                    prev.includes(val) ? prev : [...prev, val]
                  );
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select team lead" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => {
                    const u = resolveMemberUser(m);
                    return (
                      <SelectItem key={m.userId} value={m.userId}>
                        {u.name} ({ROLE_LABELS[m.role]})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Team members</Label>
              <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
                {members.map((m) => {
                  const u = resolveMemberUser(m);
                  const isLead = m.userId === teamLeadId;
                  const checked = isLead || teamMemberIds.includes(m.userId);
                  return (
                    <label
                      key={m.userId}
                      className="flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Checkbox
                          checked={checked}
                          disabled={isLead}
                          onCheckedChange={(next) => {
                            setTeamMemberIds((prev) =>
                              next
                                ? [...prev, m.userId]
                                : prev.filter((id) => id !== m.userId)
                            );
                          }}
                        />
                        <span className="font-medium text-foreground">
                          {u.name}
                        </span>
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {isLead ? "Lead" : ROLE_LABELS[m.role]}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTeamModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingTeam}>
                {isSavingTeam
                  ? "Saving..."
                  : editingTeam
                    ? "Save changes"
                    : "Create team"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Team Confirmation Modal */}
      <Dialog
        open={Boolean(deleteTeamTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTeamTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete team</DialogTitle>
            <DialogDescription>
              {deleteTeamTarget
                ? `Delete "${deleteTeamTarget.name}"? Members will remain in the workspace.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTeamTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeletingTeam}
              onClick={handleConfirmDeleteTeam}
            >
              {isDeletingTeam ? "Deleting..." : "Delete team"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
