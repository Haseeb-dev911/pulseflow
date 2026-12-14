import { describe, expect, it } from "vitest";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Tasks, Subtasks, Dependencies, Comments & Attachments Integration", () => {
  it("supports Task CRUD, sequential keys, filtering, pagination, and sorting", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Acme Corp" });

    const t1 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Alpha Backend Task",
      priority: "HIGH",
      tags: ["api", "urgent"],
    });
    const t2 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Beta Frontend Task",
      priority: "LOW",
      tags: ["ui"],
    });
    const t3 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Gamma Database Task",
      priority: "URGENT",
      tags: ["api"],
    });

    // Sequential task keys
    expect(t1.key).toMatch(/^[A-Z0-9]+-101$/);
    expect(t2.key).toMatch(/^[A-Z0-9]+-102$/);
    expect(t3.key).toMatch(/^[A-Z0-9]+-103$/);

    // Filter by tag & pagination
    const tagRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks?tag=api&page=1&limit=1&sort=-createdAt`)
      .expect(200);
    expect(tagRes.body.data).toHaveLength(1);
    expect(tagRes.body.meta.total).toBe(2);
    expect(tagRes.body.meta.totalPages).toBe(2);

    // Filter by priority & search
    const searchRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks?priority=LOW&search=Beta`)
      .expect(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].id).toBe(t2.id);

    // Get & update task
    const updRes = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${t1.id}`)
      .send({ title: "Alpha Backend Task Updated", storyPoints: 5 })
      .expect(200);
    expect(updRes.body.data.task.title).toBe("Alpha Backend Task Updated");
    expect(updRes.body.data.task.storyPoints).toBe(5);

    const getRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${t1.id}`)
      .expect(200);
    expect(getRes.body.data.task.id).toBe(t1.id);

    // Delete task
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${t2.id}`)
      .expect(200);
    await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${t2.id}`)
      .expect(404);
  });

  it("enforces task:assign permission when creating or updating task assignees", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Assign Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Assignee Member",
    });

    // MEMBER has task:assign -> succeeds
    const created = await createTaskViaApi({
      agent: member.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Assigned Task",
      assigneeIds: [ctx.owner.user.id],
    });
    expect(created.id).toBeTruthy();

    // Update assignees triggers TASK_ASSIGNED notification for newly assigned user
    const task2 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Unassigned Initially",
    });
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task2.id}`)
      .send({ assigneeIds: [member.user.id] })
      .expect(200);

    const notifsRes = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/notifications`)
      .expect(200);
    expect(
      (notifsRes.body.data as Array<{ type: string; entityId: string }>).some(
        (n) => n.type === "TASK_ASSIGNED" && n.entityId === task2.id
      )
    ).toBe(true);
  });

  it("supports Subtasks CRUD and hydrates subtasks onto Task DTO", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Subtasks Org" });
    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Parent Feature",
    });

    const subRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/subtasks`)
      .send({ title: "Write schema", completed: false })
      .expect(201);
    const subtaskId = subRes.body.data.subtask.id as string;
    expect(subRes.body.data.subtask.completed).toBe(false);

    const updSub = await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/subtasks/${subtaskId}`
      )
      .send({ completed: true, title: "Write Zod & Mongoose schemas" })
      .expect(200);
    expect(updSub.body.data.subtask.completed).toBe(true);

    const hydratedTask = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(hydratedTask.body.data.task.subtasks).toHaveLength(1);
    expect(hydratedTask.body.data.task.subtasks[0].completed).toBe(true);

    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/subtasks/${subtaskId}`
      )
      .expect(200);

    const afterDelete = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(afterDelete.body.data.task.subtasks).toHaveLength(0);
  });

  it("prevents self-dependency and cycles (A->B->C->A) with 400 DEPENDENCY_CYCLE_DETECTED", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Cycles Org" });
    const taskA = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Task A",
    });
    const taskB = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Task B",
    });
    const taskC = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Task C",
    });

    // Self-dependency rejected
    const selfRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${taskA.id}/dependencies`)
      .send({ dependsOnTaskId: taskA.id });
    expect(selfRes.status).toBe(400);
    expect(selfRes.body.code).toBe("DEPENDENCY_CYCLE_DETECTED");

    // A depends on B; B depends on C
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${taskA.id}/dependencies`)
      .send({ dependsOnTaskId: taskB.id })
      .expect(201);

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${taskB.id}/dependencies`)
      .send({ dependsOnTaskId: taskC.id })
      .expect(201);

    // C depends on A creates cycle A -> B -> C -> A
    const cycleRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${taskC.id}/dependencies`)
      .send({ dependsOnTaskId: taskA.id });
    expect(cycleRes.status).toBe(400);
    expect(cycleRes.body.code).toBe("DEPENDENCY_CYCLE_DETECTED");

    // Remove dependency A -> B, now C -> A is acyclic and allowed
    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${taskA.id}/dependencies/${taskB.id}`
      )
      .expect(200);

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${taskC.id}/dependencies`)
      .send({ dependsOnTaskId: taskA.id })
      .expect(201);
  });

  it("supports Comments CRUD, @mentions emitting MENTION notifications, and Task.commentCount", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Comments Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Mentioned Member",
    });

    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Discuss Architecture",
    });

    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments`)
      .send({
        body: "Hey @Mentioned Member, please review!",
        mentions: [member.user.id],
      })
      .expect(201);
    const commentId = createRes.body.data.comment.id as string;

    // Task commentCount incremented
    const taskRes1 = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskRes1.body.data.task.commentCount).toBe(1);

    // MENTION notification created for mentioned member
    const notifsRes = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/notifications`)
      .expect(200);
    expect(
      (notifsRes.body.data as Array<{ type: string; entityId: string }>).some(
        (n) => n.type === "MENTION" && n.entityId === task.id
      )
    ).toBe(true);

    // Other user cannot edit author's comment
    await member.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments/${commentId}`
      )
      .send({ body: "Tampered comment" })
      .expect(403);

    // Author updates comment
    const updComment = await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments/${commentId}`
      )
      .send({ body: "Updated comment body" })
      .expect(200);
    expect(updComment.body.data.comment.isEdited).toBe(true);
    expect(updComment.body.data.comment.body).toBe("Updated comment body");

    // Delete comment decrements commentCount
    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments/${commentId}`
      )
      .expect(200);

    const taskRes2 = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskRes2.body.data.task.commentCount).toBe(0);
  });

  it("supports Attachments upload/download/delete and rejects dangerous extensions and magic-byte mismatches", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Attachments Org" });
    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Attachment Task",
    });

    // Reject blocked extension (.svg, .exe)
    const svgUpload = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/attachments`)
      .attach("file", Buffer.from("<svg><script>alert(1)</script></svg>"), {
        filename: "evil.svg",
        contentType: "image/svg+xml",
      });
    expect(svgUpload.status).toBe(400);
    expect(svgUpload.body.code).toBe("UNSUPPORTED_MEDIA_TYPE");

    // Reject magic-byte spoofed PNG
    const spoofedPng = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/attachments`)
      .attach("file", Buffer.from("not-really-a-png-header"), {
        filename: "fake.png",
        contentType: "image/png",
      });
    expect(spoofedPng.status).toBe(400);
    expect(spoofedPng.body.code).toBe("UNSUPPORTED_MEDIA_TYPE");

    // Valid PNG upload succeeds
    const validPngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const uploadRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/attachments`)
      .attach("file", validPngBytes, {
        filename: "diagram.png",
        contentType: "image/png",
      })
      .expect(201);

    const attachment = uploadRes.body.data.attachment;
    expect(attachment.name).toBe("diagram.png");
    expect(attachment.mimeType).toBe("image/png");
    expect(attachment).not.toHaveProperty("storageKey");

    // List attachments
    const listRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/attachments`)
      .expect(200);
    expect(listRes.body.data.attachments).toHaveLength(1);

    // Download attachment with safe headers
    const downloadRes = await ctx.owner.agent
      .get(attachment.url)
      .expect(200);
    expect(downloadRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(downloadRes.headers["content-disposition"]).toContain("attachment;");

    // Delete attachment decrements attachmentCount
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/attachments/${attachment.id}`)
      .expect(200);

    const taskAfter = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskAfter.body.data.task.attachmentCount).toBe(0);
  });

  it("supports atomic Kanban task reordering, status changes, and date-range/unscheduled filters", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Kanban & Dates Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Board Member",
    });

    const statusesRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/statuses`)
      .expect(200);
    const statuses = statusesRes.body.data.statuses as Array<{
      id: string;
      name: string;
      category: string;
    }>;
    const todoStatus = statuses.find((s) => s.category === "NOT_STARTED")!;
    const activeStatus = statuses.find((s) => s.category === "ACTIVE")!;

    const now = Date.now();
    const t1 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Board Card 1",
      statusId: todoStatus.id,
      assigneeIds: [member.user.id],
      startDate: new Date(now).toISOString(),
      dueDate: new Date(now + 2 * 86400000).toISOString(),
    });
    const t2 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Board Card 2",
      statusId: todoStatus.id,
      assigneeIds: [ctx.owner.user.id],
    });
    const t3 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Board Card 3",
      statusId: todoStatus.id,
      assigneeIds: [member.user.id],
      dueDate: new Date(now + 20 * 86400000).toISOString(),
    });

    // Assignee moves Card 1 into Active column and orders [t1]
    const moveRes = await member.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/reorder`)
      .send({
        taskId: t1.id,
        targetStatusId: activeStatus.id,
        orderedTaskIds: [t1.id],
      })
      .expect(200);
    expect(moveRes.body.data.task.statusId).toBe(activeStatus.id);
    expect(moveRes.body.data.task.order).toBe(0);

    // Owner cannot move assigned Card 3 status unless assigned
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/reorder`)
      .send({
        taskId: t3.id,
        targetStatusId: activeStatus.id,
        orderedTaskIds: [t1.id, t3.id],
      })
      .expect(403);

    // Intra-column reorder [t3, t2] persists order 0 and 1
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/reorder`)
      .send({
        taskId: t3.id,
        orderedTaskIds: [t3.id, t2.id],
      })
      .expect(200);

    const todoSorted = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks?statusId=${todoStatus.id}&sort=order`
      )
      .expect(200);
    expect(todoSorted.body.data.map((t: { id: string }) => t.id)).toEqual([
      t3.id,
      t2.id,
    ]);

    // Unscheduled filter returns only t2 (no startDate and no dueDate)
    const unscheduledRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks?unscheduled=true`)
      .expect(200);
    expect(unscheduledRes.body.data.map((t: { id: string }) => t.id)).toEqual([
      t2.id,
    ]);

    // Date range filter catches t1 only
    const rangeRes = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks?dueDateFrom=${encodeURIComponent(
          new Date(now - 86400000).toISOString()
        )}&dueDateTo=${encodeURIComponent(
          new Date(now + 5 * 86400000).toISOString()
        )}`
      )
      .expect(200);
    expect(rangeRes.body.data.map((t: { id: string }) => t.id)).toEqual([
      t1.id,
    ]);
  });
});
