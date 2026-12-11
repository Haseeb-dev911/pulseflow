import { describe, expect, it } from "vitest";
import { CustomStatusModel } from "../../src/modules/custom-statuses/custom-status.model.js";
import { ListModel } from "../../src/modules/lists/list.model.js";
import { WorkspaceMembershipModel } from "../../src/modules/memberships/membership.model.js";
import { NotificationModel } from "../../src/modules/notifications/notification.model.js";
import { SpaceModel } from "../../src/modules/spaces/space.model.js";
import {
  createTaskViaApi,
  createVerifiedUser,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
  nextEmail,
} from "../helpers/factories.js";

describe("Workspaces & Onboarding Integration", () => {
  it("creates workspace atomically with OWNER membership, 4 default statuses, default Space & List", async () => {
    const owner = await createVerifiedUser({ name: "Olivia Owner" });
    expect(owner.user.hasCompletedOnboarding).toBe(false);

    const createRes = await owner.agent.post("/api/v1/workspaces").send({
      name: "PulseCorp Labs",
      description: "Core product workspace",
      logoColor: "#14B8A6",
    });

    expect(createRes.status).toBe(201);
    const { workspace, membership, defaultSpaceId, defaultListId } =
      createRes.body.data;

    expect(workspace.name).toBe("PulseCorp Labs");
    expect(workspace.slug).toBe("pulsecorp-labs");
    expect(workspace.ownerId).toBe(owner.user.id);
    expect(workspace.defaultStatusIds).toHaveLength(4);
    expect(membership.role).toBe("OWNER");
    expect(membership.inviteStatus).toBe("ACTIVE");
    expect(defaultSpaceId).toBeTruthy();
    expect(defaultListId).toBeTruthy();

    // Verify DB records
    const dbMembership = await WorkspaceMembershipModel.findOne({
      workspaceId: workspace.id,
      userId: owner.user.id,
    });
    expect(dbMembership?.role).toBe("OWNER");

    const dbStatuses = await CustomStatusModel.find({
      workspaceId: workspace.id,
    }).sort({ order: 1 });
    expect(dbStatuses.map((s) => s.name)).toEqual([
      "To Do",
      "In Progress",
      "In Review",
      "Done",
    ]);

    const dbSpace = await SpaceModel.findById(defaultSpaceId);
    expect(dbSpace?.name).toBe("General");

    const dbList = await ListModel.findById(defaultListId);
    expect(dbList?.name).toBe("Getting Started");
    expect(dbList?.spaceId.toString()).toBe(defaultSpaceId);

    // User onboarding flag updated
    const meRes = await owner.agent.get("/api/v1/auth/me");
    expect(meRes.body.data.user.hasCompletedOnboarding).toBe(true);
  });

  it("supports initialSpace and initialList overrides without creating duplicate default spaces", async () => {
    const owner = await createVerifiedUser({ name: "Custom Onboarding" });

    const res = await owner.agent.post("/api/v1/workspaces").send({
      name: "Engineering Hub",
      initialSpace: { name: "Platform Core", color: "#8B5CF6", icon: "Cpu" },
      initialList: { name: "Sprint Backlog" },
    });

    expect(res.status).toBe(201);
    const { workspace, defaultSpaceId, defaultListId } = res.body.data;

    const spaces = await SpaceModel.find({ workspaceId: workspace.id });
    expect(spaces).toHaveLength(1);
    expect(spaces[0]?._id.toString()).toBe(defaultSpaceId);
    expect(spaces[0]?.name).toBe("Platform Core");
    expect(spaces[0]?.color).toBe("#8B5CF6");
    expect(spaces[0]?.icon).toBe("Cpu");

    const lists = await ListModel.find({ workspaceId: workspace.id });
    expect(lists).toHaveLength(1);
    expect(lists[0]?._id.toString()).toBe(defaultListId);
    expect(lists[0]?.name).toBe("Sprint Backlog");
  });

  it("lists, gets, updates, and deletes workspaces (OWNER only for delete)", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Alpha Team" });
    const admin = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "ADMIN",
      name: "Admin User",
    });

    const listRes = await admin.agent.get("/api/v1/workspaces");
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.workspaces).toHaveLength(1);
    expect(listRes.body.data.workspaces[0].myRole).toBe("ADMIN");

    const getRes = await admin.agent.get(`/api/v1/workspaces/${ctx.workspace.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.workspace.name).toBe("Alpha Team");

    const updateRes = await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}`)
      .send({ name: "Alpha Team Renamed", plan: "PRO" });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.workspace.name).toBe("Alpha Team Renamed");
    expect(updateRes.body.data.workspace.plan).toBe("PRO");

    // ADMIN cannot delete workspace
    await admin.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(403);

    // OWNER can delete workspace
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(200);

    await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(404);
  });

  it("transfers ownership (OWNER only) and demotes previous OWNER to ADMIN", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Transfer Co" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Future Owner",
    });

    // Non-owner cannot transfer ownership
    await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/transfer-ownership`)
      .send({ targetUserId: member.user.id })
      .expect(403);

    // OWNER transfers ownership to active member
    const transferRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/transfer-ownership`)
      .send({ targetUserId: member.user.id });

    expect(transferRes.status).toBe(200);
    expect(transferRes.body.data.workspace.ownerId).toBe(member.user.id);

    // Previous owner is now ADMIN and cannot delete workspace
    const prevOwnerWorkspaces = await ctx.owner.agent.get("/api/v1/workspaces");
    expect(prevOwnerWorkspaces.body.data.workspaces[0].myRole).toBe("ADMIN");
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(403);

    // New owner has OWNER role and can delete workspace
    const newOwnerWorkspaces = await member.agent.get("/api/v1/workspaces");
    expect(newOwnerWorkspaces.body.data.workspaces[0].myRole).toBe("OWNER");
    await member.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(200);
  });

  it("filters workspace snapshot by private space ACL, recipient notifications, and visible recentComments", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Snapshot Org" });
    const memberA = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Member A",
      email: nextEmail("member-a"),
    });
    const memberB = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Member B",
      email: nextEmail("member-b"),
    });

    // Create private space accessible only to owner and memberA
    const privateSpaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({
        name: "Secret Ops",
        isPrivate: true,
        memberIds: [memberA.user.id],
      })
      .expect(201);
    const privateSpaceId = privateSpaceRes.body.data.space.id as string;

    const privateListRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({ spaceId: privateSpaceId, name: "Secret List" })
      .expect(201);
    const privateListId = privateListRes.body.data.list.id as string;

    // Task & comment in public default space
    const publicTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Public Task",
      assigneeIds: [memberA.user.id],
    });
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${publicTask.id}/comments`)
      .send({ body: "Public comment", mentions: [memberA.user.id] })
      .expect(201);

    // Task & comment in private space
    const privateTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: privateListId,
      title: "Private Task",
    });
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${privateTask.id}/comments`)
      .send({ body: "Top secret comment" })
      .expect(201);

    // Create a notification specifically for memberB
    await NotificationModel.create({
      workspaceId: ctx.workspace.id,
      recipientId: memberB.user.id,
      actorId: ctx.owner.user.id,
      type: "DUE_SOON",
      title: "Member B only",
      message: "For B only",
      entityType: "TASK",
      entityId: publicTask.id,
    });

    // Snapshot for memberA sees private space, private task, private comment, and only memberA notifications
    const snapA = await memberA.agent.get(
      `/api/v1/workspaces/${ctx.workspace.id}/snapshot`
    );
    expect(snapA.status).toBe(200);
    const snapASpaceIds = (snapA.body.data.spaces as Array<{ id: string }>).map(
      (s) => s.id
    );
    expect(snapASpaceIds).toContain(privateSpaceId);
    const snapAComments = snapA.body.data.recentComments as Array<{
      body: string;
    }>;
    expect(snapAComments.some((c) => c.body === "Top secret comment")).toBe(true);
    const snapANotifs = snapA.body.data.notifications as Array<{
      recipientId: string;
    }>;
    expect(snapANotifs.length).toBeGreaterThan(0);
    expect(snapANotifs.every((n) => n.recipientId === memberA.user.id)).toBe(
      true
    );

    // Snapshot for memberB hides private space, private list, private task, private comment, and only shows memberB notifications
    const snapB = await memberB.agent.get(
      `/api/v1/workspaces/${ctx.workspace.id}/snapshot`
    );
    expect(snapB.status).toBe(200);
    const snapBSpaceIds = (snapB.body.data.spaces as Array<{ id: string }>).map(
      (s) => s.id
    );
    expect(snapBSpaceIds).not.toContain(privateSpaceId);
    expect(
      (snapB.body.data.lists as Array<{ id: string }>).some(
        (l) => l.id === privateListId
      )
    ).toBe(false);
    expect(
      (snapB.body.data.tasks as Array<{ id: string }>).some(
        (t) => t.id === privateTask.id
      )
    ).toBe(false);
    expect(
      (snapB.body.data.recentComments as Array<{ body: string }>).some(
        (c) => c.body === "Top secret comment"
      )
    ).toBe(false);
    const snapBNotifs = snapB.body.data.notifications as Array<{
      recipientId: string;
      title: string;
    }>;
    expect(snapBNotifs.every((n) => n.recipientId === memberB.user.id)).toBe(
      true
    );
    expect(snapBNotifs.some((n) => n.title === "Member B only")).toBe(true);
  });
});
