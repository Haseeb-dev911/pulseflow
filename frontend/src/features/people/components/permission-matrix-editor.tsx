"use client";

import * as React from "react";
import { Lock, MinusCircle, PlusCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  ALL_PERMISSIONS,
  ELEVATED_MANAGEMENT_PERMISSIONS,
  NON_DENIABLE_PERMISSIONS,
  OWNER_ONLY_PERMISSIONS,
  PERMISSION_CATALOG,
  ROLE_PERMISSIONS,
  isPermissionDeniable,
  isPermissionGrantAllowedForRole,
  resolveEffectivePermissions,
  type PermissionCatalogItem,
} from "@/features/permissions/permissions";
import { cn } from "@/lib/utils";
import type { CustomPermissionOverrides, Permission, Role } from "@/types";

const GROUPS: readonly PermissionCatalogItem["group"][] = [
  "Workspace & Settings",
  "Members & Teams",
  "Spaces & Lists",
  "Tasks & Time",
  "Docs, Goals, Forms & Dashboards",
] as const;

const OWNER_ONLY_SET = new Set<Permission>(OWNER_ONLY_PERMISSIONS);
const ELEVATED_SET = new Set<Permission>(ELEVATED_MANAGEMENT_PERMISSIONS);
const NON_DENIABLE_SET = new Set<Permission>(NON_DENIABLE_PERMISSIONS);

export interface PermissionMatrixEditorProps {
  targetRole: Role;
  value: CustomPermissionOverrides;
  onChange?: (next: CustomPermissionOverrides) => void;
  actorEffectivePermissions?: readonly Permission[];
  actorIsOwner?: boolean;
  readOnly?: boolean;
}

export function PermissionMatrixEditor({
  targetRole,
  value,
  onChange,
  actorEffectivePermissions = ALL_PERMISSIONS,
  actorIsOwner = false,
  readOnly = false,
}: PermissionMatrixEditorProps) {
  const baseRoleSet = React.useMemo(
    () => new Set<Permission>(ROLE_PERMISSIONS[targetRole]),
    [targetRole]
  );
  const grantSet = React.useMemo(() => new Set<Permission>(value.grant), [value.grant]);
  const denySet = React.useMemo(() => new Set<Permission>(value.deny), [value.deny]);
  const actorSet = React.useMemo(
    () => new Set<Permission>(actorEffectivePermissions),
    [actorEffectivePermissions]
  );

  const effectiveSet = React.useMemo(
    () =>
      new Set<Permission>(
        resolveEffectivePermissions({
          role: targetRole,
          customPermissions: value,
        })
      ),
    [targetRole, value]
  );

  const groupedItems = React.useMemo(() => {
    const map = new Map<PermissionCatalogItem["group"], PermissionCatalogItem[]>();
    for (const g of GROUPS) map.set(g, []);
    for (const item of PERMISSION_CATALOG) {
      map.get(item.group)?.push(item);
    }
    return map;
  }, []);

  const toggleOverride = (permission: Permission, inBaseRole: boolean) => {
    if (readOnly || !onChange || targetRole === "OWNER") return;

    if (inBaseRole) {
      if (!isPermissionDeniable(permission)) return;
      const nextDeny = denySet.has(permission)
        ? value.deny.filter((p) => p !== permission)
        : [...value.deny, permission];
      onChange({ grant: value.grant, deny: nextDeny });
      return;
    }

    if (!isPermissionGrantAllowedForRole(targetRole, permission)) return;
    if (!actorIsOwner && !actorSet.has(permission)) return;

    const nextGrant = grantSet.has(permission)
      ? value.grant.filter((p) => p !== permission)
      : [...value.grant, permission];
    onChange({ grant: nextGrant, deny: value.deny });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 text-foreground">
          <ShieldCheck className="size-4 text-primary" />
          <span className="font-medium">
            Effective access: {effectiveSet.size} of {ALL_PERMISSIONS.length}{" "}
            permissions
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="text-[10.5px]">
            Role base: {ROLE_PERMISSIONS[targetRole].length}
          </Badge>
          {value.grant.length > 0 && (
            <Badge
              variant="secondary"
              className="border border-emerald-500/30 bg-emerald-500/10 text-[10.5px] text-emerald-700 dark:text-emerald-300"
            >
              +{value.grant.length} granted
            </Badge>
          )}
          {value.deny.length > 0 && (
            <Badge
              variant="secondary"
              className="border border-amber-500/30 bg-amber-500/10 text-[10.5px] text-amber-700 dark:text-amber-300"
            >
              -{value.deny.length} restricted
            </Badge>
          )}
        </div>
      </div>

      <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
        {GROUPS.map((group) => {
          const items = groupedItems.get(group) ?? [];
          return (
            <div key={group} className="space-y-1.5">
              <h4 className="text-xs font-semibold text-foreground">{group}</h4>
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {items.map((item) => {
                  const inBase = baseRoleSet.has(item.permission);
                  const isGrantedOverride = !inBase && grantSet.has(item.permission);
                  const isDeniedOverride = inBase && denySet.has(item.permission);
                  const isEffective = effectiveSet.has(item.permission);

                  let lockReason: string | null = null;
                  if (targetRole === "OWNER") {
                    lockReason = "Owner access is immutable";
                  } else if (inBase && NON_DENIABLE_SET.has(item.permission)) {
                    lockReason = "Required workspace baseline";
                  } else if (!inBase && OWNER_ONLY_SET.has(item.permission)) {
                    lockReason = "Owner only";
                  } else if (
                    !inBase &&
                    !isPermissionGrantAllowedForRole(targetRole, item.permission) &&
                    ELEVATED_SET.has(item.permission)
                  ) {
                    lockReason = `Requires Manager+ role`;
                  } else if (!inBase && !actorIsOwner && !actorSet.has(item.permission)) {
                    lockReason = "Exceeds your permissions";
                  }

                  const disabled = readOnly || Boolean(lockReason);

                  return (
                    <div
                      key={item.permission}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "text-xs font-medium",
                              isEffective
                                ? "text-foreground"
                                : "text-muted-foreground"
                            )}
                          >
                            {item.label}
                          </span>
                          {inBase && !isDeniedOverride && (
                            <Badge variant="outline" className="text-[10px]">
                              Role default
                            </Badge>
                          )}
                          {isGrantedOverride && (
                            <Badge className="bg-emerald-600/15 text-[10px] text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-300">
                              Granted
                            </Badge>
                          )}
                          {isDeniedOverride && (
                            <Badge className="bg-amber-600/15 text-[10px] text-amber-700 hover:bg-amber-600/15 dark:text-amber-300">
                              Restricted
                            </Badge>
                          )}
                          {lockReason && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
                              <Lock className="size-2.5" />
                              {lockReason}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {item.description}
                        </p>
                      </div>

                      {!readOnly && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleOverride(item.permission, inBase)}
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                            disabled
                              ? "cursor-not-allowed border-border/60 text-muted-foreground/50"
                              : isEffective
                                ? "border-border bg-background text-foreground hover:bg-muted"
                                : "border-primary/30 bg-primary/5 text-primary hover:bg-primary/10"
                          )}
                        >
                          {inBase ? (
                            isDeniedOverride ? (
                              <>
                                <PlusCircle className="size-3" />
                                <span>Restore</span>
                              </>
                            ) : (
                              <>
                                <MinusCircle className="size-3" />
                                <span>Restrict</span>
                              </>
                            )
                          ) : isGrantedOverride ? (
                            <>
                              <MinusCircle className="size-3" />
                              <span>Revoke</span>
                            </>
                          ) : (
                            <>
                              <PlusCircle className="size-3" />
                              <span>Grant</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
