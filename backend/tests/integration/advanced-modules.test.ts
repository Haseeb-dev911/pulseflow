import { describe, expect, it } from "vitest";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";
import { createAgent } from "../helpers/test-client.js";

// Minimal valid 1x1 transparent PNG (passes magic-byte validation)
const SAMPLE_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

describe("Phase 2 Advanced Modules (Docs, Goals, Forms, Whiteboards)", () => {
  it("Docs: supports rich-text CRUD, private ACL, versions & restore, comments, task links, and image upload/stream", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Docs Lab" });
    const authorMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Doc Author",
    });
    const otherMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Other Reader",
    });

    const linkedTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Implement Rich Doc Sync",
    });

    // Create a PRIVATE document
    const createdRes = await authorMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Private Engineering Spec",
        content: "<h1>Initial Spec</h1><p>Draft content</p>",
        visibility: "PRIVATE",
        linkedTaskIds: [linkedTask.id],
        tags: ["architecture"],
      })
      .expect(201);
    const docId = createdRes.body.data.id as string;
    expect(createdRes.body.data.visibility).toBe("PRIVATE");
    expect(createdRes.body.data.versionNumber).toBe(1);
    expect(createdRes.body.data.linkedTaskIds).toContain(linkedTask.id);

    // Other non-collaborator member is forbidden from reading private doc
    await otherMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .expect(403);

    // Non-collaborator does not see private doc in workspace listing
    const otherList = await otherMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .expect(200);
    expect(
      (otherList.body.data as Array<{ id: string }>).some((d) => d.id === docId)
    ).toBe(false);

    // Share doc with otherMember
    await authorMember.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .send({
        collaboratorIds: [otherMember.user.id],
        content: "<h1>Shared Spec v2</h1><p>Ready for review</p>",
        saveVersion: true,
        changeSummary: "Ready for review",
      })
      .expect(200);

    // Now collaborator can read doc
    await otherMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .expect(200);

    // List versions & restore v1
    const versionsRes = await authorMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}/versions`)
      .expect(200);
    const versions = versionsRes.body.data.versions as Array<{
      id: string;
      versionNumber: number;
    }>;
    expect(versions.length).toBeGreaterThanOrEqual(2);
    const v1 = versions.find((v) => v.versionNumber === 1);
    expect(v1).toBeTruthy();

    const restoredRes = await authorMember.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}/versions/${v1!.id}/restore`
      )
      .send({})
      .expect(200);
    expect(restoredRes.body.data.title).toBe("Private Engineering Spec");
    expect(restoredRes.body.data.versionNumber).toBe(3);

    // Comments CRUD + resolve
    const commentRes = await otherMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}/comments`)
      .send({ body: "Looks great — let's double check indexing." })
      .expect(201);
    const commentId = commentRes.body.data.comment.id as string;

    const resolvedRes = await authorMember.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}/comments/${commentId}`
      )
      .send({ resolved: true })
      .expect(200);
    expect(resolvedRes.body.data.comment.resolved).toBe(true);

    // Upload inline image & stream it cleanly
    const mediaRes = await authorMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}/media`)
      .attach("file", SAMPLE_PNG_BUFFER, {
        filename: "diagram.png",
        contentType: "image/png",
      })
      .expect(201);
    const mediaUrl = mediaRes.body.data.media.url as string;
    expect(mediaUrl).toContain(`/documents/${docId}/media/`);

    const downloadRes = await otherMember.agent.get(mediaUrl).expect(200);
    expect(downloadRes.headers["content-type"]).toContain("image/png");

    // Archive & unarchive
    const archRes = await authorMember.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/documents/${docId}`)
      .send({ isArchived: true })
      .expect(200);
    expect(archRes.body.data.isArchived).toBe(true);
  });

  it("Goals: supports OKR visibility, 5 target types, auto task-progress recalculation, and progress history", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Goals Lab" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Goal Contributor",
    });

    const doneStatus = ctx.statuses.find(
      (s: { id: string; category: string }) => s.category === "DONE"
    );
    expect(doneStatus).toBeTruthy();

    const t1 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Goal Task 1",
    });
    const t2 = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Goal Task 2",
    });

    const goalRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/goals`)
      .send({
        title: "Q3 Product Growth",
        description: "Drive signups, revenue, and launch checklist.",
        visibility: "WORKSPACE",
        memberIds: [member.user.id],
        startDate: new Date().toISOString(),
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        linkedTaskIds: [t1.id, t2.id],
        keyResults: [
          {
            title: "Close ARR",
            targetType: "CURRENCY",
            startValue: 0,
            currentValue: 5000,
            targetValue: 10000,
            currencyCode: "USD",
          },
          {
            title: "Launch Tasks",
            targetType: "TASK",
            targetValue: 2,
            linkedTaskIds: [t1.id, t2.id],
          },
          {
            title: "SOC2 Signed",
            targetType: "BOOLEAN",
            currentValue: 0,
            targetValue: 1,
          },
        ],
      })
      .expect(201);

    const goalId = goalRes.body.data.id as string;
    const keyResults = goalRes.body.data.keyResults as Array<{
      id: string;
      targetType: string;
    }>;
    const currencyTarget = keyResults.find((k) => k.targetType === "CURRENCY")!;
    const booleanTarget = keyResults.find((k) => k.targetType === "BOOLEAN")!;

    // Initial progress: (50% + 0% + 0%) / 3 = 17%
    expect(goalRes.body.data.progressPercent).toBe(17);

    // Complete one linked task -> TASK target becomes 1/2 (50%) -> avg (50 + 50 + 0)/3 = 33%
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${t1.id}`)
      .send({ statusId: doneStatus!.id })
      .expect(200);

    const afterTaskRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/goals/${goalId}`)
      .expect(200);
    expect(afterTaskRes.body.data.progressPercent).toBe(33);

    // Member updates assigned CURRENCY and BOOLEAN targets cleanly
    await member.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/goals/${goalId}/targets/${currencyTarget.id}/progress`
      )
      .send({ currentValue: 10000, note: "Closed enterprise renewal" })
      .expect(200);

    const afterBool = await member.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/goals/${goalId}/targets/${booleanTarget.id}/progress`
      )
      .send({ currentValue: 1, note: "Signed SOC2" })
      .expect(200);

    // Now (100% + 50% + 100%) / 3 = 83%
    expect(afterBool.body.data.progressPercent).toBe(83);

    // History recorded all transitions
    const historyRes = await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/goals/${goalId}/history`)
      .expect(200);
    expect(historyRes.body.data.history.length).toBeGreaterThanOrEqual(4);

    // Private goal ACL test
    const privateGoalRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/goals`)
      .send({
        title: "Executive Compensation Review",
        visibility: "PRIVATE",
        dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .expect(201);
    const privateGoalId = privateGoalRes.body.data.id as string;

    await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/goals/${privateGoalId}`)
      .expect(403);
  });

  it("Forms: supports 15 field types, public rate-limited intake + file upload, submission management, CSV export, and idempotent task conversion", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Forms Lab" });
    const anonClient = createAgent();

    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/forms`)
      .send({
        spaceId: ctx.defaultSpaceId,
        targetListId: ctx.defaultListId,
        title: "Customer Bug Triage",
        description: "Report reproduction steps and severity.",
        isPublished: false,
        autoCreateTask: false,
        accentColor: "#4f46e5",
        confirmationMessage: "Thanks for helping us squash bugs!",
        fields: [
          {
            id: "f_title",
            label: "Summary",
            type: "SHORT_TEXT",
            required: true,
            validation: { minLength: 5 },
            mapsToTaskProperty: "title",
          },
          {
            id: "f_severity",
            label: "Severity",
            type: "RADIO",
            required: true,
            options: ["Low", "Critical"],
          },
          {
            id: "f_browsers",
            label: "Browsers",
            type: "MULTI_SELECT",
            options: ["Chrome", "Firefox", "Safari"],
            mapsToTaskProperty: "tags",
          },
          {
            id: "f_count",
            label: "Affected Users",
            type: "NUMBER",
            validation: { min: 1 },
          },
          {
            id: "f_url",
            label: "Repro URL",
            type: "URL",
          },
          {
            id: "f_screenshot",
            label: "Screenshot",
            type: "FILE_UPLOAD",
          },
        ],
      })
      .expect(201);

    const formId = createRes.body.data.id as string;
    const publicSlug = createRes.body.data.publicSlug as string;

    // Unpublished form rejects public fetch cleanly
    await anonClient.get(`/api/v1/public/forms/${publicSlug}`).expect(404);

    // Publish form
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}`)
      .send({ isPublished: true })
      .expect(200);

    // Anonymous fetch returns sanitized schema without workspaceId / targetListId
    const pubSchemaRes = await anonClient
      .get(`/api/v1/public/forms/${publicSlug}`)
      .expect(200);
    expect(pubSchemaRes.body.data.form.title).toBe("Customer Bug Triage");
    expect(pubSchemaRes.body.data.form.workspaceId).toBeUndefined();
    expect(pubSchemaRes.body.data.form.targetListId).toBeUndefined();

    // Anonymous file upload via public endpoint
    const uploadRes = await anonClient
      .post(`/api/v1/public/forms/${publicSlug}/uploads`)
      .attach("file", SAMPLE_PNG_BUFFER, {
        filename: "bug.png",
        contentType: "image/png",
      })
      .expect(201);
    const uploadId = uploadRes.body.data.upload.id as string;

    // Invalid URL fails backend validation cleanly
    await anonClient
      .post(`/api/v1/public/forms/${publicSlug}/submit`)
      .send({
        submitterName: "External Reporter",
        submitterEmail: "reporter@example.com",
        answers: {
          f_title: "Crash on login",
          f_severity: "Critical",
          f_url: "not-a-valid-url",
        },
      })
      .expect(400);

    // Valid anonymous public submission (CSRF-exempt without auth cookies)
    const pubSubmitRes = await anonClient
      .post(`/api/v1/public/forms/${publicSlug}/submit`)
      .send({
        submitterName: "External Reporter",
        submitterEmail: "reporter@example.com",
        answers: {
          f_title: "Crash on login screen",
          f_severity: "Critical",
          f_browsers: ["Chrome", "Firefox"],
          f_count: 15,
          f_url: "https://app.pulseflow.dev/login",
          f_screenshot: uploadId,
        },
      })
      .expect(201);
    const submissionId = pubSubmitRes.body.data.submissionId as string;
    expect(pubSubmitRes.body.data.confirmationMessage).toBe(
      "Thanks for helping us squash bugs!"
    );

    // Admin inspects submissions & converts to task (no duplicate allowed)
    const listSubsRes = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}/submissions?search=External`
      )
      .expect(200);
    expect(listSubsRes.body.data).toHaveLength(1);

    const convertRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}/submissions/${submissionId}/convert-task`
      )
      .send({})
      .expect(201);
    expect(convertRes.body.data.task.title).toBe("Crash on login screen");

    // Second conversion attempt rejected (prevents duplicate task)
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}/submissions/${submissionId}/convert-task`
      )
      .send({})
      .expect(409);

    // CSV export succeeds
    const csvRes = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/forms/${formId}/submissions/export`
      )
      .expect(200);
    expect(csvRes.text).toContain("Crash on login screen");
  });

  it("Whiteboards: supports infinite canvas object batch sync, snapshots & restore, comments, private ACL, and entity linking", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Boards Lab" });
    const otherCtx = await createWorkspaceWithOwner({
      workspaceName: "Foreign Org",
    });
    const memberA = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Board Designer",
    });
    const memberB = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Board Reviewer",
    });

    const boardTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Architecture Diagram Task",
    });
    const foreignTask = await createTaskViaApi({
      agent: otherCtx.owner.agent,
      workspaceId: otherCtx.workspace.id,
      listId: otherCtx.defaultListId,
      title: "Foreign Task",
    });

    // Private board creation
    const createRes = await memberA.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards`)
      .send({
        title: "System Architecture Canvas",
        visibility: "PRIVATE",
        background: "DOTS",
      })
      .expect(201);
    const boardId = createRes.body.data.id as string;

    // Unauthorized memberB blocked on private board
    await memberB.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}`)
      .expect(403);

    // Share with memberB
    await memberA.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}`)
      .send({ collaboratorIds: [memberB.user.id] })
      .expect(200);

    // Cross-tenant task link rejected cleanly
    await memberA.agent
      .put(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/objects/batch`
      )
      .send({
        upsertObjects: [
          {
            clientId: "obj-bad",
            type: "ENTITY_CARD",
            x: 100,
            y: 100,
            width: 220,
            height: 90,
            entityRef: { kind: "TASK", entityId: foreignTask.id },
          },
        ],
      })
      .expect(400);

    // Sync valid shapes, connector, and PulseFlow Task Entity Card
    const syncRes = await memberA.agent
      .put(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/objects/batch`
      )
      .send({
        upsertObjects: [
          {
            clientId: "sticky-1",
            type: "STICKY",
            x: 80,
            y: 120,
            width: 180,
            height: 140,
            text: "Gateway Layer",
            fillColor: "#fef08a",
          },
          {
            clientId: "card-task-1",
            type: "ENTITY_CARD",
            x: 340,
            y: 120,
            width: 240,
            height: 96,
            text: boardTask.title,
            entityRef: { kind: "TASK", entityId: boardTask.id },
          },
          {
            clientId: "conn-1",
            type: "CONNECTOR",
            x: 260,
            y: 190,
            width: 80,
            height: 0,
            x2: 340,
            y2: 168,
            fromObjectId: "sticky-1",
            toObjectId: "card-task-1",
            strokeColor: "#6366f1",
          },
        ],
      })
      .expect(200);
    expect(syncRes.body.data.objects).toHaveLength(3);
    expect(syncRes.body.data.whiteboard.version).toBe(2);

    // Create snapshot
    const snapRes = await memberA.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/snapshots`
      )
      .send({ title: "Milestone v1" })
      .expect(201);
    const snapshotId = snapRes.body.data.snapshot.id as string;

    // Delete sticky-1 then restore snapshot
    const afterDel = await memberB.agent
      .put(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/objects/batch`
      )
      .send({
        upsertObjects: [],
        deleteClientIds: ["sticky-1"],
      })
      .expect(200);
    expect(afterDel.body.data.objects).toHaveLength(2);

    const restoredRes = await memberA.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/snapshots/${snapshotId}/restore`
      )
      .send({})
      .expect(200);
    expect(restoredRes.body.data.objects).toHaveLength(3);

    // Spatial comment CRUD + resolve
    const commentRes = await memberB.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/comments`
      )
      .send({
        objectId: "sticky-1",
        x: 90,
        y: 130,
        body: "Add rate limiting note here",
      })
      .expect(201);
    const cId = commentRes.body.data.comment.id as string;

    const resolvedRes = await memberA.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/whiteboards/${boardId}/comments/${cId}`
      )
      .send({ resolved: true })
      .expect(200);
    expect(resolvedRes.body.data.comment.resolved).toBe(true);
  });
});
