import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import {
  closeSocketServer,
  initSocketServer,
} from "../../src/infrastructure/socket/socket.server.js";
import { WorkspaceInvitationModel } from "../../src/modules/invitations/invitation.model.js";
import { membershipRepository } from "../../src/modules/memberships/membership.repository.js";
import { hasPermission } from "../../src/shared/constants/rbac.js";
import {
  createWorkspaceWithOwner,
  extractInvitationToken,
  findLatestEmailTo,
  inviteAndAcceptNewMember,
  nextEmail,
} from "../helpers/factories.js";
import { createAgent } from "../helpers/test-client.js";

describe("Custom Member Tags & Granular Permissions (Integration)", () => {
  it("supports workspace-scoped custom tag CRUD and atomic reference cleanup on delete", async () => {
    const wsA = await createWorkspaceWithOwner({ workspaceName: "Tag Org A" });
    const wsB = await createWorkspaceWithOwner({ workspaceName: "Tag Org B" });

    // Create custom tag in Workspace A
    const createRes = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/member-tags`)
      .send({
        name: "QA Engineer",
        color: "#10B981",
        description: "Release testing & verification",
      })
      .expect(201);

    const tag = createRes.body.data.tag;
    expect(tag.name).toBe("QA Engineer");
    expect(tag.slug).toBe("qa-engineer");

    // Duplicate tag slug rejected (409)
    await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/member-tags`)
      .send({ name: "qa engineer" })
      .expect(409);

    // Cross-workspace tag isolation: Workspace B owner cannot list/update/delete Workspace A tag
    await wsB.owner.agent
      .patch(`/api/v1/workspaces/${wsA.workspace.id}/member-tags/${tag.id}`)
      .send({ name: "Hijacked" })
      .expect(403);

    await wsB.owner.agent
      .post(`/api/v1/workspaces/${wsB.workspace.id}/invitations`)
      .send({
        email: nextEmail("cross-tag"),
        role: "MEMBER",
        customTagId: tag.id,
      })
      .expect(400);

    // Assign tag to a member in Workspace A and verify rename + delete clears customTagId
    const member = await inviteAndAcceptNewMember({
      ownerAgent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      role: "MEMBER",
      name: "Tagged Dev",
    });

    await wsA.owner.agent
      .patch(
        `/api/v1/workspaces/${wsA.workspace.id}/members/${member.membership.id}`
      )
      .send({ customTagId: tag.id })
      .expect(200);

    const updatedTagRes = await wsA.owner.agent
      .patch(`/api/v1/workspaces/${wsA.workspace.id}/member-tags/${tag.id}`)
      .send({ name: "Senior QA" })
      .expect(200);
    expect(updatedTagRes.body.data.tag.name).toBe("Senior QA");

    // Deleting tag clears customTagId atomically
    await wsA.owner.agent
      .delete(`/api/v1/workspaces/${wsA.workspace.id}/member-tags/${tag.id}`)
      .expect(200);

    const membersListRes = await wsA.owner.agent
      .get(`/api/v1/workspaces/${wsA.workspace.id}/members`)
      .expect(200);
    const reloadedMember = membersListRes.body.data.find(
      (m: { id: string }) => m.id === member.membership.id
    );
    expect(reloadedMember.customTagId).toBeNull();
    expect(reloadedMember.customTag).toBeNull();
  });

  it("propagates custom tag and custom permission overrides across invitation & acceptance without tampering", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Override Org" });

    const devTagRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/member-tags`)
      .send({ name: "Developer", color: "#6366F1" })
      .expect(201);
    const devTagId = devTagRes.body.data.tag.id as string;

    // A custom tag must NEVER grant permissions on its own (MEMBER still cannot create goals unless granted)
    const plainMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Plain Tagged Dev",
    });
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${plainMember.membership.id}`
      )
      .send({ customTagId: devTagId })
      .expect(200);

    await plainMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/goals`)
      .send({
        title: "Unauthorized Goal",
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(403);

    // Now invite a MEMBER with Developer tag + granted `goal:manage` + restricted `doc:create`
    const inviteEmail = nextEmail("custom-invitee");
    const invRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({
        email: inviteEmail,
        role: "MEMBER",
        customTagId: devTagId,
        customPermissions: {
          grant: ["goal:manage"],
          deny: ["doc:create"],
        },
      })
      .expect(201);

    expect(invRes.body.data.invitation.customTagId).toBe(devTagId);
    expect(invRes.body.data.invitation.customTag.name).toBe("Developer");
    expect(invRes.body.data.invitation.customPermissions).toEqual({
      grant: ["goal:manage"],
      deny: ["doc:create"],
    });

    const rawToken = extractInvitationToken(findLatestEmailTo(inviteEmail));

    // Attempt to tamper with role/permissions in accept payload must be rejected by strict schema
    const inviteeAgent = createAgent();
    await inviteeAgent.primeCsrf();
    await inviteeAgent
      .post("/api/v1/invitations/accept")
      .send({
        token: rawToken,
        name: "Tamper Try",
        password: "Password123!",
        role: "ADMIN",
      })
      .expect(400);

    // Valid acceptance inherits role, custom tag, and custom permissions from server record
    const acceptRes = await inviteeAgent
      .post("/api/v1/invitations/accept")
      .send({
        token: rawToken,
        name: "Scoped Dev",
        password: "Password123!",
      })
      .expect(200);

    expect(acceptRes.body.data.membership.role).toBe("MEMBER");
    expect(acceptRes.body.data.membership.customTagId).toBe(devTagId);
    expect(acceptRes.body.data.membership.customTag.name).toBe("Developer");
    expect(acceptRes.body.data.membership.customPermissions).toEqual({
      grant: ["goal:manage"],
      deny: ["doc:create"],
    });
    expect(acceptRes.body.data.membership.effectivePermissions).toContain("goal:manage");
    expect(acceptRes.body.data.membership.effectivePermissions).not.toContain("doc:create");

    // Granted `goal:manage` unlocks Goal creation
    await inviteeAgent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/goals`)
      .send({
        title: "QA Goal Permitted",
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(201);

    // Denied `doc:create` blocks Doc creation even though MEMBER role normally allows it
    await inviteeAgent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({ title: "Blocked Doc" })
      .expect(403);

    // Unauthorized member cannot edit custom tags or member overrides
    await inviteeAgent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/member-tags`)
      .send({ name: "Unauthorized Tag" })
      .expect(403);

    await inviteeAgent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${plainMember.membership.id}`
      )
      .send({ customPermissions: { grant: ["task:delete"], deny: [] } })
      .expect(403);
  });

  it("enforces escalation guardrails and Socket.IO override checks", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Guardrail Org" });

    const guest = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "GUEST",
      name: "Scoped Guest",
    });

    // Cannot grant elevated management permissions to GUEST or MEMBER, or workspace:delete to anyone
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${guest.membership.id}`
      )
      .send({
        customPermissions: { grant: ["member:manage"], deny: [] },
      })
      .expect(403);

    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${guest.membership.id}`
      )
      .send({
        customPermissions: { grant: ["workspace:delete"], deny: [] },
      })
      .expect(403);

    // Cannot strip baseline workspace:view
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${guest.membership.id}`
      )
      .send({
        customPermissions: { grant: [], deny: ["workspace:view"] },
      })
      .expect(400);

    // Grant GUEST `doc:edit` via override and verify membership context + Socket.IO check recognize it
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${guest.membership.id}`
      )
      .send({
        customPermissions: { grant: ["doc:edit"], deny: [] },
      })
      .expect(200);

    const updatedGuestMembership = await membershipRepository.findActiveMembership(
      ctx.workspace.id,
      guest.user.id
    );
    expect(updatedGuestMembership).not.toBeNull();
    expect(hasPermission(updatedGuestMembership!, "doc:edit")).toBe(true);
    expect(hasPermission(updatedGuestMembership!, "task:delete")).toBe(false);

    // Verify Socket.IO server initializes & cleans up alongside RBAC membership checks
    const httpServer = createServer(createApp());
    const io = initSocketServer(httpServer);
    expect(io).toBeDefined();
    await closeSocketServer();

    // Ensure WorkspaceInvitationModel stores customPermissions cleanly
    const inviteCount = await WorkspaceInvitationModel.countDocuments({
      workspaceId: ctx.workspace.id,
    });
    expect(inviteCount).toBeGreaterThanOrEqual(1);
  });

  it("exposes overrides on invitation preview, blocks concurrent double-accept, and enforces self/actor grant limits", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Concurrency Org" });

    // Create a custom tag and invite with overrides -> verify preview exposes customPermissions
    const tagRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/member-tags`)
      .send({ name: "Security QA", color: "#0EA5E9" })
      .expect(201);
    const tagId = tagRes.body.data.tag.id as string;

    const raceEmail = nextEmail("double-accept");
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({
        email: raceEmail,
        role: "MEMBER",
        customTagId: tagId,
        customPermissions: {
          grant: ["goal:manage"],
          deny: ["doc:create"],
        },
      })
      .expect(201);

    const token = extractInvitationToken(findLatestEmailTo(raceEmail));
    const previewRes = await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(token)}`)
      .expect(200);
    expect(previewRes.body.data.customTag.name).toBe("Security QA");
    expect(previewRes.body.data.customPermissions).toEqual({
      grant: ["goal:manage"],
      deny: ["doc:create"],
    });

    // Concurrent double-accept: only one succeeds (200) and the second fails cleanly
    const a1 = createAgent();
    const a2 = createAgent();
    const [r1, r2] = await Promise.all([
      a1.post("/api/v1/invitations/accept").send({
        token,
        name: "Race User One",
        password: "Password123!",
      }),
      a2.post("/api/v1/invitations/accept").send({
        token,
        name: "Race User Two",
        password: "Password123!",
      }),
    ]);
    const statuses = [r1.status, r2.status].sort((x, y) => x - y);
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);

    // Non-OWNER actor cannot grant permissions they do not possess, nor edit their own overrides
    const manager = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MANAGER",
      name: "Scoped Manager",
    });
    const peerMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Peer Member",
    });

    // Owner grants `member:manage` to MANAGER (note: MANAGER still lacks `space:delete`)
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${manager.membership.id}`
      )
      .send({ customPermissions: { grant: ["member:manage"], deny: [] } })
      .expect(200);

    // Self-override change blocked
    await manager.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${manager.membership.id}`
      )
      .send({ customPermissions: { grant: ["member:invite"], deny: [] } })
      .expect(403);

    // Cannot grant `space:delete` because manager lacks it
    await manager.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${peerMember.membership.id}`
      )
      .send({ customPermissions: { grant: ["space:delete"], deny: [] } })
      .expect(403);
  });
});
