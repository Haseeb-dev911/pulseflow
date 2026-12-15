import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  ALL_ROLES,
  getRolePermissions,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  INVITABLE_ROLES,
  resolveEffectivePermissions,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
} from "../../src/shared/constants/rbac.js";
import { validateAndNormalizeCustomPermissions } from "../../src/modules/memberships/permission-policy.js";

describe("RBAC Matrix (Unit)", () => {
  it("defines exactly 5 roles and 37 permissions", () => {
    expect(ALL_ROLES).toEqual(["OWNER", "ADMIN", "MANAGER", "MEMBER", "GUEST"]);
    expect(INVITABLE_ROLES).toEqual(["ADMIN", "MANAGER", "MEMBER", "GUEST"]);
    expect(ALL_PERMISSIONS).toHaveLength(37);
    expect(new Set(ALL_PERMISSIONS).size).toBe(37);
  });

  it("provides labels and descriptions for every role", () => {
    for (const role of ALL_ROLES) {
      expect(ROLE_LABELS[role]).toBeTruthy();
      expect(ROLE_DESCRIPTIONS[role]).toBeTruthy();
      expect(ROLE_PERMISSIONS[role]).toBeDefined();
    }
  });

  it("gives OWNER all 37 permissions including workspace:delete", () => {
    expect(getRolePermissions("OWNER")).toHaveLength(37);
    expect(hasAllPermissions("OWNER", ALL_PERMISSIONS)).toBe(true);
    expect(hasPermission("OWNER", "workspace:delete")).toBe(true);
  });

  it("gives ADMIN 36 permissions (all except workspace:delete)", () => {
    const adminPerms = getRolePermissions("ADMIN");
    expect(adminPerms).toHaveLength(36);
    expect(hasPermission("ADMIN", "workspace:delete")).toBe(false);
    expect(hasPermission("ADMIN", "workspace:manage")).toBe(true);
    expect(hasPermission("ADMIN", "member:invite")).toBe(true);
    expect(hasPermission("ADMIN", "member:manage")).toBe(true);
    expect(hasPermission("ADMIN", "space:delete")).toBe(true);
    expect(hasPermission("ADMIN", "settings:manage")).toBe(true);
  });

  it("enforces MANAGER permissions (31 permissions: team/hierarchy/task:delete/time:view_all, no workspace/member manage)", () => {
    const managerPerms = getRolePermissions("MANAGER");
    expect(managerPerms).toHaveLength(31);
    expect(hasPermission("MANAGER", "team:manage")).toBe(true);
    expect(hasPermission("MANAGER", "time:view_all")).toBe(true);
    expect(hasPermission("MANAGER", "task:delete")).toBe(true);
    expect(hasPermission("MANAGER", "space:create")).toBe(true);
    expect(hasPermission("MANAGER", "space:delete")).toBe(false);
    expect(hasPermission("MANAGER", "workspace:manage")).toBe(false);
    expect(hasPermission("MANAGER", "member:invite")).toBe(false);
    expect(hasPermission("MANAGER", "member:manage")).toBe(false);
    expect(hasPermission("MANAGER", "settings:manage")).toBe(false);
  });

  it("enforces MEMBER permissions (16 permissions: tasks, docs, personal time, no delete/manage)", () => {
    const memberPerms = getRolePermissions("MEMBER");
    expect(memberPerms).toHaveLength(16);
    expect(hasPermission("MEMBER", "member:view")).toBe(true);
    expect(hasPermission("MEMBER", "task:create")).toBe(true);
    expect(hasPermission("MEMBER", "task:update")).toBe(true);
    expect(hasPermission("MEMBER", "task:assign")).toBe(true);
    expect(hasPermission("MEMBER", "time:track")).toBe(true);
    expect(hasPermission("MEMBER", "doc:create")).toBe(true);
    expect(hasPermission("MEMBER", "doc:edit")).toBe(true);
    expect(hasPermission("MEMBER", "form:view")).toBe(true);

    expect(hasPermission("MEMBER", "task:delete")).toBe(false);
    expect(hasPermission("MEMBER", "time:view_all")).toBe(false);
    expect(hasPermission("MEMBER", "team:manage")).toBe(false);
    expect(hasPermission("MEMBER", "space:create")).toBe(false);
  });

  it("enforces GUEST permissions (8 read-only + comment permissions)", () => {
    const guestPerms = getRolePermissions("GUEST");
    expect(guestPerms).toEqual([
      "workspace:view",
      "space:view",
      "task:view",
      "comment:create",
      "dashboard:view",
      "doc:view",
      "goal:view",
      "settings:view",
    ]);
    expect(hasPermission("GUEST", "task:create")).toBe(false);
    expect(hasPermission("GUEST", "task:update")).toBe(false);
    expect(hasPermission("GUEST", "time:track")).toBe(false);
    expect(hasPermission("GUEST", "member:view")).toBe(false);
  });

  it("evaluates hasAnyPermission and hasAllPermissions accurately", () => {
    expect(hasAnyPermission("GUEST", [])).toBe(true);
    expect(hasAnyPermission("GUEST", ["task:create", "comment:create"])).toBe(true);
    expect(hasAnyPermission("GUEST", ["task:create", "task:delete"])).toBe(false);
    expect(hasAllPermissions("MEMBER", ["task:create", "task:update"])).toBe(true);
    expect(hasAllPermissions("MEMBER", ["task:create", "task:delete"])).toBe(false);
  });

  it("maintains strict subset hierarchy GUEST < MEMBER < MANAGER < ADMIN < OWNER", () => {
    expect(hasAllPermissions("MEMBER", getRolePermissions("GUEST"))).toBe(true);
    expect(hasAllPermissions("MANAGER", getRolePermissions("MEMBER"))).toBe(true);
    expect(hasAllPermissions("ADMIN", getRolePermissions("MANAGER"))).toBe(true);
    expect(hasAllPermissions("OWNER", getRolePermissions("ADMIN"))).toBe(true);
  });

  it("resolves custom permission grants and denials with strict precedence", () => {
    const memberSubject = {
      role: "MEMBER" as const,
      customPermissions: {
        grant: ["goal:manage" as const, "task:delete" as const],
        deny: ["doc:create" as const, "workspace:view" as const],
      },
    };

    const effective = resolveEffectivePermissions(memberSubject);
    expect(effective).toContain("goal:manage");
    expect(effective).toContain("task:delete");
    expect(effective).not.toContain("doc:create");
    // Baseline workspace:view cannot be stripped
    expect(effective).toContain("workspace:view");
    expect(hasPermission(memberSubject, "goal:manage")).toBe(true);
    expect(hasPermission(memberSubject, "doc:create")).toBe(false);
    expect(hasPermission(memberSubject, "workspace:view")).toBe(true);
  });

  it("keeps OWNER immutable and blocks invalid escalations in validateAndNormalizeCustomPermissions", () => {
    expect(() =>
      validateAndNormalizeCustomPermissions({
        targetRole: "OWNER",
        rawOverrides: { grant: [], deny: ["task:delete"] },
        actorSubject: "OWNER",
      })
    ).toThrow(/immutable/i);

    expect(() =>
      validateAndNormalizeCustomPermissions({
        targetRole: "ADMIN",
        rawOverrides: { grant: ["workspace:delete"], deny: [] },
        actorSubject: "OWNER",
      })
    ).toThrow(/Workspace Owner/i);

    expect(() =>
      validateAndNormalizeCustomPermissions({
        targetRole: "GUEST",
        rawOverrides: { grant: ["member:manage"], deny: [] },
        actorSubject: "OWNER",
      })
    ).toThrow(/cannot be granted/i);

    expect(() =>
      validateAndNormalizeCustomPermissions({
        targetRole: "MEMBER",
        rawOverrides: { grant: [], deny: ["workspace:view"] },
        actorSubject: "OWNER",
      })
    ).toThrow(/cannot be revoked/i);

    expect(() =>
      validateAndNormalizeCustomPermissions({
        targetRole: "MEMBER",
        rawOverrides: { grant: ["goal:manage"], deny: ["goal:manage"] },
        actorSubject: "OWNER",
      })
    ).toThrow(/both granted and restricted/i);

    // An Admin who is denied goal:manage cannot grant goal:manage to someone else
    expect(() =>
      validateAndNormalizeCustomPermissions({
        targetRole: "MEMBER",
        rawOverrides: { grant: ["goal:manage"], deny: [] },
        actorSubject: {
          role: "ADMIN",
          customPermissions: { grant: [], deny: ["goal:manage"] },
        },
      })
    ).toThrow(/does not include it/i);
  });
});
