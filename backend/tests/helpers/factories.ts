import { expect } from "vitest";
import {
  getTestEmailOutbox,
  type CapturedEmail,
} from "../../src/infrastructure/email/email.service.js";
import type { InvitableRole } from "../../src/shared/constants/rbac.js";
import { createAgent, type TestAgent } from "./test-client.js";

let sequence = 0;

export function nextEmail(prefix = "user"): string {
  sequence += 1;
  return `${prefix}.${sequence}.${Date.now()}@example.com`;
}

export function findLatestEmailTo(recipient: string): CapturedEmail {
  const normalized = recipient.toLowerCase().trim();
  const matches = getTestEmailOutbox().filter(
    (mail) => mail.to.toLowerCase().trim() === normalized
  );
  const latest = matches[matches.length - 1];
  if (!latest) {
    throw new Error(`No email found in test outbox for ${recipient}`);
  }
  return latest;
}

export function extractVerificationData(mail: CapturedEmail): {
  code: string;
  token: string;
} {
  const codeMatch = /Verification Code:\s*(\d{6})/i.exec(mail.text);
  const tokenMatch = /token=([^&\s"']+)/i.exec(mail.text);
  if (!codeMatch?.[1] || !tokenMatch?.[1]) {
    throw new Error("Could not extract verification code/token from email");
  }
  return {
    code: codeMatch[1],
    token: decodeURIComponent(tokenMatch[1]),
  };
}

export function extractResetToken(mail: CapturedEmail): string {
  const tokenMatch = /token=([^&\s"']+)/i.exec(mail.text);
  if (!tokenMatch?.[1]) {
    throw new Error("Could not extract reset token from email");
  }
  return decodeURIComponent(tokenMatch[1]);
}

export function extractInvitationToken(mail: CapturedEmail): string {
  const tokenMatch = /\/accept-invitation\?token=([^&\s"']+)/i.exec(
    mail.text
  );
  if (!tokenMatch?.[1]) {
    throw new Error("Could not extract invitation token from email");
  }
  return decodeURIComponent(tokenMatch[1]);
}

export interface CreatedVerifiedUser {
  agent: TestAgent;
  user: {
    id: string;
    name: string;
    email: string;
    title: string;
    initials: string;
    emailVerified: boolean;
    hasCompletedOnboarding: boolean;
  };
  password: string;
}

export async function createVerifiedUser(overrides: {
  name?: string;
  email?: string;
  password?: string;
  title?: string;
  agent?: TestAgent;
} = {}): Promise<CreatedVerifiedUser> {
  const agent = overrides.agent ?? createAgent();
  const name = overrides.name ?? "Test User";
  const email = overrides.email ?? nextEmail("user");
  const password = overrides.password ?? "Password123!";

  const signupRes = await agent.post("/api/v1/auth/signup").send({
    name,
    email,
    password,
    ...(overrides.title ? { title: overrides.title } : {}),
  });
  expect(signupRes.status).toBe(201);

  const emailMsg = findLatestEmailTo(email);
  const { code } = extractVerificationData(emailMsg);

  const verifyRes = await agent.post("/api/v1/auth/verify-email").send({
    email,
    code,
  });
  expect(verifyRes.status).toBe(200);

  return {
    agent,
    user: verifyRes.body.data.user,
    password,
  };
}

export interface CreatedWorkspaceContext {
  owner: CreatedVerifiedUser;
  workspace: {
    id: string;
    name: string;
    slug: string;
    ownerId: string;
    defaultStatusIds: string[];
  };
  defaultSpaceId: string;
  defaultListId: string;
  statuses: Array<{
    id: string;
    name: string;
    category: string;
    isDefault: boolean;
  }>;
}

export async function createWorkspaceWithOwner(overrides: {
  ownerName?: string;
  ownerEmail?: string;
  workspaceName?: string;
  slug?: string;
} = {}): Promise<CreatedWorkspaceContext> {
  const owner = await createVerifiedUser({
    name: overrides.ownerName ?? "Workspace Owner",
    email: overrides.ownerEmail,
  });

  const wsRes = await owner.agent.post("/api/v1/workspaces").send({
    name: overrides.workspaceName ?? "Acme Workspace",
    ...(overrides.slug ? { slug: overrides.slug } : {}),
  });
  expect(wsRes.status).toBe(201);

  const { workspace, defaultSpaceId, defaultListId } = wsRes.body.data;

  const statusesRes = await owner.agent.get(
    `/api/v1/workspaces/${workspace.id}/statuses`
  );
  expect(statusesRes.status).toBe(200);

  return {
    owner,
    workspace,
    defaultSpaceId,
    defaultListId,
    statuses: statusesRes.body.data.statuses,
  };
}

export async function inviteAndAcceptNewMember(params: {
  ownerAgent: TestAgent;
  workspaceId: string;
  role: InvitableRole;
  name: string;
  email?: string;
  password?: string;
  teamIds?: string[];
}): Promise<CreatedVerifiedUser & { membership: { id: string; role: string } }> {
  const email = params.email ?? nextEmail(params.role.toLowerCase());
  const password = params.password ?? "MemberPass123!";

  const invRes = await params.ownerAgent
    .post(`/api/v1/workspaces/${params.workspaceId}/invitations`)
    .send({
      email,
      role: params.role,
      teamIds: params.teamIds ?? [],
    });
  expect(invRes.status).toBe(201);

  const invEmail = findLatestEmailTo(email);
  const token = extractInvitationToken(invEmail);

  const memberAgent = createAgent();
  const acceptRes = await memberAgent.post("/api/v1/invitations/accept").send({
    token,
    name: params.name,
    password,
  });
  expect(acceptRes.status).toBe(200);

  return {
    agent: memberAgent,
    user: acceptRes.body.data.user,
    password,
    membership: acceptRes.body.data.membership,
  };
}

export async function createTaskViaApi(params: {
  agent: TestAgent;
  workspaceId: string;
  listId: string;
  title?: string;
  description?: string;
  priority?: "URGENT" | "HIGH" | "NORMAL" | "LOW";
  statusId?: string;
  assigneeIds?: string[];
  tags?: string[];
  startDate?: string;
  dueDate?: string;
}): Promise<{
  id: string;
  key: string;
  title: string;
  statusId: string;
  listId: string;
  spaceId: string;
}> {
  const res = await params.agent
    .post(`/api/v1/workspaces/${params.workspaceId}/tasks`)
    .send({
      listId: params.listId,
      title: params.title ?? "Sample Task",
      ...(params.description !== undefined
        ? { description: params.description }
        : {}),
      ...(params.priority ? { priority: params.priority } : {}),
      ...(params.statusId ? { statusId: params.statusId } : {}),
      ...(params.assigneeIds ? { assigneeIds: params.assigneeIds } : {}),
      ...(params.tags ? { tags: params.tags } : {}),
      ...(params.startDate ? { startDate: params.startDate } : {}),
      ...(params.dueDate ? { dueDate: params.dueDate } : {}),
    });
  expect(res.status).toBe(201);
  return res.body.data.task;
}
