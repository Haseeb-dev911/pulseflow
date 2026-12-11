import { describe, expect, it } from "vitest";
import { ActivityLogModel } from "../../src/modules/activity-logs/activity-log.model.js";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Engagement Modules (Notifications, ActivityLogs, Search, Dashboards, Docs, Goals, Forms)", () => {
  it("supports Notifications list, mark-read, and mark-all-read scoped to recipient", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Notify Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Notified Member",
    });

    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Alert Task",
      assigneeIds: [member.user.id],
    });

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments`)
      .send({ body: "Ping @Notified", mentions: [member.user.id] })
      .expect(201);

    const listRes = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/notifications?isRead=false`)
      .expect(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(2);
    const firstId = listRes.body.data[0].id as string;

    // Owner cannot mark member's notification as read
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/notifications/${firstId}/read`
      )
      .expect(403);

    // Member marks one notification as read
    const readOne = await member.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/notifications/${firstId}/read`
      )
      .expect(200);
    expect(readOne.body.data.notification.isRead).toBe(true);

    // Mark all read
    const markAll = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/notifications/mark-all-read`)
      .expect(200);
    expect(markAll.body.data.updatedCount).toBeGreaterThanOrEqual(1);

    const unreadAfter = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/notifications?isRead=false`)
      .expect(200);
    expect(unreadAfter.body.data).toHaveLength(0);
  });

  it("serves immutable ActivityLogs via GET and rejects HTTP mutations and Mongoose mutations", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Audit Org" });
    await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Audited Task",
    });

    const listRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/activity-logs?entityType=TASK`)
      .expect(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
    const logId = listRes.body.data[0].id as string;

    // HTTP mutations are unavailable (404)
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/activity-logs/${logId}`)
      .send({ summary: "Tampered" })
      .expect(404);
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/activity-logs/${logId}`)
      .expect(404);

    // Mongoose model hooks reject updates and deletes
    await expect(
      ActivityLogModel.updateOne(
        { _id: logId },
        { $set: { summary: "Tampered" } }
      ).exec()
    ).rejects.toThrow(/immutable/i);

    await expect(
      ActivityLogModel.deleteOne({ _id: logId }).exec()
    ).rejects.toThrow(/immutable/i);

    await expect(
      ActivityLogModel.findOneAndUpdate(
        { _id: logId },
        { $set: { summary: "Tampered" } }
      ).exec()
    ).rejects.toThrow(/immutable/i);
  });

  it("filters Search results by role permissions and private space ACL", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Search Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Search Member",
    });
    const guest = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "GUEST",
      name: "Search Guest",
    });

    // Public task & doc
    await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Nebula Public Task",
    });
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({ title: "Nebula Public Doc", content: "Shared knowledge" })
      .expect(201);

    // Private space + task + doc (member is NOT added)
    const privSpaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Nebula Secret Space", isPrivate: true })
      .expect(201);
    const privSpaceId = privSpaceRes.body.data.space.id as string;

    const privListRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({ spaceId: privSpaceId, name: "Nebula Secret List" })
      .expect(201);

    await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: privListRes.body.data.list.id,
      title: "Nebula Secret Task",
    });

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        spaceId: privSpaceId,
        title: "Nebula Secret Doc",
        content: "Private",
      })
      .expect(201);

    // OWNER finds both public & private items
    const ownerSearch = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    expect(ownerSearch.body.data.tasks).toHaveLength(2);
    expect(ownerSearch.body.data.docs).toHaveLength(2);
    expect(ownerSearch.body.data.spaces).toHaveLength(1);

    // MEMBER only finds public items (private space hidden)
    const memberSearch = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    expect(memberSearch.body.data.tasks).toHaveLength(1);
    expect(memberSearch.body.data.tasks[0].title).toBe("Nebula Public Task");
    expect(memberSearch.body.data.docs).toHaveLength(1);
    expect(memberSearch.body.data.spaces).toHaveLength(0);

    // GUEST lacks member:view -> members array is empty even when searching member name
    const guestSearch = await guest.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Search`)
      .expect(200);
    expect(guestSearch.body.data.members).toHaveLength(0);
  });

  it("supports Dashboards & Widgets CRUD", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Dash Org" });

    const createDash = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/dashboards`)
      .send({
        name: "Executive Overview",
        description: "Sprint KPIs",
        isShared: true,
        widgets: [
          {
            title: "Open Tasks",
            type: "KPI_SUMMARY",
            layout: { colSpan: 2, rowSpan: 1, order: 0 },
            config: { spaceId: ctx.defaultSpaceId, metricLabel: "Tasks" },
          },
        ],
      })
      .expect(201);
    const dashboardId = createDash.body.data.id as string;
    expect(createDash.body.data.widgets).toHaveLength(1);

    // Add widget
    const addWidget = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/dashboards/${dashboardId}/widgets`
      )
      .send({
        title: "Status Breakdown",
        type: "TASK_STATUS_BREAKDOWN",
        layout: { colSpan: 2, rowSpan: 1, order: 1 },
      })
      .expect(201);
    expect(addWidget.body.data.widgets).toHaveLength(2);
    const secondWidgetId = addWidget.body.data.widgets[1].id as string;

    // Update widget & dashboard
    const updWidget = await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/dashboards/${dashboardId}/widgets/${secondWidgetId}`
      )
      .send({ title: "Updated Breakdown" })
      .expect(200);
    expect(updWidget.body.data.widgets[1].title).toBe("Updated Breakdown");

    const updDash = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/dashboards/${dashboardId}`)
      .send({ isPinned: true })
      .expect(200);
    expect(updDash.body.data.isPinned).toBe(true);

    // Delete widget & dashboard
    const delWidget = await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/dashboards/${dashboardId}/widgets/${secondWidgetId}`
      )
      .expect(200);
    expect(delWidget.body.data.widgets).toHaveLength(1);

    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/dashboards/${dashboardId}`)
      .expect(200);
  });

  it("supports Documents, Goals, and Forms + FormSubmission creating mapped Task", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "DocsGoalsForms Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Form Submitter",
    });

    // Documents CRUD
    const docCreate = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        spaceId: ctx.defaultSpaceId,
        title: "Architecture Runbook",
        excerpt: "API guide",
        content: "# Runbook\nDetails here.",
        tags: ["eng"],
      })
      .expect(201);
    const docId = docCreate.body.data.id as string;

    await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .expect(200);
    const docUpd = await member.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .send({ title: "Architecture Runbook v2", isPinned: true })
      .expect(200);
    expect(docUpd.body.data.isPinned).toBe(true);
    await member.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .expect(200);

    // Goals CRUD
    const linkedTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Goal Milestone Task",
    });

    const goalCreate = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/goals`)
      .send({
        spaceId: ctx.defaultSpaceId,
        title: "Ship PulseFlow v1",
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        progressPercent: 40,
        linkedTaskIds: [linkedTask.id],
        keyResults: [
          { title: "Pass 100% E2E tests", currentValue: 2, targetValue: 3, unit: "tests" },
        ],
      })
      .expect(201);
    const goalId = goalCreate.body.data.id as string;
    expect(goalCreate.body.data.keyResults).toHaveLength(1);

    const goalUpd = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/goals/${goalId}`)
      .send({ status: "COMPLETED", progressPercent: 100 })
      .expect(200);
    expect(goalUpd.body.data.status).toBe("COMPLETED");

    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/goals/${goalId}`)
      .expect(200);

    // Forms CRUD + FormSubmission creating mapped Task
    const formCreate = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/forms`)
      .send({
        spaceId: ctx.defaultSpaceId,
        targetListId: ctx.defaultListId,
        title: "Bug Intake Form",
        fields: [
          {
            id: "f_title",
            label: "Summary",
            type: "SHORT_TEXT",
            required: true,
            mapsToTaskProperty: "title",
          },
          {
            id: "f_desc",
            label: "Steps to Reproduce",
            type: "LONG_TEXT",
            required: false,
            mapsToTaskProperty: "description",
          },
          {
            id: "f_prio",
            label: "Severity",
            type: "PRIORITY",
            required: true,
            mapsToTaskProperty: "priority",
          },
          {
            id: "f_tags",
            label: "Area",
            type: "SHORT_TEXT",
            required: false,
            mapsToTaskProperty: "tags",
          },
        ],
      })
      .expect(201);
    const formId = formCreate.body.data.id as string;

    const submitRes = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}/submit`)
      .send({
        answers: [
          { fieldId: "f_title", value: "Login button misaligned" },
          { fieldId: "f_desc", value: "Occurs on mobile viewport." },
          { fieldId: "f_prio", value: "HIGH" },
          { fieldId: "f_tags", value: "ui, mobile" },
        ],
      })
      .expect(201);

    expect(submitRes.body.data.submission.createdTaskId).toBeTruthy();
    expect(submitRes.body.data.task.title).toBe("Login button misaligned");
    expect(submitRes.body.data.task.description).toBe("Occurs on mobile viewport.");
    expect(submitRes.body.data.task.priority).toBe("HIGH");
    expect(submitRes.body.data.task.tags).toEqual(["ui", "mobile"]);
    expect(submitRes.body.data.task.listId).toBe(ctx.defaultListId);

    const submissionsRes = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}/submissions`
      )
      .expect(200);
    expect(submissionsRes.body.data).toHaveLength(1);
  });
});
