"use client";

import * as React from "react";
import type { Permission } from "@/types";
import { usePermissionCheck } from "./use-permission";

export interface PermissionGuardProps {
  /** Single permission required to unlock the wrapped UI. */
  permission?: Permission;
  /** Multiple permissions to evaluate when gating complex controls. */
  permissions?: readonly Permission[];
  /** When `permissions` is provided, require all of them (default) or any one. */
  requireAll?: boolean;
  /** Hide completely (default) or render children in a disabled non-interactive state. */
  mode?: "hide" | "disable";
  /** Optional fallback rendered when `mode="hide"` and access is denied. */
  fallback?: React.ReactNode;
  /** Tooltip title shown when `mode="disable"` and access is denied. */
  disabledTooltip?: string;
  children: React.ReactNode;
}

export function PermissionGuard({
  permission,
  permissions,
  requireAll = true,
  mode = "hide",
  fallback = null,
  disabledTooltip = "Your current role does not have permission for this action.",
  children,
}: PermissionGuardProps) {
  const { can, canAll, canAny } = usePermissionCheck();

  const isAllowed = React.useMemo(() => {
    const checks: Permission[] = [];
    if (permission) checks.push(permission);
    if (permissions && permissions.length > 0) checks.push(...permissions);

    if (checks.length === 0) return true;
    return requireAll ? canAll(checks) : canAny(checks);
  }, [permission, permissions, requireAll, canAll, canAny]);

  // Preserve single-check readability
  void can;

  if (isAllowed) {
    return <>{children}</>;
  }

  if (mode === "disable") {
    return (
      <span
        aria-disabled="true"
        title={disabledTooltip}
        className="inline-flex cursor-not-allowed opacity-50 [&>*]:pointer-events-none"
      >
        {children}
      </span>
    );
  }

  return <>{fallback}</>;
}
