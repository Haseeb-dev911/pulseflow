"use client";

import { useMemo } from "react";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Permission, Role, WorkspaceMember } from "@/types";
import {
  can,
  canAll,
  canAny,
  resolveEffectivePermissions,
  resolveEffectiveRole,
  type PermissionSubject,
} from "./permissions";

function useActiveMembership(): WorkspaceMember | undefined {
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const members = useWorkspaceStore((state) => state.members);

  return useMemo(() => {
    if (!user || !activeWorkspaceId) return undefined;
    return members.find(
      (m) => m.workspaceId === activeWorkspaceId && m.userId === user.id
    );
  }, [user, activeWorkspaceId, members]);
}

/**
 * Resolve the current authenticated user's effective role in the active workspace.
 */
export function useRole(): Role | null {
  const user = useAuthStore((state) => state.user);
  const membership = useActiveMembership();

  return useMemo(
    () => resolveEffectiveRole(user, membership),
    [user, membership]
  );
}

/**
 * Return true if the current user holds the given permission in the active workspace,
 * accounting for custom permission grants and restrictions.
 */
export function usePermission(permission: Permission): boolean {
  const user = useAuthStore((state) => state.user);
  const membership = useActiveMembership();
  const subject: PermissionSubject = membership ?? user;

  return useMemo(() => can(subject, permission), [subject, permission]);
}

/**
 * Return role- and override-aware permission helpers bound to the current session.
 */
export function usePermissionCheck() {
  const user = useAuthStore((state) => state.user);
  const membership = useActiveMembership();
  const role = resolveEffectiveRole(user, membership);
  const subject: PermissionSubject = membership ?? user;

  return useMemo(() => {
    const permissions = resolveEffectivePermissions(subject);
    const permissionSet = new Set<Permission>(permissions);
    return {
      role,
      membership,
      permissions,
      can: (permission: Permission) => permissionSet.has(permission),
      canAny: (checks: readonly Permission[]) => canAny(subject, checks),
      canAll: (checks: readonly Permission[]) => canAll(subject, checks),
    };
  }, [role, membership, subject]);
}
