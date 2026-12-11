import type {
  AuthenticatedUser,
  MembershipContextData,
  WorkspaceContextData,
} from "./common.js";

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: AuthenticatedUser;
      workspace?: WorkspaceContextData;
      membership?: MembershipContextData;
      validatedBody?: unknown;
      validatedQuery?: unknown;
      validatedParams?: unknown;
    }
  }
}

export {};
