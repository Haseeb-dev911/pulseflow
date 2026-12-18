import { describe, expect, it } from "vitest";
import { UserModel } from "../../src/modules/users/user.model.js";
import {
  createVerifiedUser,
  createWorkspaceWithOwner,
  extractInvitationToken,
  findLatestEmailTo,
  inviteAndAcceptNewMember,
  nextEmail,
} from "../helpers/factories.js";
import { createAgent } from "../helpers/test-client.js";

describe("Invitations Integration", () => {
  it("allows OWNER and ADMIN to invite ADMIN, MANAGER, MEMBER, and GUEST, and rejects OWNER role", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Invite Org" });
    const admin = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "ADMIN",
      name: "Admin Inviter",
    });

    // Reject inviting OWNER
    const ownerInviteRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: nextEmail("owner-role"), role: "OWNER" });
    expect(ownerInviteRes.status).toBe(400);

    // ADMIN can invite MANAGER, MEMBER, GUEST, ADMIN
    const roles = ["ADMIN", "MANAGER", "MEMBER", "GUEST"] as const;
    for (const role of roles) {
      const res = await admin.agent
        .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
        .send({ email: nextEmail(role.toLowerCase()), role });
      expect(res.status).toBe(201);
      expect(res.body.data.invitation.role).toBe(role);
      expect(res.body.data.invitation).not.toHaveProperty("tokenHash");
    }

    // List workspace invitations
    const listRes = await ctx.owner.agent.get(
      `/api/v1/workspaces/${ctx.workspace.id}/invitations`
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.invitations.length).toBeGreaterThanOrEqual(5);
  });

  it("rejects inviting an already-active member (409 ALREADY_MEMBER) and duplicate pending invite (409)", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Dup Invite Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Existing Member",
    });

    const alreadyMemberRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: member.user.email, role: "MEMBER" });
    expect(alreadyMemberRes.status).toBe(409);
    expect(alreadyMemberRes.body.code).toBe("ALREADY_MEMBER");

    const pendingEmail = nextEmail("pending-dup");
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: pendingEmail, role: "MEMBER" })
      .expect(201);

    const dupPendingRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: pendingEmail, role: "ADMIN" });
    expect(dupPendingRes.status).toBe(409);
  });

  it("rotates token on resend and cancels on revoke", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Resend Org" });
    const email = nextEmail("rotate");

    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email, role: "MEMBER" })
      .expect(201);
    const invitationId = createRes.body.data.invitation.id as string;
    const oldToken = extractInvitationToken(findLatestEmailTo(email));

    // Resend rotates token
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/invitations/${invitationId}/resend`
      )
      .expect(200);
    const newToken = extractInvitationToken(findLatestEmailTo(email));
    expect(newToken).not.toBe(oldToken);

    // Old token no longer previews
    await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(oldToken)}`)
      .expect(404);

    // New token previews cleanly
    const previewRes = await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(newToken)}`)
      .expect(200);
    expect(previewRes.body.data.status).toBe("PENDING");

    // Revoke cancels invitation
    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/invitations/${invitationId}`
      )
      .expect(200);

    const afterRevokePreview = await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(newToken)}`)
      .expect(200);
    expect(afterRevokePreview.body.data.status).toBe("REVOKED");

    await createAgent()
      .post("/api/v1/invitations/accept")
      .send({ token: newToken, name: "Late Joiner", password: "Password123!" })
      .expect(400);
  });

  it("returns safe preview metadata and lets a new user accept with team assignment", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Preview Org" });
    const teamRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Core Squad",
        leadId: ctx.owner.user.id,
        memberIds: [ctx.owner.user.id],
      })
      .expect(201);
    const teamId = teamRes.body.data.team.id as string;

    const inviteEmail = nextEmail("new-hire");
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: inviteEmail, role: "MANAGER", teamIds: [teamId] })
      .expect(201);

    const token = extractInvitationToken(findLatestEmailTo(inviteEmail));

    const previewRes = await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(token)}`)
      .expect(200);

    expect(previewRes.body.data.workspaceName).toBe("Preview Org");
    expect(previewRes.body.data.inviterName).toBe(ctx.owner.user.name);
    expect(previewRes.body.data.role).toBe("MANAGER");
    expect(previewRes.body.data.hasExistingAccount).toBe(false);
    expect(previewRes.body.data.maskedEmail).toMatch(/\*\*\*.*@/);
    expect(previewRes.body.data.maskedEmail).not.toBe(inviteEmail);
    expect(previewRes.body.data).not.toHaveProperty("token");
    expect(previewRes.body.data).not.toHaveProperty("tokenHash");

    const recipientAgent = createAgent();
    const acceptRes = await recipientAgent
      .post("/api/v1/invitations/accept")
      .send({
        token,
        name: "New Manager",
        password: "Password123!",
      })
      .expect(200);

    expect(acceptRes.body.data.user.email).toBe(inviteEmail);
    expect(acceptRes.body.data.user.emailVerified).toBe(true);
    expect(acceptRes.body.data.membership.role).toBe("MANAGER");
    expect(acceptRes.body.data.membership.inviteStatus).toBe("ACTIVE");
    expect(acceptRes.body.data.membership.teamIds).toContain(teamId);
    expect(typeof acceptRes.body.data.csrfToken).toBe("string");

    // Authenticated session works immediately
    const meRes = await recipientAgent.get("/api/v1/auth/me").expect(200);
    expect(meRes.body.data.user.email).toBe(inviteEmail);
  });

  it("preserves existing account when accepting via invitationId or token, and enforces email match (403)", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Existing User Org" });
    const existingUser = await createVerifiedUser({ name: "Existing Jane" });
    const wrongUser = await createVerifiedUser({ name: "Wrong Bob" });

    // 1. Accept via invitationId
    const inv1Res = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: existingUser.user.email, role: "MEMBER" })
      .expect(201);
    const inv1Id = inv1Res.body.data.invitation.id as string;
    const token1 = extractInvitationToken(
      findLatestEmailTo(existingUser.user.email)
    );

    // Preview shows hasExistingAccount = true
    const previewRes = await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(token1)}`)
      .expect(200);
    expect(previewRes.body.data.hasExistingAccount).toBe(true);

    // Unauthenticated accept for existing account is blocked with 409 EMAIL_EXISTS
    const unauthAccept = await createAgent()
      .post("/api/v1/invitations/accept")
      .send({
        token: token1,
        name: "Hijack Attempt",
        password: "NewPassword123!",
      });
    expect(unauthAccept.status).toBe(409);
    expect(unauthAccept.body.code).toBe("EMAIL_EXISTS");

    // Wrong authenticated user gets 403
    await wrongUser.agent
      .post("/api/v1/invitations/accept")
      .send({ invitationId: inv1Id })
      .expect(403);

    // Correct existing user sees pending invite and accepts via invitationId
    const pendingRes = await existingUser.agent
      .get("/api/v1/invitations/pending")
      .expect(200);
    expect(pendingRes.body.data.invitations).toHaveLength(1);
    expect(pendingRes.body.data.invitations[0].id).toBe(inv1Id);

    const acceptRes = await existingUser.agent
      .post("/api/v1/invitations/accept")
      .send({ invitationId: inv1Id })
      .expect(200);
    expect(acceptRes.body.data.user.id).toBe(existingUser.user.id);
    expect(acceptRes.body.data.membership.role).toBe("MEMBER");

    // Verify account was not duplicated
    const userCount = await UserModel.countDocuments({
      email: existingUser.user.email,
    });
    expect(userCount).toBe(1);

    // 2. Existing user in a second workspace can also accept via token while authenticated
    const ctx2 = await createWorkspaceWithOwner({ workspaceName: "Second Org" });
    await ctx2.owner.agent
      .post(`/api/v1/workspaces/${ctx2.workspace.id}/invitations`)
      .send({ email: existingUser.user.email, role: "GUEST" })
      .expect(201);
    const token2 = extractInvitationToken(
      findLatestEmailTo(existingUser.user.email)
    );

    const acceptByTokenRes = await existingUser.agent
      .post("/api/v1/invitations/accept")
      .send({ token: token2 })
      .expect(200);
    expect(acceptByTokenRes.body.data.membership.role).toBe("GUEST");
  });

  it("supports declining invitations via token or authenticated invitationId and rejects mismatched email", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Decline Org" });
    const existingUser = await createVerifiedUser({ name: "Declining User" });
    const wrongUser = await createVerifiedUser({ name: "Other User" });

    // Decline unauthenticated via token
    const guestEmail = nextEmail("decline-token");
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: guestEmail, role: "GUEST" })
      .expect(201);
    const token1 = extractInvitationToken(findLatestEmailTo(guestEmail));

    await createAgent()
      .post("/api/v1/invitations/decline")
      .send({ token: token1 })
      .expect(200);

    const preview1 = await createAgent()
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(token1)}`)
      .expect(200);
    expect(preview1.body.data.status).toBe("DECLINED");

    // Decline authenticated via invitationId (and reject mismatch)
    const inv2Res = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: existingUser.user.email, role: "MEMBER" })
      .expect(201);
    const inv2Id = inv2Res.body.data.invitation.id as string;

    await wrongUser.agent
      .post("/api/v1/invitations/decline")
      .send({ invitationId: inv2Id })
      .expect(403);

    await existingUser.agent
      .post("/api/v1/invitations/decline")
      .send({ invitationId: inv2Id })
      .expect(200);

    const pendingAfter = await existingUser.agent
      .get("/api/v1/invitations/pending")
      .expect(200);
    expect(pendingAfter.body.data.invitations).toHaveLength(0);
  });
});
