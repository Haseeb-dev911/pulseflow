import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { COOKIE_NAMES } from "../../src/config/cookies.js";
import { env } from "../../src/config/env.js";
import { RefreshTokenModel } from "../../src/modules/auth/refresh-token.model.js";
import { sha256 } from "../../src/shared/utils/crypto.js";
import {
  createTaskViaApi,
  createVerifiedUser,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
  nextEmail,
} from "../helpers/factories.js";
import { createAgent } from "../helpers/test-client.js";

function extractCookieValue(
  setCookies: string[] | string | undefined,
  name: string
): string | undefined {
  if (!setCookies) return undefined;
  const list = Array.isArray(setCookies) ? setCookies : [setCookies];
  for (const raw of list) {
    const first = raw.split(";")[0];
    if (!first) continue;
    const eq = first.indexOf("=");
    if (eq <= 0) continue;
    if (first.slice(0, eq).trim() === name) {
      return decodeURIComponent(first.slice(eq + 1).trim());
    }
  }
  return undefined;
}

describe("Security Controls", () => {
  it("blocks cross-workspace IDOR across workspace, task, space, and attachment endpoints", async () => {
    const wsA = await createWorkspaceWithOwner({ workspaceName: "Tenant A" });
    const wsB = await createWorkspaceWithOwner({ workspaceName: "Tenant B" });

    const taskB = await createTaskViaApi({
      agent: wsB.owner.agent,
      workspaceId: wsB.workspace.id,
      listId: wsB.defaultListId,
      title: "Tenant B Secret Task",
    });

    const uploadRes = await wsB.owner.agent
      .post(`/api/v1/workspaces/${wsB.workspace.id}/tasks/${taskB.id}/attachments`)
      .attach("file", Buffer.from("secret-b-content"), {
        filename: "secret.txt",
        contentType: "text/plain",
      })
      .expect(201);
    const attachmentBUrl = uploadRes.body.data.attachment.url as string;

    // Owner A tries to access Workspace B resources -> 403
    await wsA.owner.agent
      .get(`/api/v1/workspaces/${wsB.workspace.id}`)
      .expect(403);
    await wsA.owner.agent
      .get(`/api/v1/workspaces/${wsB.workspace.id}/snapshot`)
      .expect(403);
    await wsA.owner.agent
      .get(`/api/v1/workspaces/${wsB.workspace.id}/tasks/${taskB.id}`)
      .expect(403);
    await wsA.owner.agent
      .patch(`/api/v1/workspaces/${wsB.workspace.id}/tasks/${taskB.id}`)
      .send({ title: "IDOR Overwrite" })
      .expect(403);
    await wsA.owner.agent.get(attachmentBUrl).expect(403);
  });

  it("blocks private space bypass attempts across folders, lists, tasks, comments, and attachments", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Private ACL Org" });
    const outsiderMember = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Non-Space Member",
    });

    const privSpaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({ name: "Executive Vault", isPrivate: true })
      .expect(201);
    const privSpaceId = privSpaceRes.body.data.space.id as string;

    const privFolderRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/folders`)
      .send({ spaceId: privSpaceId, name: "Vault Folder" })
      .expect(201);
    const privFolderId = privFolderRes.body.data.folder.id as string;

    const privListRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: privSpaceId,
        folderId: privFolderId,
        name: "Vault List",
      })
      .expect(201);
    const privListId = privListRes.body.data.list.id as string;

    const privTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: privListId,
      title: "Vault Task",
    });

    const attRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${privTask.id}/attachments`)
      .attach("file", Buffer.from("vault-data"), {
        filename: "vault.txt",
        contentType: "text/plain",
      })
      .expect(201);
    const privAttachmentUrl = attRes.body.data.attachment.url as string;

    // Non-member MEMBER gets 403 on all private space resources
    await outsiderMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/folders?spaceId=${privSpaceId}`)
      .expect(403);
    await outsiderMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/lists?spaceId=${privSpaceId}`)
      .expect(403);
    await outsiderMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({ spaceId: privSpaceId, name: "Bypass List" })
      .expect(403);
    await outsiderMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${privTask.id}`)
      .expect(403);
    await outsiderMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({ listId: privListId, title: "Bypass Task" })
      .expect(403);
    await outsiderMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${privTask.id}/comments`)
      .expect(403);
    await outsiderMember.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${privTask.id}/comments`)
      .send({ body: "Bypass comment" })
      .expect(403);
    await outsiderMember.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${privTask.id}/attachments`)
      .expect(403);
    await outsiderMember.agent.get(privAttachmentUrl).expect(403);
  });

  it("sanitizes NoSQL injection payloads ($ne, $gt, $where) in body and query without crashing", async () => {
    const user = await createVerifiedUser({ name: "NoSQLi Test" });
    const ctx = await createWorkspaceWithOwner({ workspaceName: "NoSQLi Org" });

    // $ne/$gt in login body -> stripped before Zod/Mongo -> 400 or 401 (never 200 or 500)
    const loginInject = await createAgent()
      .post("/api/v1/auth/login")
      .send({
        email: { $ne: "" },
        password: { $gt: "" },
      });
    expect(loginInject.status).toBe(400);

    // $where/$gt in signup body
    const signupInject = await createAgent()
      .post("/api/v1/auth/signup")
      .send({
        name: "Attacker",
        email: nextEmail("sqli"),
        password: "Password123!",
        $where: "this.passwordHash != null",
      });
    expect([201, 400]).toContain(signupInject.status);
    // If 201, ensure $where did not break anything; if 400, strict rejected it. Either way, not 500.

    // $ne / $gt in Express 5 query string -> stripped in-place, never causes getter error or 500
    const queryInject = await ctx.owner.agent.get(
      `/api/v1/workspaces/${ctx.workspace.id}/tasks?priority[$ne]=URGENT&search[$gt]=a`
    );
    expect([200, 400]).toContain(queryInject.status);

    // Confirm user still valid
    await user.agent.get("/api/v1/auth/me").expect(200);
  });

  it("blocks privilege escalation and mass-assignment via Zod .strict()", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "PrivEsc Org" });
    const admin = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "ADMIN",
      name: "Admin Actor",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Member Actor",
    });

    // Mass-assignment on signup (attempting to inject role, emailVerified, status)
    const massAssignSignup = await createAgent()
      .post("/api/v1/auth/signup")
      .send({
        name: "Hacker",
        email: nextEmail("mass"),
        password: "Password123!",
        role: "OWNER",
        emailVerified: true,
      });
    expect(massAssignSignup.status).toBe(400);
    expect(massAssignSignup.body.code).toBe("VALIDATION_ERROR");

    // Mass-assignment on PATCH /users/me
    const massAssignProfile = await member.agent
      .patch("/api/v1/users/me")
      .send({ name: "Legit Name", emailVerified: true, status: "ACTIVE", role: "OWNER" });
    expect(massAssignProfile.status).toBe(400);
    expect(massAssignProfile.body.code).toBe("VALIDATION_ERROR");

    // Mass-assignment on task creation (trying to inject reporterId, key, loggedMinutes)
    const massAssignTask = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Normal Task",
        reporterId: ctx.owner.user.id,
        loggedMinutes: 9999,
      });
    expect(massAssignTask.status).toBe(400);

    // MEMBER trying OWNER-only actions (delete workspace, transfer ownership) -> 403
    await member.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(403);
    await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/transfer-ownership`)
      .send({ targetUserId: member.user.id })
      .expect(403);

    // ADMIN trying OWNER-only actions -> 403
    await admin.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}`)
      .expect(403);
    await admin.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/transfer-ownership`)
      .send({ targetUserId: admin.user.id })
      .expect(403);
    await admin.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/members/${member.user.id}`)
      .send({ role: "OWNER" })
      .expect(403);
  });

  it("blocks cross-tenant ObjectId injection across Task, Folder, List, and Comment", async () => {
    const wsA = await createWorkspaceWithOwner({ workspaceName: "Cross A" });
    const wsB = await createWorkspaceWithOwner({ workspaceName: "Cross B" });

    // Create folder in Workspace A referencing Workspace B's spaceId -> 400 CROSS_TENANT_REFERENCE or 404
    const crossFolder = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/folders`)
      .send({ spaceId: wsB.defaultSpaceId, name: "Cross Folder" });
    expect([400, 404]).toContain(crossFolder.status);

    // Create list in Workspace A referencing Workspace B's spaceId -> 400/404
    const crossList = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/lists`)
      .send({ spaceId: wsB.defaultSpaceId, name: "Cross List" });
    expect([400, 404]).toContain(crossList.status);

    // Create task in Workspace A referencing Workspace B's listId -> 400 CROSS_TENANT_REFERENCE
    const crossTaskByList = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/tasks`)
      .send({ listId: wsB.defaultListId, title: "Cross Task" });
    expect(crossTaskByList.status).toBe(400);
    expect(crossTaskByList.body.code).toBe("CROSS_TENANT_REFERENCE");

    // Create task in Workspace A referencing Workspace B's statusId -> 400 CROSS_TENANT_REFERENCE
    const crossTaskByStatus = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/tasks`)
      .send({
        listId: wsA.defaultListId,
        statusId: wsB.statuses[0]!.id,
        title: "Cross Status Task",
      });
    expect(crossTaskByStatus.status).toBe(400);
    expect(crossTaskByStatus.body.code).toBe("CROSS_TENANT_REFERENCE");

    // Create comment in Workspace A on Workspace B's taskId -> 404
    const taskB = await createTaskViaApi({
      agent: wsB.owner.agent,
      workspaceId: wsB.workspace.id,
      listId: wsB.defaultListId,
      title: "Task B",
    });
    const crossComment = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/tasks/${taskB.id}/comments`)
      .send({ body: "Cross comment" });
    expect(crossComment.status).toBe(404);

    // Mentioning Workspace B's owner in Workspace A's task comment -> 400 CROSS_TENANT_REFERENCE
    const taskA = await createTaskViaApi({
      agent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      listId: wsA.defaultListId,
      title: "Task A",
    });
    const crossMention = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/tasks/${taskA.id}/comments`)
      .send({ body: "Cross mention", mentions: [wsB.owner.user.id] });
    expect(crossMention.status).toBe(400);
    expect(crossMention.body.code).toBe("CROSS_TENANT_REFERENCE");
  });

  it("returns 400 (never 500) for invalid ObjectIds", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "BadId Org" });

    const r1 = await ctx.owner.agent.get("/api/v1/workspaces/not-an-object-id");
    expect(r1.status).toBe(400);

    const r2 = await ctx.owner.agent.get(
      `/api/v1/workspaces/${ctx.workspace.id}/tasks/invalid-task-id`
    );
    expect(r2.status).toBe(400);

    const r3 = await ctx.owner.agent.patch(
      `/api/v1/workspaces/${ctx.workspace.id}/members/xyz`
    ).send({ role: "MEMBER" });
    expect(r3.status).toBe(400);
  });

  it("detects refresh token reuse (401 TOKEN_REUSE_DETECTED), revokes token family, and rejects expired tokens", async () => {
    const app = createApp();
    const email = nextEmail("reuse");
    const password = "Password123!";
    await createVerifiedUser({
      email,
      password,
      agent: createAgent({ app }),
    });

    const agent1 = createAgent({ app });
    const loginRes = await agent1
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);

    const initialRefresh = extractCookieValue(
      loginRes.headers["set-cookie"],
      COOKIE_NAMES.REFRESH_TOKEN
    );
    const initialCsrf = extractCookieValue(
      loginRes.headers["set-cookie"],
      COOKIE_NAMES.CSRF_TOKEN
    );
    expect(initialRefresh).toBeTruthy();
    expect(initialCsrf).toBeTruthy();

    // Legitimate rotation -> invalidates initialRefresh and creates token #2
    await agent1.post("/api/v1/auth/refresh").expect(200);

    // Attacker replays initialRefresh -> 401 TOKEN_REUSE_DETECTED & revokes family
    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("x-rate-limit-bypass", "1")
      .set(
        "Cookie",
        `${COOKIE_NAMES.REFRESH_TOKEN}=${encodeURIComponent(
          initialRefresh!
        )}; ${COOKIE_NAMES.CSRF_TOKEN}=${encodeURIComponent(initialCsrf!)}`
      )
      .set("X-CSRF-Token", initialCsrf!);

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe("TOKEN_REUSE_DETECTED");

    // Victim's rotated token #2 is now also revoked!
    const victimRetry = await agent1.post("/api/v1/auth/refresh");
    expect(victimRetry.status).toBe(401);

    // Expired refresh token is rejected with 401 REFRESH_INVALID
    const agent2 = createAgent({ app });
    const login2 = await agent2
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    const refresh2 = extractCookieValue(
      login2.headers["set-cookie"],
      COOKIE_NAMES.REFRESH_TOKEN
    );
    await RefreshTokenModel.updateOne(
      { tokenHash: sha256(refresh2!) },
      { $set: { expiresAt: new Date(Date.now() - 60_000) } }
    );

    const expiredRes = await agent2.post("/api/v1/auth/refresh");
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe("REFRESH_INVALID");
  });

  it("enforces CSRF protection on mutating requests (403 CSRF_INVALID)", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "CSRF Org" });

    // Missing X-CSRF-Token header
    ctx.owner.agent.setAutoAttachCsrf(false);
    const missingCsrf = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({ listId: ctx.defaultListId, title: "No CSRF" });
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.code).toBe("CSRF_INVALID");

    // Mismatched X-CSRF-Token header
    const wrongCsrf = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .set("X-CSRF-Token", "invalid-csrf-token-value")
      .send({ listId: ctx.defaultListId, title: "Wrong CSRF" });
    expect(wrongCsrf.status).toBe(403);
    expect(wrongCsrf.body.code).toBe("CSRF_INVALID");

    // Restoring autoAttachCsrf succeeds
    ctx.owner.agent.setAutoAttachCsrf(true);
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({ listId: ctx.defaultListId, title: "Valid CSRF" })
      .expect(201);
  });

  it("enforces rate limiting when bypassRateLimit is false (429)", async () => {
    const limitedAgent = createAgent({ bypassRateLimit: false });
    const limit = env.RATE_LIMIT_AUTH_MAX;

    for (let i = 0; i < limit; i += 1) {
      const res = await limitedAgent
        .post("/api/v1/auth/login")
        .send({ email: "ratelimit@example.com", password: "wrong" });
      expect(res.status).toBe(401);
    }

    const blockedRes = await limitedAgent
      .post("/api/v1/auth/login")
      .send({ email: "ratelimit@example.com", password: "wrong" });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("rejects dangerous uploads (.svg, .html, .exe) and unauthorized attachment downloads", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "UploadSec Org" });
    const otherUser = await createWorkspaceWithOwner({ workspaceName: "Other Sec" });

    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Upload Security Task",
    });

    const dangerousFiles = [
      { filename: "xss.svg", contentType: "image/svg+xml", content: "<svg/>" },
      { filename: "page.html", contentType: "text/html", content: "<html></html>" },
      {
        filename: "malware.exe",
        contentType: "application/octet-stream",
        content: "MZ",
      },
    ];

    for (const file of dangerousFiles) {
      const res = await ctx.owner.agent
        .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/attachments`)
        .attach("file", Buffer.from(file.content), {
          filename: file.filename,
          contentType: file.contentType,
        });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("UNSUPPORTED_MEDIA_TYPE");
    }

    const validUpload = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/attachments`)
      .attach("file", Buffer.from("%PDF-1.4\n%PulseFlow\n"), {
        filename: "spec.pdf",
        contentType: "application/pdf",
      })
      .expect(201);

    // Cross-workspace user cannot download attachment
    await otherUser.owner.agent
      .get(validUpload.body.data.attachment.url)
      .expect(403);
  });
});
