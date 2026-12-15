import { describe, expect, it } from "vitest";
import { createRootAutomationContext } from "../../src/modules/automations/events/automation-events.js";
import { domainEventBus } from "../../src/modules/automations/events/domain-event-bus.js";
import { AutomationExecutionModel } from "../../src/modules/automations/services/automation-execution.model.js";
import { automationEngine } from "../../src/modules/automations/services/automation-engine.service.js";
import { automationSchedulerWorker } from "../../src/modules/automations/workers/automation-scheduler.worker.js";
import { GoalModel } from "../../src/modules/goals/goal.model.js";
import { NotificationModel } from "../../src/modules/notifications/notification.model.js";
import { TaskModel } from "../../src/modules/tasks/task.model.js";
import { taskService } from "../../src/modules/tasks/task.service.js";
import {
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Backend Workflow Automations (Integration)", () => {
  it("runs task triage, comment blocker flag, parent auto-completion on subtasks, and dependency unblocking", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Auto Org" });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Auto Worker",
    });

    // 1. Urgent unassigned task -> auto-tagged urgent-triage + manager notification
    const urgentTaskRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Investigate prod latency spike",
        priority: "URGENT",
      })
      .expect(201);
    const urgentTaskId = urgentTaskRes.body.data.task.id as string;

    await domainEventBus.flushAll();

    const urgentReloaded = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${urgentTaskId}`)
      .expect(200);
    expect(urgentReloaded.body.data.task.tags).toContain("urgent-triage");

    // 2. Comment with `#blocked` -> auto-tagged blocked + comment reply
    await member.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${urgentTaskId}/comments`
      )
      .send({ body: "Waiting on third-party DNS #blocked" })
      .expect(201);

    await domainEventBus.flushAll();

    const blockedTaskRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${urgentTaskId}`)
      .expect(200);
    expect(blockedTaskRes.body.data.task.tags).toContain("blocked");

    // 3. Parent task with 2 subtasks: completing all subtasks auto-completes parent task
    const parentRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Parent Release Checklist",
        assigneeIds: [member.user.id],
      })
      .expect(201);
    const parentTaskId = parentRes.body.data.task.id as string;

    // Downstream task blocked by parent task
    const downstreamRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Deploy After Checklist",
        assigneeIds: [member.user.id],
        tags: ["blocked"],
      })
      .expect(201);
    const downstreamTaskId = downstreamRes.body.data.task.id as string;

    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${downstreamTaskId}/dependencies`
      )
      .send({ dependsOnTaskId: parentTaskId })
      .expect(201);

    const sub1Res = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${parentTaskId}/subtasks`
      )
      .send({ title: "Run build" })
      .expect(201);
    const sub2Res = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${parentTaskId}/subtasks`
      )
      .send({ title: "Verify staging" })
      .expect(201);

    await member.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${parentTaskId}/subtasks/${sub1Res.body.data.subtask.id}`
      )
      .send({ completed: true })
      .expect(200);
    await member.agent
      .patch(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${parentTaskId}/subtasks/${sub2Res.body.data.subtask.id}`
      )
      .send({ completed: true })
      .expect(200);

    await domainEventBus.flushAll();

    // Verify parent moved to DONE status automatically
    const statusesRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/statuses`)
      .expect(200);
    const doneStatus = statusesRes.body.data.statuses.find(
      (s: { category: string }) => s.category === "DONE"
    );
    const parentAfter = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${parentTaskId}`)
      .expect(200);
    expect(parentAfter.body.data.task.statusId).toBe(doneStatus.id);

    // Verify downstream blocked task was unblocked (`blocked` tag removed + notification created)
    const downstreamAfter = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${downstreamTaskId}`)
      .expect(200);
    expect(downstreamAfter.body.data.task.tags).not.toContain("blocked");

    const unblockNotifs = await NotificationModel.find({
      workspaceId: ctx.workspace.id,
      entityId: downstreamTaskId,
    }).lean();
    expect(unblockNotifs.some((n) => n.title.includes("unblocked"))).toBe(true);

    // Execution logs visible to workspace:manage, denied for plain MEMBER
    await member.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/automations/executions`)
      .expect(403);

    const auditRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/automations/executions`)
      .expect(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(3);
  });

  it("escalates urgent public form submissions and prevents duplicate / looped executions", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Form Auto Org" });

    const formRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/forms`)
      .send({
        title: "Incident Intake",
        spaceId: ctx.defaultSpaceId,
        targetListId: ctx.defaultListId,
        isPublished: true,
        autoCreateTask: true,
        fields: [
          {
            id: "f_summary",
            type: "SHORT_TEXT",
            label: "Summary",
            required: true,
            mapsToTaskProperty: "title",
          },
        ],
      })
      .expect(201);
    const slug = formRes.body.data.publicSlug as string;

    await ctx.owner.agent
      .post(`/api/v1/public/forms/${slug}/submit`)
      .send({
        answers: [
          { fieldId: "f_summary", value: "URGENT production outage in EU" },
        ],
      })
      .expect(201);

    await domainEventBus.flushAll();

    const tasks = await TaskModel.find({ workspaceId: ctx.workspace.id }).lean();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].priority).toBe("URGENT");
    expect(tasks[0].tags).toContain("form-escalation");

    // Loop prevention: event at MAX_AUTOMATION_DEPTH is recorded as SKIPPED_LOOP and not re-executed
    const loopTaskId = tasks[0]._id.toString();
    await automationEngine.handleEvent({
      type: "task.created",
      eventId: `loop-test-${Date.now()}`,
      workspaceId: ctx.workspace.id,
      actorId: ctx.owner.user.id,
      occurredAt: new Date().toISOString(),
      context: {
        correlationId: "loop-corr-1",
        depth: 3,
        visitedRules: [],
      },
      payload: {
        task: {
          id: loopTaskId,
          key: tasks[0].key,
          workspaceId: ctx.workspace.id,
          spaceId: ctx.defaultSpaceId,
          listId: ctx.defaultListId,
          title: "Loop check",
          description: "",
          statusId: tasks[0].statusId.toString(),
          priority: "URGENT",
          assigneeIds: [],
          watcherIds: [],
          reporterId: ctx.owner.user.id,
          tags: [],
        },
      },
    });

    // Idempotency: task.urgent_unassigned_triage uses taskId as idempotencyKey so duplicate is ignored cleanly
    const execCount = await AutomationExecutionModel.countDocuments({
      workspaceId: ctx.workspace.id,
      ruleId: "task.urgent_unassigned_triage",
      entityId: loopTaskId,
    });
    expect(execCount).toBe(1);
  });

  it("handles worker retries/dead-letter and scheduled due-soon/overdue/inactive/goal ticks safely", async () => {
    const ctx = await createWorkspaceWithOwner({ workspaceName: "Schedule Org" });
    const otherWs = await createWorkspaceWithOwner({ workspaceName: "Other Org" });

    // Create an overdue task and an inactive task
    const overdueRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Overdue Deliverable",
        priority: "NORMAL",
        dueDate: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
      })
      .expect(201);
    const overdueId = overdueRes.body.data.task.id as string;

    const inactiveRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Stale Task",
      })
      .expect(201);
    await TaskModel.updateOne(
      { _id: inactiveRes.body.data.task.id },
      { $set: { updatedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) } },
      { timestamps: false }
    );

    // Overdue goal
    await GoalModel.create({
      workspaceId: ctx.workspace.id,
      title: "Q4 Release Goal",
      status: "ON_TRACK",
      ownerId: ctx.owner.user.id,
      dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    const tick1 = await automationSchedulerWorker.runScheduledTick();
    expect(tick1.overdueTaskCount).toBeGreaterThanOrEqual(1);
    expect(tick1.inactiveTaskCount).toBeGreaterThanOrEqual(1);
    expect(tick1.overdueGoalCount).toBeGreaterThanOrEqual(1);

    const overdueTask = await TaskModel.findById(overdueId).lean();
    expect(overdueTask?.tags).toContain("overdue");
    expect(overdueTask?.priority).toBe("HIGH");

    // Second tick on same day must be idempotent (no duplicate overdue execution records)
    const beforeCount = await AutomationExecutionModel.countDocuments({
      workspaceId: ctx.workspace.id,
      ruleId: "schedule.task_overdue_escalation",
      entityId: overdueId,
    });
    await automationSchedulerWorker.runScheduledTick();
    const afterCount = await AutomationExecutionModel.countDocuments({
      workspaceId: ctx.workspace.id,
      ruleId: "schedule.task_overdue_escalation",
      entityId: overdueId,
    });
    expect(afterCount).toBe(beforeCount);

    // Cross-workspace isolation on execution audit endpoint
    await otherWs.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/automations/executions`)
      .expect(403);

    // Verify retry scheduling transitions to SUCCEEDED on worker retry
    const retryExecution = await AutomationExecutionModel.create({
      workspaceId: ctx.workspace.id,
      ruleId: "schedule.recurring_digest_audit",
      ruleName: "Retry Test",
      eventType: "schedule.recurring_digest",
      eventId: "retry-ev-1",
      entityType: "WORKSPACE",
      entityId: ctx.workspace.id,
      idempotencyKey: `retry-test:${Date.now()}`,
      correlationId: "retry-corr-1",
      depth: 0,
      status: "RETRY_SCHEDULED",
      attempts: 1,
      maxAttempts: 3,
      nextRetryAt: new Date(Date.now() - 1000),
      payloadSnapshot: {
        type: "schedule.recurring_digest",
        eventId: "retry-ev-1",
        workspaceId: ctx.workspace.id,
        actorId: ctx.owner.user.id,
        occurredAt: new Date().toISOString(),
        context: createRootAutomationContext("retry-corr-1"),
        payload: { periodKey: "2026-12-16-retry-test" },
      },
    });

    const retried = await automationEngine.processDueRetries();
    expect(retried).toBe(1);
    const updatedRetry = await AutomationExecutionModel.findById(
      retryExecution._id
    ).lean();
    expect(updatedRetry?.status).toBe("SUCCEEDED");
    expect(updatedRetry?.attempts).toBe(2);

    // Parallel tag mutations do not clobber each other
    const tagRaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Parallel Tag Task",
      })
      .expect(201);
    const raceTaskId = tagRaceRes.body.data.task.id as string;

    await Promise.all([
      taskService.mutateTaskTags(ctx.workspace.id, ctx.owner.user.id, raceTaskId, {
        add: ["alpha"],
      }),
      taskService.mutateTaskTags(ctx.workspace.id, ctx.owner.user.id, raceTaskId, {
        add: ["beta"],
      }),
    ]);
    await domainEventBus.flushAll();

    const raceReloaded = await TaskModel.findById(raceTaskId).lean();
    expect(raceReloaded?.tags).toEqual(
      expect.arrayContaining(["alpha", "beta"])
    );

    // Dead-letter exhaustion when maxAttempts is reached on an unregistered rule
    const deadLetterDoc = await AutomationExecutionModel.create({
      workspaceId: ctx.workspace.id,
      ruleId: "nonexistent.rule",
      ruleName: "Exhausted Rule",
      eventType: "schedule.recurring_digest",
      eventId: "dl-ev-1",
      entityType: "WORKSPACE",
      entityId: ctx.workspace.id,
      idempotencyKey: `dead-letter-test:${Date.now()}`,
      correlationId: "dl-corr-1",
      depth: 0,
      status: "RETRY_SCHEDULED",
      attempts: 2,
      maxAttempts: 3,
      nextRetryAt: new Date(Date.now() - 1000),
      payloadSnapshot: {
        type: "schedule.recurring_digest",
        eventId: "dl-ev-1",
        workspaceId: ctx.workspace.id,
        actorId: ctx.owner.user.id,
        occurredAt: new Date().toISOString(),
        payload: { periodKey: "2026-12-16-dl" },
      },
    });
    await automationEngine.processDueRetries();
    const deadReloaded = await AutomationExecutionModel.findById(
      deadLetterDoc._id
    ).lean();
    expect(deadReloaded?.status).toBe("DEAD_LETTER");
    expect(deadReloaded?.errorMessage).toContain("no longer registered");
  });
});
