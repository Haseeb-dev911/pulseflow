import { describe, expect, it } from "vitest";
import { CustomStatusModel } from "../../src/modules/custom-statuses/custom-status.model.js";
import { ListModel } from "../../src/modules/lists/list.model.js";
import { WorkspaceMembershipModel } from "../../src/modules/memberships/membership.model.js";
import { NotificationModel } from "../../src/modules/notifications/notification.model.js";
import { SpaceModel } from "../../src/modules/spaces/space.model.js";
import { UserModel } from "../../src/modules/users/user.model.js";
import { WorkspaceModel } from "../../src/modules/workspaces/workspace.model.js";
import {
  createVerifiedUser,
  createWorkspaceWithOwner,
  extractInvitationToken,
  extractVerificationData,
  findLatestEmailTo,
  nextEmail,
} from "../helpers/factories.js";
import { createAgent } from "../helpers/test-client.js";

describe("End-to-End Scenarios", () => {
  it("Scenario 1: New user signup -> email verification -> create workspace (OWNER) -> verify MongoDB records & snapshot", async () => {
    const agent = createAgent();
    const email = nextEmail("e2e-owner");
    const password = "OwnerPassword123!";

    // 1. Signup
    const signupRes = await agent
      .post("/api/v1/auth/signup")
      .send({
        name: "Elena Vance",
        email,
        password,
        title: "VP of Engineering",
      })
      .expect(201);
    expect(signupRes.body.data.user.emailVerified).toBe(false);

    // 2. Email verification via captured verification email
    const verificationMail = findLatestEmailTo(email);
    expect(verificationMail.subject).toContain("Verify");
    const { code } = extractVerificationData(verificationMail);

    const verifyRes = await agent
      .post("/api/v1/auth/verify-email")
      .send({ email, code })
      .expect(200);
    const userId = verifyRes.body.data.user.id as string;
    expect(verifyRes.body.data.user.emailVerified).toBe(true);

    // 3. Create workspace during onboarding
    const wsRes = await agent
      .post("/api/v1/workspaces")
      .send({
        name: "Vance Robotics",
        description: "Autonomous systems",
        initialSpace: { name: "Robotics Core" },
        initialList: { name: "Sprint 1" },
      })
      .expect(201);

    const { workspace, membership, defaultSpaceId, defaultListId } =
      wsRes.body.data;
    expect(membership.role).toBe("OWNER");

    // 4. Verify MongoDB records
    const [dbUser, dbWorkspace, dbMembership, dbStatuses, dbSpaces, dbLists] =
      await Promise.all([
        UserModel.findById(userId),
        WorkspaceModel.findById(workspace.id),
        WorkspaceMembershipModel.findOne({
          workspaceId: workspace.id,
          userId,
        }),
        CustomStatusModel.find({ workspaceId: workspace.id }),
        SpaceModel.find({ workspaceId: workspace.id }),
        ListModel.find({ workspaceId: workspace.id }),
      ]);

    expect(dbUser?.emailVerified).toBe(true);
    expect(dbUser?.hasCompletedOnboarding).toBe(true);
    expect(dbWorkspace?.ownerId.toString()).toBe(userId);
    expect(dbMembership?.role).toBe("OWNER");
    expect(dbMembership?.inviteStatus).toBe("ACTIVE");
    expect(dbStatuses).toHaveLength(4);
    expect(dbSpaces).toHaveLength(1);
    expect(dbSpaces[0]?._id.toString()).toBe(defaultSpaceId);
    expect(dbSpaces[0]?.name).toBe("Robotics Core");
    expect(dbLists).toHaveLength(1);
    expect(dbLists[0]?._id.toString()).toBe(defaultListId);
    expect(dbLists[0]?.name).toBe("Sprint 1");

    // 5. Fetch workspace snapshot
    const snapshotRes = await agent
      .get(`/api/v1/workspaces/${workspace.id}/snapshot`)
      .expect(200);

    expect(snapshotRes.body.data.workspace.id).toBe(workspace.id);
    expect(snapshotRes.body.data.members).toHaveLength(1);
    expect(snapshotRes.body.data.members[0].role).toBe("OWNER");
    expect(snapshotRes.body.data.spaces).toHaveLength(1);
    expect(snapshotRes.body.data.lists).toHaveLength(1);
    expect(snapshotRes.body.data.statuses).toHaveLength(4);
  });

  it("Scenario 2: OWNER invites new email as MEMBER -> branded email captured -> recipient previews & accepts -> creates account -> active MEMBER", async () => {
    const ctx = await createWorkspaceWithOwner({
      ownerName: "Workspace Founder",
      workspaceName: "Horizon Studio",
    });

    const inviteeEmail = nextEmail("e2e-newhire");

    // 1. OWNER invites new email as MEMBER
    const inviteRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: inviteeEmail, role: "MEMBER" })
      .expect(201);
    expect(inviteRes.body.data.invitation.status).toBe("PENDING");

    // 2. Branded invitation email captured in outbox
    const emailMsg = findLatestEmailTo(inviteeEmail);
    expect(emailMsg.html).toContain("Horizon Studio");
    expect(emailMsg.html).toContain("Workspace Founder");
    expect(emailMsg.html).toContain("MEMBER");
    const token = extractInvitationToken(emailMsg);

    // 3. Recipient previews invitation
    const recipientAgent = createAgent();
    const previewRes = await recipientAgent
      .get(`/api/v1/invitations/preview?token=${encodeURIComponent(token)}`)
      .expect(200);
    expect(previewRes.body.data.workspaceName).toBe("Horizon Studio");
    expect(previewRes.body.data.role).toBe("MEMBER");
    expect(previewRes.body.data.hasExistingAccount).toBe(false);

    // 4. Recipient accepts invite -> creates account & becomes active MEMBER
    const acceptRes = await recipientAgent
      .post("/api/v1/invitations/accept")
      .send({
        token,
        name: "Maya Lin",
        password: "MayaPassword123!",
      })
      .expect(200);

    const newUserId = acceptRes.body.data.user.id as string;
    expect(acceptRes.body.data.user.email).toBe(inviteeEmail);
    expect(acceptRes.body.data.user.emailVerified).toBe(true);
    expect(acceptRes.body.data.membership.role).toBe("MEMBER");
    expect(acceptRes.body.data.membership.inviteStatus).toBe("ACTIVE");

    // 5. Recipient can immediately access workspace snapshot & create a task
    const snapRes = await recipientAgent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/snapshot`)
      .expect(200);
    expect(snapRes.body.data.members).toHaveLength(2);

    const dbMember = await WorkspaceMembershipModel.findOne({
      workspaceId: ctx.workspace.id,
      userId: newUserId,
    });
    expect(dbMember?.role).toBe("MEMBER");
    expect(dbMember?.inviteStatus).toBe("ACTIVE");
  });

  it("Scenario 3: Existing user receives invitation -> logs in -> sees pending invite & notification -> accepts (and separate case for declines)", async () => {
    // Case A: Accept
    const ws1 = await createWorkspaceWithOwner({ workspaceName: "Orbital Inc" });
    const existingUser = await createVerifiedUser({
      name: "Devon Brooks",
      email: nextEmail("e2e-existing-accept"),
    });

    const inv1Res = await ws1.owner.agent
      .post(`/api/v1/workspaces/${ws1.workspace.id}/invitations`)
      .send({ email: existingUser.user.email, role: "MANAGER" })
      .expect(201);
    const inv1Id = inv1Res.body.data.invitation.id as string;

    // Existing user logs in with fresh agent
    const loginAgent1 = createAgent();
    await loginAgent1
      .post("/api/v1/auth/login")
      .send({ email: existingUser.user.email, password: existingUser.password })
      .expect(200);

    // Sees pendingInvitationCount on /auth/me & pending list
    const meRes = await loginAgent1.get("/api/v1/auth/me").expect(200);
    expect(meRes.body.data.pendingInvitationCount).toBe(1);

    const pendingRes = await loginAgent1
      .get("/api/v1/invitations/pending")
      .expect(200);
    expect(pendingRes.body.data.invitations).toHaveLength(1);
    expect(pendingRes.body.data.invitations[0].id).toBe(inv1Id);
    expect(pendingRes.body.data.invitations[0].role).toBe("MANAGER");

    // Sees WORKSPACE_INVITE notification stored for recipient
    const inviteNotif = await NotificationModel.findOne({
      workspaceId: ws1.workspace.id,
      recipientId: existingUser.user.id,
      type: "WORKSPACE_INVITE",
    });
    expect(inviteNotif).toBeTruthy();

    // Accepts invitation
    const acceptRes = await loginAgent1
      .post("/api/v1/invitations/accept")
      .send({ invitationId: inv1Id })
      .expect(200);
    expect(acceptRes.body.data.user.id).toBe(existingUser.user.id);
    expect(acceptRes.body.data.membership.role).toBe("MANAGER");
    expect(await UserModel.countDocuments({ email: existingUser.user.email })).toBe(1);

    const wsList = await loginAgent1.get("/api/v1/workspaces").expect(200);
    expect(wsList.body.data.workspaces).toHaveLength(1);
    expect(wsList.body.data.workspaces[0].myRole).toBe("MANAGER");

    // Case B: Decline
    const ws2 = await createWorkspaceWithOwner({ workspaceName: "Declined Corp" });
    const inv2Res = await ws2.owner.agent
      .post(`/api/v1/workspaces/${ws2.workspace.id}/invitations`)
      .send({ email: existingUser.user.email, role: "MEMBER" })
      .expect(201);
    const inv2Id = inv2Res.body.data.invitation.id as string;

    const pending2 = await loginAgent1
      .get("/api/v1/invitations/pending")
      .expect(200);
    expect(pending2.body.data.invitations).toHaveLength(1);

    await loginAgent1
      .post("/api/v1/invitations/decline")
      .send({ invitationId: inv2Id })
      .expect(200);

    // No membership created for ws2
    const ws2Membership = await WorkspaceMembershipModel.findOne({
      workspaceId: ws2.workspace.id,
      userId: existingUser.user.id,
    });
    expect(ws2Membership).toBeNull();
    await loginAgent1
      .get(`/api/v1/workspaces/${ws2.workspace.id}`)
      .expect(403);
  });
});
