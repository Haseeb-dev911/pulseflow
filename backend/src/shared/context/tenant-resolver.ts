import { AppError } from "../errors/app-error.js";
import type {
  AuthenticatedUser,
  MembershipContextData,
  WorkspaceContextData,
} from "../types/common.js";

export interface TenantResolvers {
  findUserById: (userId: string) => Promise<AuthenticatedUser | null>;
  findWorkspaceById: (workspaceId: string) => Promise<WorkspaceContextData | null>;
  findActiveMembership: (
    workspaceId: string,
    userId: string
  ) => Promise<MembershipContextData | null>;
}

let registeredResolvers: TenantResolvers | null = null;

/**
 * Registers M2 identity & tenant lookup adapters at bootstrap without creating
 * compile-time dependencies from M1 middleware to M2 Mongoose models.
 */
export function registerTenantResolvers(resolvers: TenantResolvers): void {
  registeredResolvers = resolvers;
}

export function getTenantResolvers(): TenantResolvers {
  if (!registeredResolvers) {
    throw AppError.internal(
      "Tenant resolvers have not been registered. Ensure module initialization runs at startup."
    );
  }
  return registeredResolvers;
}

export function clearTenantResolvers(): void {
  registeredResolvers = null;
}
