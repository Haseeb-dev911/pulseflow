import { describe, expect, it } from "vitest";
import { ActivityLogModel } from "../../src/modules/activity-logs/activity-log.model.js";
import { NotificationModel } from "../../src/modules/notifications/notification.model.js";
import { RecurringTaskSeriesModel } from "../../src/modules/recurring-tasks/recurring-series.model.js";
import { recurringTasksService } from "../../src/modules/recurring-tasks/recurring-tasks.service.js";
import { recurrenceSchedulerWorker } from "../../src/modules/recurring-tasks/workers/recurrence-scheduler.worker.js";
import { TaskModel } from "../../src/modules/tasks/task.model.js";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Recurring Tasks Module (Integration)", () => {
  it("creates a recurring series preserving template properties & subtasks, supports scheduled & missed catchup generation, and prevents duplicate concurrent generation", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Recurrence Core Org",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Assigned Engineer",
    });
    const watcher = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Watcher PM",
    });

    const cfRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields`)
      .send({ name: "Cost Center", type: "TEXT" })
      .expect(201);
    const customFieldId = cfRes.body.data.customField.id as string;

    // Schedule starting 2026-01-01 daily, without immediate occ #1 so scheduler generates missed schedules
    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks`)
      .send({
        listId: ctx.defaultListId,
        createInitialOccurrence: false,
        template: {
          title: "Daily Security Scan",
          description: "Inspect nightly vulnerability findings",
          priority: "HIGH",
          assigneeIds: [member.user.id],
          watcherIds: [watcher.user.id],
          tags: ["security", "ops"],
          estimatedMinutes: 45,
          durationDays: 1,
          customFieldValues: [{ fieldId: customFieldId, value: "SEC-01" }],
          copySubtasks: true,
          subtaskTemplates: [
            { title: "Check dependency alerts", order: 0 },
            { title: "Verify firewall rules", order: 1 },
          ],
        },
        schedule: {
          frequency: "DAILY",
          interval: 1,
          startDate: "2026-01-01T17:00:00.000Z",
          timezone: "UTC",
          endType: "AFTER_OCCURRENCES",
          maxOccurrences: 4,
        },
        generation: {
          strategy: "ON_SCHEDULE",
        },
      })
      .expect(201);

    const seriesId = createRes.body.data.series.id as string;
    expect(createRes.body.data.series.generatedCount).toBe(0);
    expect(createRes.body.data.series.status).toBe("ACTIVE");

    // 1. Concurrency test: 4 concurrent direct calls to generate occ #1 only produce ONE task
    const concurrentResults = await Promise.all([
      recurringTasksService.generateNextOccurrenceForSeries(
        ctx.workspace.id,
        seriesId,
        { now: new Date("2026-01-01T17:05:00.000Z") }
      ),
      recurringTasksService.generateNextOccurrenceForSeries(
        ctx.workspace.id,
        seriesId,
        { now: new Date("2026-01-01T17:05:00.000Z") }
      ),
      recurringTasksService.generateNextOccurrenceForSeries(
        ctx.workspace.id,
        seriesId,
        { now: new Date("2026-01-01T17:05:00.000Z") }
      ),
      recurringTasksService.generateNextOccurrenceForSeries(
        ctx.workspace.id,
        seriesId,
        { now: new Date("2026-01-01T17:05:00.000Z") }
      ),
    ]);
    const newlyCreatedCount = concurrentResults.filter((r) => r.created).length;
    expect(newlyCreatedCount).toBe(1);

    const tasksAfterRace = await TaskModel.find({
      workspaceId: ctx.workspace.id,
      recurrenceSeriesId: seriesId,
    }).exec();
    expect(tasksAfterRace).toHaveLength(1);
    const occ1 = concurrentResults.find((r) => r.created)!.task!;
    expect(occ1.recurrenceOccurrenceNumber).toBe(1);
    expect(occ1.priority).toBe("HIGH");
    expect(occ1.assigneeIds).toEqual([member.user.id]);
    expect(occ1.tags).toEqual(["security", "ops"]);
    expect(occ1.estimatedMinutes).toBe(45);
    expect(occ1.customFieldValues).toEqual([
      { fieldId: customFieldId, value: "SEC-01" },
    ]);
    expect(occ1.subtasks).toHaveLength(2);
    expect(occ1.subtasks.every((s) => s.completed === false)).toBe(true);
    expect(occ1.startDate?.slice(0, 10)).toBe("2025-12-31");
    expect(occ1.dueDate?.slice(0, 10)).toBe("2026-01-01");

    // 2. Missed schedule recovery + finite end condition (`maxOccurrences: 4`):
    // Jump clock to 2026-01-05 (missed Jan 2, Jan 3, Jan 4)
    const tickRes = await recurrenceSchedulerWorker.runScheduledTick(
      new Date("2026-01-05T18:00:00.000Z")
    );
    expect(tickRes.generatedOccurrencesCount).toBe(3);

    // Re-running tick at same timestamp is strictly idempotent (zero extra generations)
    const repeatTick = await recurrenceSchedulerWorker.runScheduledTick(
      new Date("2026-01-05T18:00:00.000Z")
    );
    expect(repeatTick.generatedOccurrencesCount).toBe(0);

    // Verify all 4 occurrences created and series auto-completed
    const detailRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks/${seriesId}`)
      .expect(200);
    expect(detailRes.body.data.series.status).toBe("COMPLETED");
    expect(detailRes.body.data.series.generatedCount).toBe(4);
    expect(detailRes.body.data.occurrences).toHaveLength(4);
    expect(detailRes.body.data.upcomingDates).toHaveLength(0);

    // Notifications (generated + series ended) and ActivityLogs exist
    const generatedNotifs = await NotificationModel.find({
      workspaceId: ctx.workspace.id,
      recipientId: member.user.id,
      type: "TASK_RECURRING_GENERATED",
    }).exec();
    expect(generatedNotifs.length).toBeGreaterThanOrEqual(4);

    const endedNotifs = await NotificationModel.find({
      workspaceId: ctx.workspace.id,
      recipientId: member.user.id,
      type: "TASK_RECURRING_ENDED",
    }).exec();
    expect(endedNotifs).toHaveLength(1);

    const activity = await ActivityLogModel.find({
      workspaceId: ctx.workspace.id,
      entityType: "RECURRING_TASK",
      entityId: seriesId,
    }).exec();
    expect(activity.length).toBeGreaterThanOrEqual(1);
  });

  it("supports WHEN_COMPLETED & BEFORE_DUE_DATE strategies plus upcoming notifications without duplicates", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Strategy Org",
    });
    const assignee = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Task Finisher",
    });
    const doneStatus = ctx.statuses.find((s) => s.category === "DONE")!;
    const openStatus = ctx.statuses.find((s) => s.category === "NOT_STARTED")!;

    // A. WHEN_COMPLETED strategy
    const completedSeriesRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks`)
      .send({
        listId: ctx.defaultListId,
        createInitialOccurrence: true,
        template: {
          title: "Backup Verification",
          assigneeIds: [assignee.user.id],
          statusId: openStatus.id,
        },
        schedule: {
          frequency: "CUSTOM",
          customUnit: "DAYS",
          interval: 3,
          startDate: "2026-04-01T17:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
        generation: {
          strategy: "WHEN_COMPLETED",
        },
      })
      .expect(201);

    const occ1 = completedSeriesRes.body.data.initialTask as { id: string };
    const completedSeriesId = completedSeriesRes.body.data.series.id as string;

    // Assignee completes occ #1 -> automatically generates occ #2 cleanly
    await assignee.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${occ1.id}`)
      .send({ statusId: doneStatus.id })
      .expect(200);

    const afterCompleteDetail = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks/${completedSeriesId}`
      )
      .expect(200);
    expect(afterCompleteDetail.body.data.series.generatedCount).toBe(2);
    expect(afterCompleteDetail.body.data.occurrences).toHaveLength(2);

    // Re-opening and re-completing occ #1 MUST NOT duplicate occ #3
    await assignee.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${occ1.id}`)
      .send({ statusId: openStatus.id })
      .expect(200);
    await assignee.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${occ1.id}`)
      .send({ statusId: doneStatus.id })
      .expect(200);

    const afterRecompleteDetail = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks/${completedSeriesId}`
      )
      .expect(200);
    expect(afterRecompleteDetail.body.data.series.generatedCount).toBe(2);

    // B. BEFORE_DUE_DATE strategy (due Apr 20, create 3 days before = Apr 17)
    const beforeDueRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks`)
      .send({
        listId: ctx.defaultListId,
        createInitialOccurrence: false,
        template: {
          title: "Board Deck Prep",
          assigneeIds: [assignee.user.id],
        },
        schedule: {
          frequency: "MONTHLY",
          interval: 1,
          monthlyMode: "DAY_OF_MONTH",
          daysOfMonth: [20],
          startDate: "2026-04-20T17:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
        generation: {
          strategy: "BEFORE_DUE_DATE",
          daysBeforeDue: 3,
        },
      })
      .expect(201);

    const beforeSeriesId = beforeDueRes.body.data.series.id as string;
    expect(
      (beforeDueRes.body.data.series.nextTriggerAt as string).slice(0, 10)
    ).toBe("2026-04-17");

    // On Apr 16: not triggered yet
    await recurrenceSchedulerWorker.runScheduledTick(
      new Date("2026-04-16T12:00:00.000Z")
    );
    let checkBefore = await RecurringTaskSeriesModel.findById(
      beforeSeriesId
    ).exec();
    expect(checkBefore?.generatedCount).toBe(0);

    // On Apr 17 18:00: generates occ #1 with dueDate Apr 20!
    await recurrenceSchedulerWorker.runScheduledTick(
      new Date("2026-04-17T18:00:00.000Z")
    );
    checkBefore = await RecurringTaskSeriesModel.findById(beforeSeriesId).exec();
    expect(checkBefore?.generatedCount).toBe(1);
    const createdOcc = await TaskModel.findById(checkBefore?.latestTaskId).exec();
    expect(createdOcc?.dueDate?.toISOString().slice(0, 10)).toBe("2026-04-20");

    // C. ON_SCHEDULE upcoming notification (24h before nextDueDate, sent once idempotently)
    const upcomingSeriesRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks`)
      .send({
        listId: ctx.defaultListId,
        createInitialOccurrence: true,
        template: {
          title: "Monthly Payroll Close",
          assigneeIds: [assignee.user.id],
        },
        schedule: {
          frequency: "MONTHLY",
          interval: 1,
          monthlyMode: "DAY_OF_MONTH",
          daysOfMonth: [20],
          startDate: "2026-04-20T17:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
        generation: {
          strategy: "ON_SCHEDULE",
        },
      })
      .expect(201);
    const upcomingSeriesId = upcomingSeriesRes.body.data.series.id as string;

    await recurrenceSchedulerWorker.runScheduledTick(
      new Date("2026-05-19T20:00:00.000Z")
    );
    await recurrenceSchedulerWorker.runScheduledTick(
      new Date("2026-05-19T21:00:00.000Z")
    );
    const upcomingNotifs = await NotificationModel.find({
      workspaceId: ctx.workspace.id,
      recipientId: assignee.user.id,
      type: "TASK_RECURRING_UPCOMING",
      entityId: upcomingSeriesId,
    }).exec();
    expect(upcomingNotifs).toHaveLength(1);
  });

  it("supports THIS_ONLY, THIS_AND_FUTURE, and ENTIRE_SERIES edit scopes while preserving individually detached occurrences", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Edit Scopes Org",
    });

    const createRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks`)
      .send({
        listId: ctx.defaultListId,
        createInitialOccurrence: true,
        template: {
          title: "Weekly Standup Notes",
          priority: "NORMAL",
        },
        schedule: {
          frequency: "WEEKLY",
          interval: 1,
          weekdays: [1],
          startDate: "2026-02-02T10:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
        generation: { strategy: "ON_SCHEDULE" },
      })
      .expect(201);

    const seriesId = createRes.body.data.series.id as string;
    const occ1Id = createRes.body.data.initialTask.id as string;

    const gen2 = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks/${seriesId}/generate-now`
      )
      .expect(200);
    const occ2Id = gen2.body.data.task.id as string;

    const gen3 = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks/${seriesId}/generate-now`
      )
      .expect(200);
    const occ3Id = gen3.body.data.task.id as string;

    // 1. Edit ONLY occ #2 -> marks occ #2 detached (`isRecurrenceDetached: true`)
    const patchOcc2 = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${occ2Id}`)
      .send({
        title: "Custom Sprint Retro #2",
        recurrenceEditScope: "THIS_ONLY",
      })
      .expect(200);
    expect(patchOcc2.body.data.task.isRecurrenceDetached).toBe(true);
    expect(patchOcc2.body.data.task.title).toBe("Custom Sprint Retro #2");

    // 2. Edit ENTIRE_SERIES -> updates non-detached occ #1 & #3, PRESERVES detached occ #2!
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/recurring-tasks/${seriesId}`)
      .send({
        editScope: "ENTIRE_SERIES",
        template: {
          title: "Weekly Sync Summary v2",
          priority: "URGENT",
        },
      })
      .expect(200);

    const t1 = await TaskModel.findById(occ1Id).exec();
    const t2 = await TaskModel.findById(occ2Id).exec();
    const t3 = await TaskModel.findById(occ3Id).exec();
    expect(t1?.title).toBe("Weekly Sync Summary v2");
    expect(t1?.priority).toBe("URGENT");
    expect(t2?.title).toBe("Custom Sprint Retro #2"); // Individually modified occurrence preserved!
    expect(t2?.priority).toBe("NORMAL");
    expect(t3?.title).toBe("Weekly Sync Summary v2");
    expect(t3?.priority).toBe("URGENT");

    // 3. Edit THIS_AND_FUTURE from occ #3 -> leaves occ #1 untouched, updates occ #3 + series template!
    await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${occ3Id}`)
      .send({
        title: "Future Standup v3",
        recurrenceEditScope: "THIS_AND_FUTURE",
      })
      .expect(200);

    const t1After = await TaskModel.findById(occ1Id).exec();
    const t3After = await TaskModel.findById(occ3Id).exec();
    const seriesAfter = await RecurringTaskSeriesModel.findById(seriesId).exec();
    expect(t1After?.title).toBe("Weekly Sync Summary v2");
    expect(t3After?.title).toBe("Future Standup v3");
    expect(seriesAfter?.template.title).toBe("Future Standup v3");
  });

  it("supports Pause, Resume, Stop, Delete (keep vs purge tasks), Calendar preview, Private Space ACL, RBAC & workspace isolation", async () => {
    const wsA = await createWorkspaceWithOwner({ workspaceName: "Org Alpha" });
    const wsB = await createWorkspaceWithOwner({ workspaceName: "Org Beta" });

    const creator = await inviteAndAcceptNewMember({
      ownerAgent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      role: "MEMBER",
      name: "Series Creator",
    });
    const otherMember = await inviteAndAcceptNewMember({
      ownerAgent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      role: "MEMBER",
      name: "Other Member",
    });
    const guest = await inviteAndAcceptNewMember({
      ownerAgent: wsA.owner.agent,
      workspaceId: wsA.workspace.id,
      role: "GUEST",
      name: "Restricted Guest",
    });

    // Private space with only Owner + Creator
    const privSpaceRes = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/spaces`)
      .send({
        name: "Private SecOps",
        isPrivate: true,
        memberIds: [wsA.owner.user.id, creator.user.id],
      })
      .expect(201);
    const privSpaceId = privSpaceRes.body.data.space.id as string;

    const privListRes = await wsA.owner.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/lists`)
      .send({ spaceId: privSpaceId, name: "Private Audits" })
      .expect(201);
    const privListId = privListRes.body.data.list.id as string;

    // Invalid IANA timezone rejected -> 400
    await creator.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks`)
      .send({
        listId: privListId,
        template: { title: "Bad TZ" },
        schedule: {
          frequency: "DAILY",
          interval: 1,
          startDate: "2026-06-01T12:00:00.000Z",
          timezone: "Invalid/Zone",
          endType: "NEVER",
        },
      })
      .expect(400);

    // Guest cannot create recurring task -> 403
    await guest.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks`)
      .send({
        listId: wsA.defaultListId,
        template: { title: "Guest Blocked" },
        schedule: {
          frequency: "DAILY",
          interval: 1,
          startDate: "2026-06-01T12:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
      })
      .expect(403);

    // Attach recurrence to an existing private task
    const seedTask = await createTaskViaApi({
      agent: creator.agent,
      workspaceId: wsA.workspace.id,
      listId: privListId,
      title: "Private Weekly Audit",
    });

    const attachRes = await creator.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks`)
      .send({
        listId: privListId,
        sourceTaskId: seedTask.id,
        template: { title: "Private Weekly Audit" },
        schedule: {
          frequency: "WEEKLY",
          interval: 1,
          weekdays: [1],
          startDate: "2026-06-01T12:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
      })
      .expect(201);
    const seriesId = attachRes.body.data.series.id as string;

    // Cross-workspace isolation -> 403
    await wsB.owner.agent
      .get(`/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${seriesId}`)
      .expect(403);

    // Non-creator member cannot see private-space series in calendar preview or detail
    const otherPreview = await otherMember.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/calendar-preview?from=2026-06-01T00:00:00.000Z&to=2026-06-30T23:59:59.000Z`
      )
      .expect(200);
    expect(otherPreview.body.data.occurrences).toHaveLength(0);

    await otherMember.agent
      .get(`/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${seriesId}`)
      .expect(403);

    // Non-creator member cannot pause or stop creator's series
    const publicSeriesRes = await creator.agent
      .post(`/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks`)
      .send({
        listId: wsA.defaultListId,
        template: { title: "Shared Sprint Hygiene" },
        schedule: {
          frequency: "WEEKLY",
          interval: 1,
          weekdays: [5],
          startDate: "2026-06-05T12:00:00.000Z",
          timezone: "UTC",
          endType: "NEVER",
        },
      })
      .expect(201);
    const pubSeriesId = publicSeriesRes.body.data.series.id as string;
    const pubInitialTaskId = publicSeriesRes.body.data.initialTask.id as string;

    await otherMember.agent
      .post(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${pubSeriesId}/pause`
      )
      .expect(403);

    // Creator can pause -> resume -> stop
    const pausedRes = await creator.agent
      .post(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${pubSeriesId}/pause`
      )
      .expect(200);
    expect(pausedRes.body.data.series.status).toBe("PAUSED");

    const resumedRes = await creator.agent
      .post(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${pubSeriesId}/resume`
      )
      .expect(200);
    expect(resumedRes.body.data.series.status).toBe("ACTIVE");

    // Calendar preview returns June dates for creator & owner
    const creatorPreview = await creator.agent
      .get(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/calendar-preview?from=2026-06-01T00:00:00.000Z&to=2026-06-30T23:59:59.000Z`
      )
      .expect(200);
    expect(creatorPreview.body.data.occurrences.length).toBeGreaterThanOrEqual(4);

    const stoppedRes = await creator.agent
      .post(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${pubSeriesId}/stop`
      )
      .expect(200);
    expect(stoppedRes.body.data.series.status).toBe("STOPPED");

    // MEMBER without task:delete permission receives 403 on DELETE series
    await creator.agent
      .delete(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${pubSeriesId}?deleteOccurrences=false`
      )
      .expect(403);

    // Owner (with task:delete) deletes keeping tasks (`deleteOccurrences=false`) -> detaches initial task cleanly
    await wsA.owner.agent
      .delete(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${pubSeriesId}?deleteOccurrences=false`
      )
      .expect(200);
    const keptTask = await TaskModel.findById(pubInitialTaskId).exec();
    expect(keptTask).toBeTruthy();
    expect(keptTask?.recurrenceSeriesId).toBeNull();

    // Workspace owner can delete private series with `deleteOccurrences=true`
    await wsA.owner.agent
      .delete(
        `/api/v1/workspaces/${wsA.workspace.id}/recurring-tasks/${seriesId}?deleteOccurrences=true`
      )
      .expect(200);
    const purgedTask = await TaskModel.findById(seedTask.id).exec();
    expect(purgedTask).toBeNull();
  });
});
