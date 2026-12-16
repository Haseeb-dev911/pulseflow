import { describe, expect, it } from "vitest";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

interface SearchHit {
  id: string;
  type: "TASK" | "SPACE" | "FOLDER" | "LIST" | "DOC" | "WHITEBOARD" | "MEMBER";
  title: string;
  subtitle?: string;
  score: number;
  spaceId?: string;
  listId?: string;
  visibility?: "WORKSPACE" | "PRIVATE";
}

describe("Global Search Phase 01 (Security, Visibility, Archival, Pagination & Ranking)", () => {
  it("enforces Private Document visibility for non-collaborators, collaborators, authors, and workspace managers", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Doc ACL Workspace",
    });
    const author = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Doc Author",
    });
    const collaborator = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Doc Collaborator",
    });
    const outsider = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Doc Outsider",
    });

    // Author creates a PRIVATE doc and a WORKSPACE doc sharing keyword "Nebula"
    const privateDocRes = await author.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Nebula Secret Blueprint",
        content: "<p>Confidential Nebula architecture</p>",
        visibility: "PRIVATE",
      })
      .expect(201);
    const privateDocId = privateDocRes.body.data.id as string;

    const publicDocRes = await author.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Nebula Team Handbook",
        content: "<p>Shared team handbook</p>",
        visibility: "WORKSPACE",
      })
      .expect(201);
    const publicDocId = publicDocRes.body.data.id as string;

    // 1. Author sees both documents
    const authorSearch = await author.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    const authorDocIds = (authorSearch.body.data.docs as Array<{ id: string }>).map(
      (d) => d.id
    );
    expect(authorDocIds).toContain(privateDocId);
    expect(authorDocIds).toContain(publicDocId);

    // 2. Collaborator BEFORE being added sees ONLY workspace document
    const beforeCollabSearch = await collaborator.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    const beforeIds = (
      beforeCollabSearch.body.data.docs as Array<{ id: string }>
    ).map((d) => d.id);
    expect(beforeIds).toContain(publicDocId);
    expect(beforeIds).not.toContain(privateDocId);
    expect(
      (beforeCollabSearch.body.data.items as SearchHit[]).some(
        (hit) => hit.id === privateDocId
      )
    ).toBe(false);

    // 3. Owner (workspace:manage) sees the PRIVATE doc as well
    const ownerSearch = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    const ownerDocIds = (ownerSearch.body.data.docs as Array<{ id: string }>).map(
      (d) => d.id
    );
    expect(ownerDocIds).toContain(privateDocId);
    expect(ownerDocIds).toContain(publicDocId);

    // 4. Author shares private doc with collaborator
    await author.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/documents/${privateDocId}`)
      .send({ collaboratorIds: [collaborator.user.id] })
      .expect(200);

    // 5. Collaborator now sees the shared PRIVATE document, while outsider still does not
    const afterCollabSearch = await collaborator.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    const afterIds = (
      afterCollabSearch.body.data.docs as Array<{ id: string }>
    ).map((d) => d.id);
    expect(afterIds).toContain(privateDocId);
    expect(afterIds).toContain(publicDocId);

    const outsiderSearch = await outsider.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Nebula`)
      .expect(200);
    const outsiderIds = (
      outsiderSearch.body.data.docs as Array<{ id: string }>
    ).map((d) => d.id);
    expect(outsiderIds).toContain(publicDocId);
    expect(outsiderIds).not.toContain(privateDocId);
  });

  it("aligns Private-Space task search visibility for assignees, reporters, and denies unauthorized members", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Private Space Search Org",
    });
    const assignee = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Assigned User",
    });
    const reporter = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Reporter User",
    });
    const outsider = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Unauthorized Outsider",
    });

    // Private Space initially includes owner + reporter so reporter can author a task, then reporter is removed
    const spaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({
        name: "Cobalt Security Vault",
        isPrivate: true,
        memberIds: [ctx.owner.user.id, reporter.user.id],
      })
      .expect(201);
    const privateSpaceId = spaceRes.body.data.space.id as string;

    const listRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: privateSpaceId,
        name: "Cobalt Vault List",
      })
      .expect(201);
    const privateListId = listRes.body.data.list.id as string;

    const assignedTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: privateListId,
      title: "Cobalt Assigned Deliverable",
      assigneeIds: [assignee.user.id],
    });

    const reportedTask = await createTaskViaApi({
      agent: reporter.agent,
      workspaceId: ctx.workspace.id,
      listId: privateListId,
      title: "Cobalt Reported Bug",
    });

    const hiddenTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: privateListId,
      title: "Cobalt Confidential Vault Key",
    });

    // Remove reporter from the private space to verify reporter access survives space exclusion
    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/spaces/${privateSpaceId}/members/${reporter.user.id}`
      )
      .expect(200);

    // 1. Assignee sees ONLY their assigned task, not hidden/reported private tasks or private space/list containers
    const assigneeSearch = await assignee.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Cobalt`)
      .expect(200);
    const assigneeTaskIds = (
      assigneeSearch.body.data.tasks as Array<{ id: string }>
    ).map((t) => t.id);
    expect(assigneeTaskIds).toContain(assignedTask.id);
    expect(assigneeTaskIds).not.toContain(hiddenTask.id);
    expect(assigneeTaskIds).not.toContain(reportedTask.id);
    expect(assigneeSearch.body.data.spaces).toHaveLength(0);
    expect(assigneeSearch.body.data.lists).toHaveLength(0);

    // 2. Reporter (even outside private space) still finds reported task, not hidden/assigned tasks
    const reporterSearch = await reporter.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Cobalt`)
      .expect(200);
    const reporterTaskIds = (
      reporterSearch.body.data.tasks as Array<{ id: string }>
    ).map((t) => t.id);
    expect(reporterTaskIds).toContain(reportedTask.id);
    expect(reporterTaskIds).not.toContain(hiddenTask.id);
    expect(reporterTaskIds).not.toContain(assignedTask.id);

    // 3. Unauthorized outsider sees ZERO tasks, spaces, or lists from the private space
    const outsiderSearch = await outsider.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Cobalt`)
      .expect(200);
    expect(outsiderSearch.body.data.tasks).toHaveLength(0);
    expect(outsiderSearch.body.data.spaces).toHaveLength(0);
    expect(outsiderSearch.body.data.lists).toHaveLength(0);
    expect(outsiderSearch.body.data.total).toBe(0);

    // 4. Workspace owner (workspace:manage) sees all three tasks + private space + private list
    const ownerSearch = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Cobalt`)
      .expect(200);
    const ownerTaskIds = (
      ownerSearch.body.data.tasks as Array<{ id: string }>
    ).map((t) => t.id);
    expect(ownerTaskIds).toContain(assignedTask.id);
    expect(ownerTaskIds).toContain(reportedTask.id);
    expect(ownerTaskIds).toContain(hiddenTask.id);
    expect(
      (ownerSearch.body.data.spaces as Array<{ id: string }>).some(
        (s) => s.id === privateSpaceId
      )
    ).toBe(true);
    expect(
      (ownerSearch.body.data.lists as Array<{ id: string }>).some(
        (l) => l.id === privateListId
      )
    ).toBe(true);
  });

  it("excludes archived tasks, spaces, folders, lists, documents, and whiteboards from search results", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Archive Search Org",
    });

    // Active + archived pairs sharing keyword "Zephyr"
    const activeSpaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Zephyr Active Space" })
      .expect(201);
    const archivedSpaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Zephyr Archived Space" })
      .expect(201);
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/spaces/${archivedSpaceRes.body.data.space.id}/archive`
      )
      .expect(200);

    const activeFolderRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/folders`)
      .send({
        spaceId: activeSpaceRes.body.data.space.id,
        name: "Zephyr Active Folder",
      })
      .expect(201);
    const archivedFolderRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/folders`)
      .send({
        spaceId: activeSpaceRes.body.data.space.id,
        name: "Zephyr Archived Folder",
      })
      .expect(201);
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/folders/${archivedFolderRes.body.data.folder.id}/archive`
      )
      .expect(200);

    const activeListRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: activeSpaceRes.body.data.space.id,
        name: "Zephyr Active List",
      })
      .expect(201);
    const archivedListRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: activeSpaceRes.body.data.space.id,
        name: "Zephyr Archived List",
      })
      .expect(201);
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/lists/${archivedListRes.body.data.list.id}/archive`
      )
      .expect(200);

    const activeTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: activeListRes.body.data.list.id,
      title: "Zephyr Active Task",
    });
    const archivedTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: activeListRes.body.data.list.id,
      title: "Zephyr Archived Task",
    });
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${archivedTask.id}`)
      .send({ isArchived: true })
      .expect(200);

    const activeDocRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Zephyr Active Document",
        content: "<p>Live doc</p>",
      })
      .expect(201);
    const archivedDocRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Zephyr Archived Document",
        content: "<p>Old doc</p>",
      })
      .expect(201);
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/documents/${archivedDocRes.body.data.id}`
      )
      .send({ isArchived: true })
      .expect(200);

    const activeBoardRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .send({ title: "Zephyr Active Board" })
      .expect(201);
    const archivedBoardRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .send({ title: "Zephyr Archived Board" })
      .expect(201);
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${archivedBoardRes.body.data.id}`
      )
      .send({ isArchived: true })
      .expect(200);

    const searchRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Zephyr&limit=50`)
      .expect(200);

    const data = searchRes.body.data;
    expect((data.spaces as Array<{ id: string }>).map((x) => x.id)).toEqual([
      activeSpaceRes.body.data.space.id,
    ]);
    expect((data.folders as Array<{ id: string }>).map((x) => x.id)).toEqual([
      activeFolderRes.body.data.folder.id,
    ]);
    expect((data.lists as Array<{ id: string }>).map((x) => x.id)).toEqual([
      activeListRes.body.data.list.id,
    ]);
    expect((data.tasks as Array<{ id: string }>).map((x) => x.id)).toEqual([
      activeTask.id,
    ]);
    expect((data.docs as Array<{ id: string }>).map((x) => x.id)).toEqual([
      activeDocRes.body.data.id,
    ]);
    expect(
      (data.whiteboards as Array<{ id: string }>).map((x) => x.id)
    ).toEqual([activeBoardRes.body.data.id]);
    expect(data.total).toBe(6);
  });

  it("enforces consistent doc:view permission for Docs & Whiteboards and private whiteboard ACLs", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Whiteboard ACL Org",
    });
    const deniedMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Restricted Reader",
    });
    const allowedMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Collaborator Reader",
    });

    // Deny doc:view on deniedMember
    await ctx.owner.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/members/${deniedMember.membership.id}`
      )
      .send({ customPermissions: { grant: [], deny: ["doc:view"] } })
      .expect(200);

    const sharedDoc = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({ title: "Prism Shared Doc", visibility: "WORKSPACE" })
      .expect(201);
    const sharedBoard = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .send({ title: "Prism Workspace Whiteboard", visibility: "WORKSPACE" })
      .expect(201);
    const privateBoard = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .send({
        title: "Prism Secret Whiteboard",
        visibility: "PRIVATE",
        collaboratorIds: [allowedMember.user.id],
      })
      .expect(201);

    // Consistency check: direct whiteboard REST endpoint enforces doc:view (403 when denied)
    await deniedMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .expect(403);
    await allowedMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .expect(200);

    // Search omits docs and whiteboards cleanly when doc:view is denied
    const deniedSearch = await deniedMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Prism`)
      .expect(200);
    expect(deniedSearch.body.data.docs).toHaveLength(0);
    expect(deniedSearch.body.data.whiteboards).toHaveLength(0);
    expect(deniedSearch.body.data.counts.DOC).toBe(0);
    expect(deniedSearch.body.data.counts.WHITEBOARD).toBe(0);

    // Collaborator with doc:view sees workspace whiteboard AND shared private whiteboard + shared doc
    const allowedSearch = await allowedMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Prism`)
      .expect(200);
    const allowedBoardIds = (
      allowedSearch.body.data.whiteboards as Array<{ id: string }>
    ).map((b) => b.id);
    expect(allowedBoardIds).toContain(sharedBoard.body.data.id);
    expect(allowedBoardIds).toContain(privateBoard.body.data.id);
    expect(
      (allowedSearch.body.data.docs as Array<{ id: string }>).map((d) => d.id)
    ).toContain(sharedDoc.body.data.id);

    // Uninvited member sees shared whiteboard but NOT secret private whiteboard
    const regularThird = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Uninvited Member",
    });
    const thirdSearch = await regularThird.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/search?q=Prism`)
      .expect(200);
    const thirdBoardIds = (
      thirdSearch.body.data.whiteboards as Array<{ id: string }>
    ).map((b) => b.id);
    expect(thirdBoardIds).toContain(sharedBoard.body.data.id);
    expect(thirdBoardIds).not.toContain(privateBoard.body.data.id);
  });

  it("enforces cross-workspace isolation and supports pagination, type filters, customTag member search, ranking & validation", async () => {
    const wsA = await createWorkspaceWithOwner({ workspaceName: "Alpha Search" });
    const wsB = await createWorkspaceWithOwner({ workspaceName: "Beta Search" });

    // Resource exclusively in Workspace B
    await createTaskViaApi({
      agent: wsB.owner.agent,
      workspaceId: wsB.workspace.id,
      listId: wsB.defaultListId,
      title: "CrossTenantOnlyNeedle",
    });

    // Foreign user cannot search Workspace A -> 403
    await wsB.owner.agent
      .get(`/api/v1/workspaces/${wsA.workspace.id}/search?q=Alpha`)
      .expect(403);

    // Searching Workspace A for Workspace B keyword yields 0 results
    const crossNeedleSearch = await wsA.owner.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/search?q=CrossTenantOnlyNeedle`
      )
      .expect(200);
    expect(crossNeedleSearch.body.data.total).toBe(0);
    expect(crossNeedleSearch.body.data.items).toHaveLength(0);

    // Tag & member search
    const qaTagRes = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/member-tags`)
      .send({ name: "AutomationSpecialist", color: "#3B82F6" })
      .expect(201);
    const qaMember = await inviteAndAcceptNewMember({
      ownerAgent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      role: "MEMBER",
      name: "Elena Vance",
    });
    await wsA.owner.agent
      .patch(
        `/api/v1/workspaces/${wsA.workspace.id}/members/${qaMember.membership.id}`
      )
      .send({ customTagId: qaTagRes.body.data.tag.id })
      .expect(200);

    const tagMemberSearch = await wsA.owner.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/search?q=AutomationSpecialist&types=MEMBER`
      )
      .expect(200);
    expect(tagMemberSearch.body.data.members).toHaveLength(1);
    expect(tagMemberSearch.body.data.members[0].id).toBe(
      qaMember.membership.id
    );
    expect(tagMemberSearch.body.data.members[0].userId).toBe(qaMember.user.id);
    expect(tagMemberSearch.body.data.members[0].user.id).toBe(qaMember.user.id);
    expect(tagMemberSearch.body.data.members[0].customTag.name).toBe(
      "AutomationSpecialist"
    );

    // Pagination + ranking test with 5 tasks
    const exactTitleTask = await createTaskViaApi({
      agent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      listId: wsA.defaultListId,
      title: "Orion",
      description: "Exact title match",
    });
    await createTaskViaApi({
      agent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      listId: wsA.defaultListId,
      title: "Orion Gateway Service",
    });
    await createTaskViaApi({
      agent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      listId: wsA.defaultListId,
      title: "Service Mesh for Orion",
    });
    await createTaskViaApi({
      agent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      listId: wsA.defaultListId,
      title: "Task Delta",
      description: "Contains Orion only in description",
    });
    await createTaskViaApi({
      agent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      listId: wsA.defaultListId,
      title: "Orion Telemetry Worker",
    });

    const page1 = await wsA.owner.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/search?q=Orion&types=TASK&page=1&limit=2`
      )
      .expect(200);
    expect(page1.body.data.items).toHaveLength(2);
    expect(page1.body.data.counts.TASK).toBe(5);
    expect(page1.body.data.total).toBe(5);
    expect(page1.body.meta).toMatchObject({
      page: 1,
      limit: 2,
      total: 5,
      totalPages: 3,
    });
    // Exact title match "Orion" ranks #1 on page 1
    expect(page1.body.data.items[0].id).toBe(exactTitleTask.id);

    const page2 = await wsA.owner.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/search?q=Orion&types=TASK&page=2&limit=2`
      )
      .expect(200);
    expect(page2.body.data.items).toHaveLength(2);
    expect(page2.body.meta).toMatchObject({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
    });

    const page1Ids = new Set(
      (page1.body.data.items as SearchHit[]).map((h) => h.id)
    );
    for (const hit of page2.body.data.items as SearchHit[]) {
      expect(page1Ids.has(hit.id)).toBe(false);
    }

    // Invalid queries -> 400 validation errors
    await wsA.owner.agent
      .get(`/api/v1/workspaces/${wsA.workspace.id}/search?q=Orion&limit=51`)
      .expect(400);
    await wsA.owner.agent
      .get(`/api/v1/workspaces/${wsA.workspace.id}/search?q=Orion&types=INVALID`)
      .expect(400);

    // Regex metacharacters in search query are escaped cleanly (no 500)
    const regexRes = await wsA.owner.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/search?q=${encodeURIComponent(
          "[test](foo)+*"
        )}`
      )
      .expect(200);
    expect(regexRes.body.data.total).toBe(0);
  });
});
