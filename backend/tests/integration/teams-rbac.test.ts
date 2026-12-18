import { describe, expect, it } from "vitest";
import {
  createTaskViaApi,
  createVerifiedUser,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Teams & RBAC Integration", () => {
  it("enforces full RBAC across OWNER, ADMIN, MANAGER, MEMBER, and GUEST", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "RBAC Org" });

    const admin = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "ADMIN",
      name: "Admin User",
    });
    const manager = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MANAGER",
      name: "Manager User",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Member User",
    });
    const guest = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "GUEST",
      name: "Guest User",
    });

    // GUEST: can view workspace/spaces/tasks/docs/dashboards/goals and create comments, cannot view members or create tasks
    await guest.agent.get(`/api/v1/workspaces/${ctx.workspace.id}`).expect(200);
    await guest.agent.get(`/api/v1/workspaces/${ctx.workspace.id}/spaces`).expect(200);
    await guest.agent.get(`/api/v1/workspaces/${ctx.workspace.id}/tasks`).expect(200);
    await guest.agent.get(`/api/v1/workspaces/${ctx.workspace.id}/members`).expect(403);
    await guest.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({ listId: ctx.defaultListId, title: "Guest Task" })
      .expect(403);

    const task = await createTaskViaApi({
      agent: member.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Member Created Task",
    });

    // GUEST can comment
    await guest.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments`)
      .send({ body: "Guest feedback" })
      .expect(201);

    // MEMBER: can view members, create/update/assign tasks, track own time, create docs; cannot delete tasks, manage teams, or create spaces
    await member.agent.get(`/api/v1/workspaces/${ctx.workspace.id}/members`).expect(200);
    await member.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(403);
    await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({ name: "Rogue Team", leadId: member.user.id })
      .expect(403);
    await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Member Space" })
      .expect(403);

    // MANAGER: can manage teams, create spaces, delete tasks, create dashboards/goals/forms; cannot manage workspace, invite members, or delete spaces
    await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Manager Space" })
      .expect(201)
      .then(async (res) => {
        const spaceId = res.body.data.space.id as string;
        await manager.agent
          .delete(`/api/v1/workspaces/${ctx.workspace.id}/spaces/${spaceId}`)
          .expect(403);
      });
    await manager.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}`)
      .send({ name: "Hacked Name" })
      .expect(403);
    await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/invitations`)
      .send({ email: "blocked@example.com", role: "MEMBER" })
      .expect(403);
    // Creator/owner guard still blocks deleting another user's task, while task:delete allows MANAGER to delete own task
    await manager.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(403);
    const managerTask = await createTaskViaApi({
      agent: manager.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Manager Created Task",
    });
    await manager.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${managerTask.id}`)
      .expect(200);
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);

    // ADMIN: can manage workspace, invite/manage members, delete spaces; cannot delete workspace
    await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}`)
      .send({ description: "Updated by Admin" })
      .expect(200);
    await admin.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(403);

    // OWNER: can delete workspace
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(200);
  });

  it("protects OWNER from ADMIN demotion/deactivation/removal and prevents promoting anyone to OWNER", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Owner Guard Org" });
    const admin = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "ADMIN",
      name: "Workspace Admin",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Regular Member",
    });

    // ADMIN cannot demote OWNER
    await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/members/${ctx.owner.user.id}`)
      .send({ role: "MEMBER" })
      .expect(403);

    // ADMIN cannot deactivate OWNER
    await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/members/${ctx.owner.user.id}`)
      .send({ inviteStatus: "DEACTIVATED" })
      .expect(403);

    // ADMIN cannot remove OWNER
    await admin.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/members/${ctx.owner.user.id}`)
      .expect(403);

    // ADMIN cannot promote a member to OWNER
    await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/members/${member.user.id}`)
      .send({ role: "OWNER" })
      .expect(403);

    // ADMIN CAN update member role and remove member
    const promoteRes = await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/members/${member.user.id}`)
      .send({ role: "MANAGER" })
      .expect(200);
    expect(promoteRes.body.data.member.role).toBe("MANAGER");

    await admin.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/members/${member.user.id}`)
      .expect(200);
  });

  it("enforces active workspace members for team leadId & memberIds on create/update/delete", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Teams Org" });
    const manager = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MANAGER",
      name: "Team Lead",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Team Member",
    });
    const outsider = await createVerifiedUser({ name: "Outsider User" });

    // Outsider as leadId -> 400 CROSS_TENANT_REFERENCE
    const badLeadRes = await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Invalid Lead Team",
        leadId: outsider.user.id,
        memberIds: [member.user.id],
      });
    expect(badLeadRes.status).toBe(400);
    expect(badLeadRes.body.code).toBe("CROSS_TENANT_REFERENCE");

    // Outsider in memberIds -> 400 CROSS_TENANT_REFERENCE
    const badMemberRes = await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Invalid Member Team",
        leadId: manager.user.id,
        memberIds: [outsider.user.id],
      });
    expect(badMemberRes.status).toBe(400);
    expect(badMemberRes.body.code).toBe("CROSS_TENANT_REFERENCE");

    // Valid team create
    const createTeamRes = await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Backend Platform",
        description: "API & DB engineering",
        color: "#14B8A6",
        leadId: manager.user.id,
        memberIds: [member.user.id],
      })
      .expect(201);
    const teamId = createTeamRes.body.data.team.id as string;
    expect(createTeamRes.body.data.team.memberIds).toContain(manager.user.id);
    expect(createTeamRes.body.data.team.memberIds).toContain(member.user.id);

    // Duplicate team name -> 409
    await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Backend Platform",
        leadId: manager.user.id,
      })
      .expect(409);

    // Update team rejects outsider
    await manager.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/teams/${teamId}`)
      .send({ memberIds: [outsider.user.id] })
      .expect(400);

    // Valid update
    const updatedTeamRes = await manager.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/teams/${teamId}`)
      .send({ name: "Core Platform", memberIds: [ctx.owner.user.id, member.user.id] })
      .expect(200);
    expect(updatedTeamRes.body.data.team.name).toBe("Core Platform");

    // Delete team
    await manager.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/teams/${teamId}`)
      .expect(200);

    const listAfterDelete = await manager.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .expect(200);
    expect(listAfterDelete.body.data.teams).toHaveLength(0);
  });

  it("enforces MANAGER team-scoped time tracking visibility", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Manager Scope Org" });
    const manager = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MANAGER",
      name: "Scoped Manager",
    });
    const teamMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "In Team Member",
    });
    const otherMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Other Team Member",
    });

    await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Alpha Squad",
        leadId: manager.user.id,
        memberIds: [teamMember.user.id],
      })
      .expect(201);

    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Tracked Work",
    });

    await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({ taskId: task.id, durationMinutes: 25, description: "Manager log" })
      .expect(201);

    await teamMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({ taskId: task.id, durationMinutes: 40, description: "Team member log" })
      .expect(201);

    await otherMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({ taskId: task.id, durationMinutes: 60, description: "Other member log" })
      .expect(201);

    // Manager sees own + led team member's entries, NOT otherMember's
    const managerEntriesRes = await manager.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .expect(200);
    const managerEntryUserIds = (
      managerEntriesRes.body.data as Array<{ userId: string }>
    ).map((e) => e.userId);
    expect(managerEntryUserIds).toContain(manager.user.id);
    expect(managerEntryUserIds).toContain(teamMember.user.id);
    expect(managerEntryUserIds).not.toContain(otherMember.user.id);

    // Filtering explicitly by otherMember's userId -> 403
    await manager.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/time-entries?userId=${otherMember.user.id}`
      )
      .expect(403);

    // OWNER sees all 3 entries
    const ownerEntriesRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .expect(200);
    expect(ownerEntriesRes.body.data).toHaveLength(3);
  });
});
