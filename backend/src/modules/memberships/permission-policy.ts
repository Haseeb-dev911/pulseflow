import {
  ALL_PERMISSIONS,
  ELEVATED_MANAGEMENT_PERMISSIONS,
  NON_DENIABLE_PERMISSIONS,
  OWNER_ONLY_PERMISSIONS,
  ROLE_PERMISSIONS,
  isPermissionGrantAllowedForRole,
  resolveEffectivePermissions,
  type CustomPermissionOverrides,
  type Permission,
  type RbacSubject,
  type Role,
} from "../../shared/constants/rbac.js";
import { AppError } from "../../shared/errors/app-error.js";

const ELEVATED_SET = new Set<Permission>(ELEVATED_MANAGEMENT_PERMISSIONS);
const OWNER_ONLY_SET = new Set<Permission>(OWNER_ONLY_PERMISSIONS);
const NON_DENIABLE_SET = new Set<Permission>(NON_DENIABLE_PERMISSIONS);

export function validateAndNormalizeCustomPermissions(params: {
  targetRole: Role;
  rawOverrides?: Partial<CustomPermissionOverrides> | null;
  actorSubject: RbacSubject;
}): CustomPermissionOverrides {
  const { targetRole, rawOverrides, actorSubject } = params;
  const rawGrant = rawOverrides?.grant ?? [];
  const rawDeny = rawOverrides?.deny ?? [];

  if (targetRole === "OWNER") {
    if (rawGrant.length > 0 || rawDeny.length > 0) {
      throw AppError.forbidden(
        "Workspace Owner permissions are immutable and cannot be customized."
      );
    }
    return { grant: [], deny: [] };
  }

  const grantSet = new Set<Permission>(rawGrant);
  const denySet = new Set<Permission>(rawDeny);

  for (const p of grantSet) {
    if (denySet.has(p)) {
      throw AppError.validation(
        `Permission "${p}" cannot be both granted and restricted at the same time.`,
        [{ field: "customPermissions", message: `Conflicting override for ${p}.` }]
      );
    }

    if (OWNER_ONLY_SET.has(p)) {
      throw AppError.forbidden(
        `Permission "${p}" is strictly reserved for the Workspace Owner.`
      );
    }

    if (!isPermissionGrantAllowedForRole(targetRole, p) && ELEVATED_SET.has(p)) {
      throw AppError.forbidden(
        `Permission "${p}" cannot be granted to a ${targetRole} role.`
      );
    }
  }

  for (const p of denySet) {
    if (NON_DENIABLE_SET.has(p)) {
      throw AppError.validation(
        `Baseline permission "${p}" cannot be revoked from an active member.`,
        [{ field: "customPermissions.deny", message: `Cannot deny ${p}.` }]
      );
    }
  }

  const actorRole =
    typeof actorSubject === "string" ? actorSubject : actorSubject.role;
  const actorEffective = new Set<Permission>(
    resolveEffectivePermissions(actorSubject)
  );
  const baseRoleSet = new Set<Permission>(ROLE_PERMISSIONS[targetRole]);

  // Only keep meaningful deltas relative to the base role
  const normalizedGrant: Permission[] = [];
  for (const p of ALL_PERMISSIONS) {
    if (!grantSet.has(p)) continue;
    if (baseRoleSet.has(p)) continue;
    if (actorRole !== "OWNER" && !actorEffective.has(p)) {
      throw AppError.forbidden(
        `You cannot grant "${p}" because your current access does not include it.`
      );
    }
    normalizedGrant.push(p);
  }

  const normalizedDeny: Permission[] = [];
  for (const p of ALL_PERMISSIONS) {
    if (!denySet.has(p)) continue;
    if (!baseRoleSet.has(p)) continue;
    normalizedDeny.push(p);
  }

  return {
    grant: normalizedGrant,
    deny: normalizedDeny,
  };
}
