import { describe, expect, it } from "vitest";
import { TimeEntryModel } from "../../src/modules/time-tracking/time-entry.model.js";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Time Tracking Integration", () => {
  it("starts a timer, enforces max 1 active timer per user/workspace (409 ACTIVE_TIMER_EXISTS), and computes duration on stop", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Timer Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Timer Member",
    });

    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Build Time Tracker",
    });

    // Initially no active timer
    const initialActive = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/active`)
      .expect(200);
    expect(initialActive.body.data.timeEntry).toBeNull();

    // Start timer
    const startRes = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/start`)
      .send({
        taskId: task.id,
        description: "Implementing API",
        billable: true,
      })
      .expect(201);
    const entryId = startRes.body.data.timeEntry.id as string;
    expect(startRes.body.data.timeEntry.endedAt).toBeNull();

    // Starting a second timer while one is active -> 409 ACTIVE_TIMER_EXISTS
    const dupStart = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/start`)
      .send({ taskId: task.id, description: "Second timer" });
    expect(dupStart.status).toBe(409);
    expect(dupStart.body.code).toBe("ACTIVE_TIMER_EXISTS");

    // Backdate startedAt by 45 minutes in DB to verify server-calculated duration
    await TimeEntryModel.updateOne(
      { _id: entryId },
      { $set: { startedAt: new Date(Date.now() - 45 * 60 * 1000) } }
    );

    // Stop timer
    const stopRes = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/${entryId}/stop`)
      .expect(200);
    expect(stopRes.body.data.timeEntry.endedAt).toBeTruthy();
    expect(stopRes.body.data.timeEntry.durationMinutes).toBeGreaterThanOrEqual(44);
    expect(stopRes.body.data.timeEntry.durationMinutes).toBeLessThanOrEqual(46);

    // Task.loggedMinutes updated via sum
    const taskRes = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskRes.body.data.task.loggedMinutes).toBe(
      stopRes.body.data.timeEntry.durationMinutes
    );

    // Stopping an already stopped timer returns 400
    await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/${entryId}/stop`)
      .expect(400);
  });

  it("supports manual entry, update, delete, and recomputes Task.loggedMinutes", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Manual Time Org" });
    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Manual Logging Task",
    });

    const endedAt = new Date();
    const startedAt = new Date(endedAt.getTime() - 90 * 60 * 1000);

    const manual1 = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({
        taskId: task.id,
        description: "Design review",
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        billable: false,
      })
      .expect(201);
    const entry1Id = manual1.body.data.timeEntry.id as string;
    expect(manual1.body.data.timeEntry.durationMinutes).toBe(90);

    const manual2 = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({
        taskId: task.id,
        description: "Quick sync",
        durationMinutes: 30,
      })
      .expect(201);
    const entry2Id = manual2.body.data.timeEntry.id as string;
    expect(manual2.body.data.timeEntry.durationMinutes).toBe(30);

    // Task loggedMinutes = 90 + 30 = 120
    let taskRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskRes.body.data.task.loggedMinutes).toBe(120);

    // Update entry2 durationMinutes to 45 -> Task.loggedMinutes = 135
    const updRes = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/${entry2Id}`)
      .send({ durationMinutes: 45, description: "Extended sync" })
      .expect(200);
    expect(updRes.body.data.timeEntry.durationMinutes).toBe(45);

    taskRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskRes.body.data.task.loggedMinutes).toBe(135);

    // Delete entry1 -> Task.loggedMinutes = 45
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/time-entries/${entry1Id}`)
      .expect(200);

    taskRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskRes.body.data.task.loggedMinutes).toBe(45);
  });

  it("enforces RBAC and MANAGER team-scoped visibility on time entries", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Time RBAC Org" });
    const manager = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MANAGER",
      name: "Time Manager",
    });
    const memberInTeam = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Team Member",
    });
    const memberOutside = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Outside Member",
    });
    const guest = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "GUEST",
      name: "Guest User",
    });

    await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/teams`)
      .send({
        name: "Delivery Team",
        leadId: manager.user.id,
        memberIds: [memberInTeam.user.id],
      })
      .expect(201);

    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "RBAC Time Task",
    });

    // GUEST cannot track or view time entries (403)
    await guest.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .expect(403);
    await guest.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({ taskId: task.id, durationMinutes: 15 })
      .expect(403);

    const entryTeam = await memberInTeam.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({ taskId: task.id, durationMinutes: 20 })
      .expect(201);
    const entryOutside = await memberOutside.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .send({ taskId: task.id, durationMinutes: 35 })
      .expect(201);

    // MEMBER only sees own time entries and cannot query another user's entries or mutate another user's entry
    const memberList = await memberInTeam.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .expect(200);
    expect(memberList.body.data).toHaveLength(1);
    expect(memberList.body.data[0].id).toBe(entryTeam.body.data.timeEntry.id);

    await memberInTeam.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/time-entries?userId=${memberOutside.user.id}`
      )
      .expect(403);
    await memberInTeam.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/time-entries/${entryOutside.body.data.timeEntry.id}`
      )
      .send({ durationMinutes: 99 })
      .expect(403);

    // MANAGER sees led team member's entry, not outside member's entry
    const managerList = await manager.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .expect(200);
    const visibleIds = (managerList.body.data as Array<{ id: string }>).map(
      (e) => e.id
    );
    expect(visibleIds).toContain(entryTeam.body.data.timeEntry.id);
    expect(visibleIds).not.toContain(entryOutside.body.data.timeEntry.id);

    // OWNER sees all entries
    const ownerList = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/time-entries`)
      .expect(200);
    expect(ownerList.body.data).toHaveLength(2);
  });
});
