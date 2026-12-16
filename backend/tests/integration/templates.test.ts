import { describe, expect, it, vi } from "vitest";
import { CustomFieldModel } from "../../src/modules/custom-fields/custom-field.model.js";
import { CustomStatusModel } from "../../src/modules/custom-statuses/custom-status.model.js";
import { FolderModel } from "../../src/modules/folders/folder.model.js";
import { ListModel } from "../../src/modules/lists/list.model.js";
import { SpaceModel } from "../../src/modules/spaces/space.model.js";
import { SubtaskModel } from "../../src/modules/subtasks/subtask.model.js";
import { TaskDependencyModel } from "../../src/modules/tasks/task-dependency.model.js";
import { TaskModel } from "../../src/modules/tasks/task.model.js";
import { taskRepository } from "../../src/modules/tasks/task.repository.js";
import {
  ProjectTemplateModel,
  TaskTemplateModel,
} from "../../src/modules/templates/template.model.js";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";

describe("Task & Project Templates Module (Integration & Security)", () => {
  it("supports Task Template CRUD, save from existing task (nested subtasks, checklists, custom fields, dependencies, attachments), selective apply, duplicate, archive, and storage preservation", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Templates Task Org",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Blueprint Member",
    });

    // Create custom field + blocking dependency task + source task
    const cfRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields`)
      .send({ name: "Environment", type: "TEXT", required: false })
      .expect(201);
    const customFieldId = cfRes.body.data.customField.id as string;

    const blockerTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Provision Staging",
    });

    const sourceTaskRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: ctx.defaultListId,
        title: "Deploy Service Release",
        description: "Execute standard release validation",
        priority: "HIGH",
        assigneeIds: [member.user.id],
        tags: ["release", "ops"],
        estimatedMinutes: 90,
        customFieldValues: [{ fieldId: customFieldId, value: "production" }],
        checklists: [
          { id: "chk-1", title: "Verify migrations", completed: true, order: 0 },
          { id: "chk-2", title: "Run smoke suite", completed: false, order: 1 },
        ],
      })
      .expect(201);
    const sourceTask = sourceTaskRes.body.data.task;

    // Add dependency & 2-level nested subtasks + real attachment
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTask.id}/dependencies`
      )
      .send({ dependsOnTaskId: blockerTask.id })
      .expect(201);

    const parentSubRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTask.id}/subtasks`
      )
      .send({ title: "Pre-flight Checks", completed: true, order: 0 })
      .expect(201);
    const parentSubId = parentSubRes.body.data.subtask.id as string;

    const childSubRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTask.id}/subtasks`
      )
      .send({
        parentSubtaskId: parentSubId,
        title: "Check Env Secrets",
        completed: false,
        order: 1,
      })
      .expect(201);
    const childSubId = childSubRes.body.data.subtask.id as string;

    const uploadRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTask.id}/attachments`
      )
      .attach("file", Buffer.from("release-runbook-v1"), "runbook.txt")
      .expect(201);
    const sourceAttachmentId = uploadRes.body.data.attachment.id as string;

    // Save Task as Template
    const saveRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/from-task/${sourceTask.id}`
      )
      .send({
        name: "Production Release Template",
        description: "Standardized production release procedure",
        category: "DevOps",
        visibility: "WORKSPACE",
        includeDescription: true,
        includeSubtasks: true,
        includeChecklists: true,
        includeCustomFields: true,
        includeEstimatedMinutes: true,
        includeAssignees: true,
        includeDependencies: true,
        includeAttachments: true,
        includeTags: true,
      })
      .expect(201);

    const template = saveRes.body.data.template;
    expect(template.name).toBe("Production Release Template");
    expect(template.template.subtasks).toHaveLength(2);
    expect(template.template.subtasks[1].parentKey).toBe(
      template.template.subtasks[0].key
    );
    expect(template.template.checklistItems).toHaveLength(2);
    expect(template.template.checklistItems[0].completed).toBe(false);
    expect(template.template.customFields).toHaveLength(1);
    expect(template.template.dependencyTaskIds).toEqual([blockerTask.id]);
    expect(template.template.attachments).toHaveLength(1);
    expect(template.template.attachments[0].storageKey).toBeUndefined();

    // Apply Template into default list
    const applyRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${template.id}/apply`
      )
      .send({
        listId: ctx.defaultListId,
        titleOverride: "Deploy v2.4.0",
        includeDescription: true,
        includeSubtasks: true,
        includeChecklists: true,
        includeCustomFields: true,
        includeEstimatedMinutes: true,
        includeAssignees: true,
        includeDependencies: true,
        includeAttachments: true,
        includeTags: true,
      })
      .expect(201);

    const appliedTask = applyRes.body.data.task;
    expect(appliedTask.id).not.toBe(sourceTask.id);
    expect(appliedTask.title).toBe("Deploy v2.4.0");
    expect(appliedTask.estimatedMinutes).toBe(90);
    expect(appliedTask.assigneeIds).toEqual([member.user.id]);
    expect(appliedTask.checklists).toHaveLength(2);
    expect(appliedTask.dependencyTaskIds).toEqual([blockerTask.id]);
    expect(appliedTask.customFieldValues).toEqual([
      { fieldId: customFieldId, value: "production" },
    ]);

    // Nested subtask IDs were freshly created and remapped cleanly
    expect(appliedTask.subtasks).toHaveLength(2);
    const appliedParent = appliedTask.subtasks.find(
      (s: { title: string }) => s.title === "Pre-flight Checks"
    );
    const appliedChild = appliedTask.subtasks.find(
      (s: { title: string }) => s.title === "Check Env Secrets"
    );
    expect(appliedParent.id).not.toBe(parentSubId);
    expect(appliedChild.id).not.toBe(childSubId);
    expect(appliedChild.parentSubtaskId).toBe(appliedParent.id);

    // Attachment cloned & blob preserved even if original attachment is deleted
    const clonedAttachments = applyRes.body.data.attachments;
    expect(clonedAttachments).toHaveLength(1);
    expect(clonedAttachments[0].id).not.toBe(sourceAttachmentId);

    await ctx.owner.agent
      .delete(
        `/api/v1/workspaces/${ctx.workspace.id}/attachments/${sourceAttachmentId}`
      )
      .expect(200);

    const downloadRes = await ctx.owner.agent
      .get(
        `/api/v1/workspaces/${ctx.workspace.id}/attachments/${clonedAttachments[0].id}/download`
      )
      .expect(200);
    expect(downloadRes.text).toBe("release-runbook-v1");

    // Source task was never mutated & usageCount incremented
    const sourceCheck = await TaskModel.findById(sourceTask.id).lean().exec();
    expect(sourceCheck?.title).toBe("Deploy Service Release");
    const tplAfterApply = await TaskTemplateModel.findById(template.id)
      .lean()
      .exec();
    expect(tplAfterApply?.usageCount).toBe(1);

    // Duplicate, Edit, Archive, Restore & Delete
    const dupRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${template.id}/duplicate`
      )
      .expect(201);
    const dupId = dupRes.body.data.template.id as string;
    expect(dupRes.body.data.template.name).toContain("(Copy)");

    const editRes = await ctx.owner.agent
      .patch(`/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${dupId}`)
      .send({ name: "Updated Clone Template" })
      .expect(200);
    expect(editRes.body.data.template.name).toBe("Updated Clone Template");

    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${dupId}/archive`
      )
      .expect(200);

    // Applying archived template must be rejected
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${dupId}/apply`
      )
      .send({ listId: ctx.defaultListId })
      .expect(400);

    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${dupId}/restore`
      )
      .expect(200);

    await ctx.owner.agent
      .delete(`/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${dupId}`)
      .expect(200);
    await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/templates/tasks/${dupId}`)
      .expect(404);
  });

  it("saves an existing Space as a Project Template and atomically applies it with fresh IDs, custom statuses/fields, views, folders, lists, nested subtasks, and remapped task dependencies", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Templates Project Org",
    });

    // Create a custom Space with statuses, custom field, folder, two lists, 2 dependent tasks + nested subtasks
    const stTodoRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/statuses`)
      .send({ name: "Backlog", color: "#3B82F6", category: "NOT_STARTED" })
      .expect(201);
    const stDoneRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/statuses`)
      .send({ name: "Shipped", color: "#10B981", category: "DONE" })
      .expect(201);
    const stTodoId = stTodoRes.body.data.status.id as string;
    const stDoneId = stDoneRes.body.data.status.id as string;

    const spaceRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/spaces`)
      .send({
        name: "Engineering Hub",
        description: "Core product delivery space",
        defaultView: "BOARD",
        enabledViews: ["LIST", "BOARD", "TIMELINE"],
        statusIds: [stTodoId, stDoneId],
      })
      .expect(201);
    const sourceSpaceId = spaceRes.body.data.space.id as string;

    const cfRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/custom-fields`)
      .send({ spaceId: sourceSpaceId, name: "Sprint Points", type: "NUMBER" })
      .expect(201);
    const sourceFieldId = cfRes.body.data.customField.id as string;

    const folderRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/folders`)
      .send({ spaceId: sourceSpaceId, name: "Backend Workstream" })
      .expect(201);
    const sourceFolderId = folderRes.body.data.folder.id as string;

    const listARes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: sourceSpaceId,
        folderId: sourceFolderId,
        name: "API Milestones",
        defaultView: "TIMELINE",
        enabledViews: ["LIST", "TIMELINE"],
        statusIds: [stTodoId, stDoneId],
      })
      .expect(201);
    const sourceListAId = listARes.body.data.list.id as string;

    const listBRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/lists`)
      .send({
        spaceId: sourceSpaceId,
        name: "Launch Checklist",
        defaultView: "LIST",
        statusIds: [stTodoId, stDoneId],
      })
      .expect(201);
    const sourceListBId = listBRes.body.data.list.id as string;

    const taskARes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: sourceListAId,
        title: "Design DB Schema",
        statusId: stTodoId,
        customFieldValues: [{ fieldId: sourceFieldId, value: 8 }],
        checklists: [{ id: "c1", title: "Review indexes", completed: false, order: 0 }],
      })
      .expect(201);
    const sourceTaskAId = taskARes.body.data.task.id as string;

    const taskBRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks`)
      .send({
        listId: sourceListBId,
        title: "Deploy Production API",
        statusId: stTodoId,
      })
      .expect(201);
    const sourceTaskBId = taskBRes.body.data.task.id as string;

    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTaskBId}/dependencies`
      )
      .send({ dependsOnTaskId: sourceTaskAId })
      .expect(201);

    const subRootRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTaskAId}/subtasks`
      )
      .send({ title: "Draft ER Diagram" })
      .expect(201);
    await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/tasks/${sourceTaskAId}/subtasks`
      )
      .send({
        parentSubtaskId: subRootRes.body.data.subtask.id,
        title: "Normalize Foreign Keys",
      })
      .expect(201);

    // Save Space as Project Template
    const saveProjRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/projects/from-space/${sourceSpaceId}`
      )
      .send({
        name: "Engineering Delivery Blueprint",
        category: "Engineering",
        visibility: "WORKSPACE",
        includeFolders: true,
        includeLists: true,
        includeTasks: true,
        includeSubtasks: true,
        includeChecklists: true,
        includeDependencies: true,
        includeCustomStatuses: true,
        includeCustomFields: true,
        includeViews: true,
      })
      .expect(201);

    const projTpl = saveProjRes.body.data.template;
    expect(projTpl.spaceConfig.defaultView).toBe("BOARD");
    expect(projTpl.spaceConfig.enabledViews).toEqual(
      expect.arrayContaining(["LIST", "BOARD", "TIMELINE"])
    );
    expect(projTpl.folders).toHaveLength(1);
    expect(projTpl.lists).toHaveLength(2);
    expect(projTpl.tasks).toHaveLength(2);
    expect(projTpl.customStatuses.length).toBeGreaterThanOrEqual(2);
    expect(projTpl.customFields).toHaveLength(1);

    // Apply Project Template to spin up a fresh Space
    const applyProjRes = await ctx.owner.agent
      .post(
        `/api/v1/workspaces/${ctx.workspace.id}/templates/projects/${projTpl.id}/apply`
      )
      .send({
        name: "Mobile Delivery V2",
        isPrivate: true,
        includeFolders: true,
        includeLists: true,
        includeTasks: true,
        includeSubtasks: true,
        includeChecklists: true,
        includeDependencies: true,
        includeCustomStatuses: true,
        includeCustomFields: true,
        includeViews: true,
      })
      .expect(201);

    const appliedData = applyProjRes.body.data;
    expect(appliedData.space.id).not.toBe(sourceSpaceId);
    expect(appliedData.space.name).toBe("Mobile Delivery V2");
    expect(appliedData.space.isPrivate).toBe(true);
    expect(appliedData.space.defaultView).toBe("BOARD");
    expect(appliedData.folders).toHaveLength(1);
    expect(appliedData.lists).toHaveLength(2);
    expect(appliedData.tasksCreatedCount).toBe(2);
    expect(appliedData.subtasksCreatedCount).toBe(2);
    expect(appliedData.dependenciesCreatedCount).toBe(1);

    // Verify new tasks belong ONLY to new Space & dependency edges were remapped to NEW IDs
    const newTasks = await TaskModel.find({
      workspaceId: ctx.workspace.id,
      spaceId: appliedData.space.id,
    })
      .lean()
      .exec();
    expect(newTasks).toHaveLength(2);

    const newTaskA = newTasks.find((t) => t.title === "Design DB Schema")!;
    const newTaskB = newTasks.find((t) => t.title === "Deploy Production API")!;
    expect(newTaskA._id.toString()).not.toBe(sourceTaskAId);
    expect(newTaskB._id.toString()).not.toBe(sourceTaskBId);
    expect(newTaskA.customFieldValues[0].fieldId.toString()).not.toBe(
      sourceFieldId
    );
    expect(newTaskA.customFieldValues[0].value).toBe(8);

    const remappedDeps = await TaskDependencyModel.find({
      workspaceId: ctx.workspace.id,
      taskId: newTaskB._id,
    })
      .lean()
      .exec();
    expect(remappedDeps).toHaveLength(1);
    expect(remappedDeps[0].dependsOnTaskId.toString()).toBe(
      newTaskA._id.toString()
    );

    // Verify nested subtasks inside newTaskA reference new parent inside newTaskA
    const newSubtasks = await SubtaskModel.find({
      workspaceId: ctx.workspace.id,
      taskId: newTaskA._id,
    })
      .lean()
      .exec();
    expect(newSubtasks).toHaveLength(2);
    const parentSub = newSubtasks.find((s) => !s.parentSubtaskId)!;
    const childSub = newSubtasks.find((s) => Boolean(s.parentSubtaskId))!;
    expect(childSub.parentSubtaskId?.toString()).toBe(parentSub._id.toString());
  });

  it("enforces private template isolation, RBAC boundaries (GUEST/MEMBER/MANAGER), and cross-workspace tenant isolation", async () => {
    const ctxA = await createWorkspaceWithOwner({ workspaceName: "Org Alpha" });
    const ctxB = await createWorkspaceWithOwner({ workspaceName: "Org Beta" });

    const memberA = await inviteAndAcceptNewMember({
      ownerAgent: ctxA.owner.agent,
      workspaceId: ctxA.workspace.id,
      role: "MEMBER",
      name: "Alpha Member",
    });
    const guestA = await inviteAndAcceptNewMember({
      ownerAgent: ctxA.owner.agent,
      workspaceId: ctxA.workspace.id,
      role: "GUEST",
      name: "Alpha Guest",
    });
    const managerA = await inviteAndAcceptNewMember({
      ownerAgent: ctxA.owner.agent,
      workspaceId: ctxA.workspace.id,
      role: "MANAGER",
      name: "Alpha Manager",
    });

    // Member creates a PRIVATE task template -> Owner must NOT see or access it
    const privRes = await memberA.agent
      .post(`/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks`)
      .send({
        name: "Member Secret Workflow",
        visibility: "PRIVATE",
        template: { title: "Private Checklist" },
      })
      .expect(201);
    const privateTplId = privRes.body.data.template.id as string;

    const ownerListRes = await ctxA.owner.agent
      .get(`/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks`)
      .expect(200);
    expect(
      ownerListRes.body.data.some(
        (t: { id: string }) => t.id === privateTplId
      )
    ).toBe(false);

    await ctxA.owner.agent
      .get(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks/${privateTplId}`
      )
      .expect(403);
    await ctxA.owner.agent
      .delete(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks/${privateTplId}`
      )
      .expect(403);

    // Owner creates shared task template & shared project template
    const sharedTaskRes = await ctxA.owner.agent
      .post(`/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks`)
      .send({
        name: "Shared Bug Template",
        visibility: "WORKSPACE",
        template: {
          title: "Investigate Bug",
          assigneeIds: [memberA.user.id],
        },
      })
      .expect(201);
    const sharedTaskId = sharedTaskRes.body.data.template.id as string;

    const sharedProjRes = await ctxA.owner.agent
      .post(`/api/v1/workspaces/${ctxA.workspace.id}/templates/projects`)
      .send({
        name: "Shared Project Blueprint",
        visibility: "WORKSPACE",
        spaceConfig: { name: "Template Space", defaultView: "LIST" },
        lists: [{ key: "l1", name: "Tasks" }],
      })
      .expect(201);
    const sharedProjId = sharedProjRes.body.data.template.id as string;

    // GUEST cannot create or apply templates
    await guestA.agent
      .post(`/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks`)
      .send({
        name: "Guest Try",
        template: { title: "Denied" },
      })
      .expect(403);
    await guestA.agent
      .post(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks/${sharedTaskId}/apply`
      )
      .send({ listId: ctxA.defaultListId })
      .expect(403);

    // MEMBER cannot edit or delete Owner's shared task template, and cannot create or apply Project Templates (space:create)
    await memberA.agent
      .patch(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks/${sharedTaskId}`
      )
      .send({ name: "Hijack Name" })
      .expect(403);
    await memberA.agent
      .delete(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks/${sharedTaskId}`
      )
      .expect(403);
    await memberA.agent
      .post(`/api/v1/workspaces/${ctxA.workspace.id}/templates/projects`)
      .send({
        name: "Member Space Template",
        spaceConfig: { name: "No Perms" },
      })
      .expect(403);
    await memberA.agent
      .post(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/projects/${sharedProjId}/apply`
      )
      .send({ name: "Bypass Space Create" })
      .expect(403);

    // MANAGER CAN create & apply Project Templates (space:create + list:create)
    const mgrApplyRes = await managerA.agent
      .post(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/projects/${sharedProjId}/apply`
      )
      .send({ name: "Manager Space" })
      .expect(201);
    expect(mgrApplyRes.body.data.space.name).toBe("Manager Space");

    // Cross-workspace isolation: Org Beta owner cannot read/apply Org Alpha templates
    await ctxB.owner.agent
      .get(
        `/api/v1/workspaces/${ctxA.workspace.id}/templates/tasks/${sharedTaskId}`
      )
      .expect(403);
    await ctxB.owner.agent
      .get(
        `/api/v1/workspaces/${ctxB.workspace.id}/templates/tasks/${sharedTaskId}`
      )
      .expect(404);
    await ctxB.owner.agent
      .post(
        `/api/v1/workspaces/${ctxB.workspace.id}/templates/projects/${sharedProjId}/apply`
      )
      .send({ name: "Cross Tenant" })
      .expect(404);
  });

  it("validates cyclic hierarchies / invalid references and rolls back the entire transaction if project template application fails mid-flight", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Templates Rollback Org",
    });

    // Reject cyclic subtask template
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/templates/tasks`)
      .send({
        name: "Invalid Cyclic Subtasks",
        template: {
          title: "Bad Task",
          subtasks: [
            { key: "s1", parentKey: "s2", title: "Sub 1" },
            { key: "s2", parentKey: "s1", title: "Sub 2" },
          ],
        },
      })
      .expect(400);

    // Reject cyclic dependency graph inside Project Template
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/templates/projects`)
      .send({
        name: "Cyclic Project",
        spaceConfig: { name: "Cycle Space" },
        lists: [{ key: "l1", name: "Main List" }],
        tasks: [
          {
            key: "t1",
            listKey: "l1",
            title: "Task 1",
            dependsOnTaskKeys: ["t2"],
          },
          {
            key: "t2",
            listKey: "l1",
            title: "Task 2",
            dependsOnTaskKeys: ["t1"],
          },
        ],
      })
      .expect(400);

    // Create valid Project Template, then induce a mid-transaction failure on task creation
    const validRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/templates/projects`)
      .send({
        name: "Transactional Rollback Blueprint",
        spaceConfig: { name: "Should Not Persist Space" },
        customStatuses: [
          {
            key: "st1",
            name: "Blueprint Todo",
            color: "#3B82F6",
            category: "NOT_STARTED",
          },
        ],
        customFields: [
          { key: "cf1", name: "Blueprint Field", type: "TEXT" },
        ],
        folders: [{ key: "f1", name: "Blueprint Folder" }],
        lists: [
          { key: "l1", folderKey: "f1", name: "Blueprint List", statusKeys: ["st1"] },
        ],
        tasks: [{ key: "t1", listKey: "l1", title: "Blueprint Task", statusKey: "st1" }],
      })
      .expect(201);
    const tplId = validRes.body.data.template.id as string;

    const spacesBefore = await SpaceModel.countDocuments({
      workspaceId: ctx.workspace.id,
    }).exec();
    const foldersBefore = await FolderModel.countDocuments({
      workspaceId: ctx.workspace.id,
    }).exec();
    const listsBefore = await ListModel.countDocuments({
      workspaceId: ctx.workspace.id,
    }).exec();
    const statusesBefore = await CustomStatusModel.countDocuments({
      workspaceId: ctx.workspace.id,
    }).exec();
    const fieldsBefore = await CustomFieldModel.countDocuments({
      workspaceId: ctx.workspace.id,
    }).exec();

    const spy = vi
      .spyOn(taskRepository, "create")
      .mockRejectedValueOnce(new Error("Simulated DB failure mid-apply"));

    try {
      await ctx.owner.agent
        .post(
          `/api/v1/workspaces/${ctx.workspace.id}/templates/projects/${tplId}/apply`
        )
        .send({ name: "Should Not Persist Space" })
        .expect(500);
    } finally {
      spy.mockRestore();
    }

    // Verify full MongoDB transaction rollback: ZERO partial documents left behind!
    expect(
      await SpaceModel.countDocuments({ workspaceId: ctx.workspace.id }).exec()
    ).toBe(spacesBefore);
    expect(
      await FolderModel.countDocuments({ workspaceId: ctx.workspace.id }).exec()
    ).toBe(foldersBefore);
    expect(
      await ListModel.countDocuments({ workspaceId: ctx.workspace.id }).exec()
    ).toBe(listsBefore);
    expect(
      await CustomStatusModel.countDocuments({
        workspaceId: ctx.workspace.id,
      }).exec()
    ).toBe(statusesBefore);
    expect(
      await CustomFieldModel.countDocuments({
        workspaceId: ctx.workspace.id,
      }).exec()
    ).toBe(fieldsBefore);
    expect(
      await TaskModel.countDocuments({ workspaceId: ctx.workspace.id }).exec()
    ).toBe(0);
    const tplAfterFail = await ProjectTemplateModel.findById(tplId).lean().exec();
    expect(tplAfterFail?.usageCount).toBe(0);
  });
});
