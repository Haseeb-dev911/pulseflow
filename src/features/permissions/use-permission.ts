"use client";

import { useMemo } from "react";
import { useAuthStore } from "@/features/auth/store/auth-store";
import { useWorkspaceStore } from "@/features/workspace/store/workspace-store";
import type { Permission, Role } from "@/types";
import {
  can,
  canAll,
  canAny,
  getRolePermissions,
  resolveEffectiveRole,
} from "./permissions";

/**
 * Resolve the current authenticated user's effective role in the active workspace.
 */
export function useRole(): Role | null {
  const user = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore(
    (state) => state.activeWorkspaceId
  );
  const members = useWorkspaceStore((state) => state.members);

  return useMemo(() => {
    if (!user) return null;
    const membership = activeWorkspaceId
      ? members.find(
          (m) => m.workspaceId === activeWorkspaceId && m.userId === user.id
        )
      : undefined;
    return resolveEffectiveRole(user, membership);
  }, [user, activeWorkspaceId, members]);
}

/**
 * Return true if the current user holds the given permission in the active workspace.
 */
export function usePermission(permission: Permission): boolean {
  const role = useRole();
  return useMemo(() => can(role, permission), [role, permission]);
}

/**
 * Return role-aware permission helper functions bound to the current session.
 */
export function usePermissionCheck() {
  const role = useRole();

  return useMemo(
    () => ({
      role,
      permissions: role ? getRolePermissions(role) : [],
      can: (permission: Permission) => can(role, permission),
      canAny: (permissions: readonly Permission[]) => canAny(role, permissions),
      canAll: (permissions: readonly Permission[]) => canAll(role, permissions),
    }),
    [role]
  );
}
