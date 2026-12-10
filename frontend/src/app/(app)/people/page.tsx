"use client";

import * as React from "react";
import { UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDevUsers } from "@/features/auth/services/auth-service";
import {
  PermissionGuard,
  ROLE_LABELS,
  usePermission,
} from "@/features/permissions";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";

export default function PeoplePage() {
  const canViewMembers = usePermission("member:view");
  const members = useWorkspaceStore((state) => state.members);
  const teams = useWorkspaceStore((state) => state.teams);
  const devUsers = React.useMemo(() => getDevUsers(), []);

  if (!canViewMembers) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="People"
          description="Workspace directory, team groupings, and role assignments."
          icon={Users}
          badge="Module 18 · Directory"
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
    <div className="space-y-5">
      <PageHeader
        title="People"
        description="Workspace members, team memberships, and RBAC roles. Full member management & invite flows unlock in Phase 2."
        icon={Users}
        badge="Module 18 · Directory"
        actions={
          <PermissionGuard permission="member:invite" mode="hide">
            <Button
              size="sm"
              onClick={() =>
                toast.info("Workspace invitation modal is scheduled for Phase 2.")
              }
            >
              <UserPlus className="size-3.5" />
              <span>Invite member</span>
            </Button>
          </PermissionGuard>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {teams.map((team) => (
          <div
            key={team.id}
            className="rounded-xl border border-border bg-card p-4 space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: team.color }}
                />
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  {team.name}
                </h2>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {team.memberIds.length} members
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{team.description}</p>
          </div>
        ))}
      </div>

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {members.map((member) => {
          const user = devUsers.find((u) => u.id === member.userId);
          if (!user) return null;
          const memberTeams = teams.filter((t) =>
            member.teamIds.includes(t.id)
          );

          return (
            <div
              key={member.id}
              className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <Avatar className="size-8 shrink-0">
                  <AvatarFallback
                    className="text-xs font-semibold text-white"
                    style={{ backgroundColor: user.avatarColor }}
                  >
                    {user.initials}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="text-sm font-medium text-foreground">
                    {user.name}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {user.title} · {user.email}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-11 sm:pl-0">
                {memberTeams.map((team) => (
                  <Badge key={team.id} variant="secondary" className="text-[11px]">
                    {team.name}
                  </Badge>
                ))}
                <Badge variant="outline" className="font-mono text-[10.5px]">
                  {ROLE_LABELS[member.role]}
                </Badge>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
