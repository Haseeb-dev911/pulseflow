import { describe, expect, it } from "vitest";
import { ListModel } from "../../src/modules/lists/list.model.js";
import { TaskModel } from "../../src/modules/tasks/task.model.js";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Hierarchy (Spaces, Folders, Lists, Statuses, CustomFields) Integration", () => {
  it("enforces Spaces CRUD, public & private ACL, and add/remove space members", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Hierarchy Org" });
    const manager = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MANAGER",
      name: "Space Manager",
    });
    const memberA = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Member A",
    });
    const memberB = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Member B",
    });

    // MEMBER cannot create spaces (lacks space:create)
    await memberA.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Unauthorized Space" })
      .expect(403);

    // MANAGER can create private space with memberA
    const createPrivateRes = await manager.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({
        name: "Confidential Space",
        isPrivate: true,
        memberIds: [memberA.user.id],
        defaultView: "BOARD",
      })
      .expect(201);
    const privateSpaceId = createPrivateRes.body.data.space.id as string;

    // Creator (manager) and memberA see it; memberB does NOT
    const listA = await memberA.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .expect(200);
    expect(
      (listA.body.data.spaces as Array<{ id: string }>).some(
        (s) => s.id === privateSpaceId
      )
    ).toBe(true);

    const listB = await memberB.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .expect(200);
    expect(
      (listB.body.data.spaces as Array<{ id: string }>).some(
        (s) => s.id === privateSpaceId
      )
    ).toBe(false);

    // Add memberB to private space
    const addMemberRes = await manager.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}/members`
      )
      .send({ userId: memberB.user.id })
      .expect(200);
    expect(addMemberRes.body.data.space.memberIds).toContain(memberB.user.id);

    const listBAfterAdd = await memberB.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .expect(200);
    expect(
      (listBAfterAdd.body.data.spaces as Array<{ id: string }>).some(
        (s) => s.id === privateSpaceId
      )
    ).toBe(true);

    // Remove memberB from private space
    await manager.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}/members/${memberB.user.id}`
      )
      .expect(200);

    const listBAfterRemove = await memberB.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .expect(200);
    expect(
      (listBAfterRemove.body.data.spaces as Array<{ id: string }>).some(
        (s) => s.id === privateSpaceId
      )
    ).toBe(false);

    // Update, archive, restore space
    const updRes = await manager.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}`)
      .send({ name: "Confidential Space v2" })
      .expect(200);
    expect(updRes.body.data.space.name).toBe("Confidential Space v2");

    const archRes = await manager.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}/archive`
      )
      .expect(200);
    expect(archRes.body.data.space.isArchived).toBe(true);

    const restRes = await manager.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}/restore`
      )
      .expect(200);
    expect(restRes.body.data.space.isArchived).toBe(false);

    // MANAGER lacks space:delete (403); OWNER has space:delete (200)
    await manager.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}`)
      .expect(403);
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}`)
      .expect(200);
  });

  it("supports Folders CRUD and deleteLists=false (re-parent) vs deleteLists=true (cascade)", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Folders Org" });

    // Create Folder 1 + List + Task
    const f1Res = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces/${ctx.defaultSpaceId}/folders`)
      .send({ name: "Q1 Roadmap", color: "#3B82F6" })
      .expect(201);
    const folder1Id = f1Res.body.data.folder.id as string;

    const l1Res = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({ spaceId: ctx.defaultSpaceId, folderId: folder1Id, name: "Launch List" })
      .expect(201);
    const list1Id = l1Res.body.data.list.id as string;

    const t1 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: list1Id,
      title: "Keep Me Task",
    });

    // Update & list folders
    const updF1 = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/folders/${folder1Id}`)
      .send({ name: "Q1 Roadmap Revised", isCollapsed: true })
      .expect(200);
    expect(updF1.body.data.folder.name).toBe("Q1 Roadmap Revised");
    expect(updF1.body.data.folder.isCollapsed).toBe(true);

    // Delete Folder 1 with deleteLists=false -> list & task move to space root (folderId: null)
    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/folders/${folder1Id}?deleteLists=false`
      )
      .expect(200);

    const movedList = await ListModel.findById(list1Id);
    expect(movedList).toBeTruthy();
    expect(movedList?.folderId ?? null).toBeNull();

    const keptTask = await TaskModel.findById(t1.id);
    expect(keptTask).toBeTruthy();
    expect(keptTask?.folderId ?? null).toBeNull();

    // Create Folder 2 + List + Task -> delete with deleteLists=true -> cascades
    const f2Res = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/folders`)
      .send({ spaceId: ctx.defaultSpaceId, name: "Temp Folder" })
      .expect(201);
    const folder2Id = f2Res.body.data.folder.id as string;

    const l2Res = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({ spaceId: ctx.defaultSpaceId, folderId: folder2Id, name: "Temp List" })
      .expect(201);
    const list2Id = l2Res.body.data.list.id as string;

    const t2 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: list2Id,
      title: "Cascade Delete Task",
    });

    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/folders/${folder2Id}?deleteLists=true`
      )
      .expect(200);

    expect(await ListModel.findById(list2Id)).toBeNull();
    expect(await TaskModel.findById(t2.id)).toBeNull();
  });

  it("supports Lists CRUD and moving a list to space root (folderId: null)", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Lists Org" });

    const folderRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/folders`)
      .send({ spaceId: ctx.defaultSpaceId, name: "Design Folder" })
      .expect(201);
    const folderId = folderRes.body.data.folder.id as string;

    const listRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: ctx.defaultSpaceId,
        folderId,
        name: "UI Tasks",
        defaultView: "BOARD",
      })
      .expect(201);
    const listId = listRes.body.data.list.id as string;
    expect(listRes.body.data.list.folderId).toBe(folderId);

    // Move list to space root (folderId: null)
    const moveRes = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/lists/${listId}`)
      .send({ folderId: null, name: "UI Tasks Root" })
      .expect(200);
    expect(moveRes.body.data.list.folderId ?? null).toBeNull();
    expect(moveRes.body.data.list.name).toBe("UI Tasks Root");

    const rootListsRes = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/lists?spaceId=${ctx.defaultSpaceId}&folderId=null`
      )
      .expect(200);
    expect(
      (rootListsRes.body.data.lists as Array<{ id: string }>).some(
        (l) => l.id === listId
      )
    ).toBe(true);

    // Archive, restore, delete list
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists/${listId}/archive`)
      .expect(200);
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists/${listId}/restore`)
      .expect(200);
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/lists/${listId}`)
      .expect(200);
  });

  it("supports CustomStatuses CRUD, task reassignment on delete, and >=1 status guard", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Statuses Org" });

    // Create custom status
    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/statuses`)
      .send({
        name: "QA Blocked",
        color: "#EF4444",
        category: "ACTIVE",
      })
      .expect(201);
    const customStatusId = createRes.body.data.status.id as string;

    // Create task using the new status
    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Status Reassign Task",
      statusId: customStatusId,
    });

    // Update status
    const updRes = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/statuses/${customStatusId}`)
      .send({ name: "QA Hold" })
      .expect(200);
    expect(updRes.body.data.status.name).toBe("QA Hold");

    // Delete status -> task is reassigned to fallback default status
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/statuses/${customStatusId}`)
      .expect(200);

    const taskAfter = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}`)
      .expect(200);
    expect(taskAfter.body.data.task.statusId).not.toBe(customStatusId);

    // Delete until 1 status remains, then deleting the last one fails with 400
    const remainingStatusesRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/statuses`)
      .expect(200);
    const remainingStatuses = remainingStatusesRes.body.data.statuses as Array<{
      id: string;
    }>;

    for (let i = 0; i < remainingStatuses.length - 1; i += 1) {
      await ctx.owner.agent
        .delete(
          `/api/v1/workspaces/${ctx.workspace.id}/statuses/${remainingStatuses[i]!.id}`
        )
        .expect(200);
    }

    const lastStatusId = remainingStatuses[remainingStatuses.length - 1]!.id;
    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/statuses/${lastStatusId}`)
      .expect(400);
  });

  it("supports CustomFields CRUD", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Fields Org" });

    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields`)
      .send({
        name: "Environment",
        type: "DROPDOWN",
        required: true,
        options: [
          { id: "opt-prod", label: "Production", color: "#EF4444" },
          { id: "opt-stg", label: "Staging", color: "#F59E0B" },
        ],
      })
      .expect(201);

    const fieldId = createRes.body.data.customField.id as string;
    expect(createRes.body.data.customField.name).toBe("Environment");
    expect(createRes.body.data.customField.options).toHaveLength(2);

    const listRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields`)
      .expect(200);
    expect(listRes.body.data.customFields).toHaveLength(1);

    const updRes = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields/${fieldId}`)
      .send({ name: "Target Environment", required: false })
      .expect(200);
    expect(updRes.body.data.customField.name).toBe("Target Environment");
    expect(updRes.body.data.customField.required).toBe(false);

    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields/${fieldId}`)
      .expect(200);

    const listAfter = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields`)
      .expect(200);
    expect(listAfter.body.data.customFields).toHaveLength(0);
  });
});
