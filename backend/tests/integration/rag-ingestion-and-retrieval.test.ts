import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomStatusModel } from "../../src/modules/custom-statuses/custom-status.model.js";
import { DocumentModel } from "../../src/modules/documents/document.model.js";
import { TaskDependencyModel } from "../../src/modules/tasks/task-dependency.model.js";
import { TaskModel } from "../../src/modules/tasks/task.model.js";
import { ragVectorRepository } from "../../src/rag/repositories/rag-vector.repository.js";
import { RagChunkModel } from "../../src/rag/schemas/rag-chunk.schema.js";
import { ragIngestionService } from "../../src/rag/services/rag-ingestion.service.js";
import { SYSTEM_PRODUCT_DOC_WORKSPACE_ID } from "../../src/rag/types/rag.types.js";
import {
  createTaskViaApi,
  createWorkspaceWithOwner,
  inviteAndAcceptNewMember,
} from "../helpers/factories.js";
import { mockGeminiApi } from "../helpers/mock-gemini.js";

describe("RAG Ingestion Pipeline, Staging Rebuild & Structured Queries Integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ingests eligible non-archived records, skips empty/archived items, prevents duplicates, and cleans stale chunks on rebuild", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Atlas Knowledge Workspace",
    });

    mockGeminiApi({
      generateAnswerText: (prompt) =>
        `Verified Summary:\n${prompt.slice(0, 400)}`,
    });

    // Active Document
    const docRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Deployment Runbook",
        content:
          "<p>MongoDB Atlas deployment requires vectorSearch index configuration with cosine similarity.</p>",
        visibility: "WORKSPACE",
      })
      .expect(201);
    const activeDocId = docRes.body.data.id as string;

    // Archived Document (must be skipped)
    const archivedDocRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Deprecated Secret Legacy Doc",
        content: "<p>This archived doc should never enter ai_knowledge_chunks.</p>",
        visibility: "WORKSPACE",
      })
      .expect(201);
    await DocumentModel.updateOne(
      { _id: archivedDocRes.body.data.id },
      { $set: { isArchived: true } }
    );

    // Active Task + Comment + Goal
    const task = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Configure Atlas Vector Index",
      description: "Verify 768 dimensions match gemini-embedding-001.",
      priority: "URGENT",
      assigneeIds: [ctx.owner.user.id],
      dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    });

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/tasks/${task.id}/comments`)
      .send({ body: "Deployment checklist verified for Atlas cluster." })
      .expect(201);

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/goals`)
      .send({
        title: "Launch PulseFlow AI Q4",
        description: "Roll out grounded Gemini RAG chatbot cleanly.",
        dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .expect(201);

    // 1. Run full rebuild ingestion
    const summary1 = await ragIngestionService.rebuildAllWorkspaces();
    expect(summary1.collectionName).toBe("ai_knowledge_chunks");
    expect(ragVectorRepository.getCollectionName()).toBe("ai_knowledge_chunks");
    expect(RagChunkModel.collection.name).toBe("ai_knowledge_chunks");
    expect(ragVectorRepository.getStagingCollectionPrefix()).toBe(
      "ai_knowledge_chunks_staging_"
    );
    expect(summary1.failedRecords).toBe(0);
    expect(summary1.totalChunksGenerated).toBeGreaterThanOrEqual(5);
    expect(summary1.bySourceType.DOCUMENT.records).toBe(1);
    expect(summary1.bySourceType.TASK.records).toBe(1);
    expect(summary1.bySourceType.TASK_COMMENT.records).toBe(1);
    expect(summary1.bySourceType.GOAL.records).toBe(1);

    // Ensure no second permanent collection or leftover staging collections exist
    const dbCollections = (
      await mongoose.connection.db!.listCollections().toArray()
    ).map((c) => c.name);
    expect(dbCollections).toContain("ai_knowledge_chunks");
    expect(dbCollections).not.toContain("rag_chunks");
    expect(
      dbCollections.some((name) => name.startsWith("ai_knowledge_chunks_staging_"))
    ).toBe(false);

    const storedDocChunks = await ragVectorRepository.findBySource(
      ctx.workspace.id,
      "DOCUMENT",
      activeDocId
    );
    expect(storedDocChunks.length).toBeGreaterThan(0);

    const archivedDocChunks = await ragVectorRepository.findBySource(
      ctx.workspace.id,
      "DOCUMENT",
      archivedDocRes.body.data.id as string
    );
    expect(archivedDocChunks).toHaveLength(0);

    // 2. Duplicate prevention when re-running rebuild
    const countBefore = await ragVectorRepository.countDocuments(ctx.workspace.id);
    await ragIngestionService.rebuildAllWorkspaces();
    const countAfter = await ragVectorRepository.countDocuments(ctx.workspace.id);
    expect(countAfter).toBe(countBefore);

    // 3. Delete/archive task and run full rebuild — deleted task chunks must disappear
    await TaskModel.updateOne({ _id: task.id }, { $set: { isArchived: true } });
    await ragIngestionService.rebuildAllWorkspaces();

    const deletedTaskChunks = await ragVectorRepository.findBySource(
      ctx.workspace.id,
      "TASK",
      task.id
    );
    expect(deletedTaskChunks).toHaveLength(0);

    // Source collections remain intact
    const dbTask = await TaskModel.findById(task.id).exec();
    expect(dbTask).not.toBeNull();
  });

  it("preserves existing live ai_knowledge_chunks if a full rebuild fails fatally during staging", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Safe Rebuild Workspace",
    });

    mockGeminiApi();
    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Critical Handbook",
        content: "<p>Deployment runbook stays available.</p>",
      })
      .expect(201);

    await ragIngestionService.rebuildAllWorkspaces();
    const initialCount = await ragVectorRepository.countDocuments(ctx.workspace.id);
    expect(initialCount).toBeGreaterThan(0);

    // Now force Gemini embedding failure during rebuild
    mockGeminiApi({ alwaysFailEmbedStatus: 500 });
    await expect(ragIngestionService.rebuildAllWorkspaces()).rejects.toThrow(
      /aborted/i
    );

    const preservedCount = await ragVectorRepository.countDocuments(ctx.workspace.id);
    expect(preservedCount).toBe(initialCount);
  });

  it("isolates partial ingestion failures without aborting valid chunks", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Partial Isolation Workspace",
    });

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Healthy Engineering Spec",
        content: "<p>Standard operational specification document.</p>",
      })
      .expect(201);

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Broken External Payload",
        content: "<p>POISON_CHUNK fails upstream embedding.</p>",
      })
      .expect(201);

    mockGeminiApi({ failOnTextMatch: /POISON_CHUNK/ });
    const summary = await ragIngestionService.rebuildAllWorkspaces();

    expect(summary.failedRecords).toBe(1);
    expect(summary.totalChunksGenerated).toBeGreaterThanOrEqual(2);
  });

  it("routes structured task counts & overdue questions directly to authorized MongoDB queries and semantic questions to Atlas vector retrieval", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Hybrid Query Workspace",
    });
    const member = await inviteAndAcceptNewMember({
      ownerAgent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      role: "MEMBER",
      name: "Alex Dev",
    });

    await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Fix Payment Webhook",
      priority: "URGENT",
      assigneeIds: [member.user.id],
      dueDate: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
    });

    await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/documents`)
      .send({
        title: "Atlas Vector Guide",
        content:
          "<p>Project templates preserve nested subtasks, custom statuses, and dependency mappings automatically.</p>",
      })
      .expect(201);

    mockGeminiApi({
      generateAnswerText: (prompt) => prompt,
    });

    await ragIngestionService.rebuildAllWorkspaces();

    // Structured question by assigned member
    const structuredRes = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/ai/chat`)
      .send({ message: "Show my pending tasks and how many are overdue" })
      .expect(200);

    expect(structuredRes.body.data.mode).toBe("STRUCTURED");
    expect(structuredRes.body.data.answer).toContain("Fix Payment Webhook");
    expect(structuredRes.body.data.answer).toContain("Pending/Open: 1, Overdue: 1");

    // Semantic RAG question
    const semanticRes = await member.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/ai/chat`)
      .send({ message: "Explain how project templates preserve dependencies" })
      .expect(200);

    expect(semanticRes.body.data.mode).toBe("RAG");
    expect(semanticRes.body.data.answer).toContain("Atlas Vector Guide");
    expect(semanticRes.body.data.citations.length).toBeGreaterThan(0);
  });

  it("supports content-hash incremental PUBLIC_PRODUCT doc sync (skip unchanged, update modified, purge removed)", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "pf-docs-sync-"));
    try {
      const docsDir = path.join(tmpRoot, "backend", "PROJECT_DOCS");
      await fs.mkdir(docsDir, { recursive: true });
      await fs.writeFile(
        path.join(docsDir, "FEATURES.md"),
        "# PulseFlow Features\n\nKanban and Calendar views are available.",
        "utf8"
      );
      await fs.writeFile(
        path.join(docsDir, "PROJECT_OVERVIEW.md"),
        "# Overview\n\nPulseFlow organizes work into Spaces and Lists.",
        "utf8"
      );
      await fs.writeFile(
        path.join(docsDir, "DATABASE_DESIGN.md"),
        "# Secret Schema\n\nShould remain INTERNAL_ENGINEERING excluded.",
        "utf8"
      );

      const spy = mockGeminiApi();

      // 1. Initial incremental sync embeds 2 approved docs and excludes DATABASE_DESIGN.md
      const first = await ragIngestionService.syncProductDocsIncremental({
        repoRootOverride: tmpRoot,
      });
      expect(first.docsPublicApproved).toBe(2);
      expect(first.docsUpdated).toBe(2);
      expect(first.docsUnchangedSkipped).toBe(0);
      expect(first.embeddingsGenerated).toBeGreaterThanOrEqual(2);
      const callsAfterFirst = spy.batchEmbedCalls;

      // Verify DATABASE_DESIGN chunks were never stored
      const allProductDocs = await ragVectorRepository.findByWorkspaceAndSourceType(
        SYSTEM_PRODUCT_DOC_WORKSPACE_ID,
        "PRODUCT_DOC"
      );
      expect(
        allProductDocs.some((r) => (r.sourcePath ?? "").includes("DATABASE_DESIGN"))
      ).toBe(false);

      // 2. Re-run with unchanged files -> 0 Gemini embedding calls
      const second = await ragIngestionService.syncProductDocsIncremental({
        repoRootOverride: tmpRoot,
      });
      expect(second.docsUnchangedSkipped).toBe(2);
      expect(second.docsUpdated).toBe(0);
      expect(spy.batchEmbedCalls).toBe(callsAfterFirst);

      // 3. Modify FEATURES.md only -> 1 updated, 1 skipped
      await fs.writeFile(
        path.join(docsDir, "FEATURES.md"),
        "# PulseFlow Features\n\nKanban, Calendar, Timeline, and Recurring Tasks are available.",
        "utf8"
      );
      const third = await ragIngestionService.syncProductDocsIncremental({
        repoRootOverride: tmpRoot,
      });
      expect(third.docsUpdated).toBe(1);
      expect(third.docsUnchangedSkipped).toBe(1);

      // 4. Delete PROJECT_OVERVIEW.md -> removed cleanly
      await fs.rm(path.join(docsDir, "PROJECT_OVERVIEW.md"));
      const fourth = await ragIngestionService.syncProductDocsIncremental({
        repoRootOverride: tmpRoot,
      });
      expect(fourth.docsRemoved).toBe(1);
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it("computes timezone-aware workload summary, blocked dependencies, and excludes completed tasks from overdue counts", async () => {
    const ctx = await createWorkspaceWithOwner({
      workspaceName: "Workload Summary Workspace",
    });

    const statuses = await CustomStatusModel.find({
      workspaceId: ctx.workspace.id,
    })
      .lean()
      .exec();
    const doneStatus = statuses.find((s) => s.category === "DONE");
    const activeStatus = statuses.find((s) => s.category === "ACTIVE");

    const now = new Date();
    const todayIso = `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;
    const pastIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Overdue open task
    const blockerTask = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Fix Schema Migration",
      priority: "URGENT",
      assigneeIds: [ctx.owner.user.id],
      dueDate: pastIso,
    });

    // 2. Due today task blocked by blockerTask
    const dueTodayBlocked = await createTaskViaApi({
      agent: ctx.owner.agent,
      workspaceId: ctx.workspace.id,
      listId: ctx.defaultListId,
      title: "Release API Endpoint",
      priority: "HIGH",
      assigneeIds: [ctx.owner.user.id],
      dueDate: todayIso,
      statusId: activeStatus?._id.toString(),
    });

    await TaskDependencyModel.create({
      workspaceId: ctx.workspace.id,
      taskId: dueTodayBlocked.id,
      dependsOnTaskId: blockerTask.id,
      type: "BLOCKS",
      createdById: ctx.owner.user.id,
    });

    // 3. Past due but DONE (must NOT count toward pending or overdue)
    if (doneStatus) {
      await createTaskViaApi({
        agent: ctx.owner.agent,
        workspaceId: ctx.workspace.id,
        listId: ctx.defaultListId,
        title: "Already Completed Legacy Task",
        priority: "LOW",
        assigneeIds: [ctx.owner.user.id],
        dueDate: pastIso,
        statusId: doneStatus._id.toString(),
      });
    }

    const summaryRes = await ctx.owner.agent
      .get(`/api/v1/workspaces/${ctx.workspace.id}/ai/summary`)
      .expect(200);

    expect(summaryRes.body.data.canViewTasks).toBe(true);
    expect(summaryRes.body.data.dueTodayCount).toBe(1);
    expect(summaryRes.body.data.overdueCount).toBe(1);
    expect(summaryRes.body.data.pendingCount).toBe(2);
    expect(summaryRes.body.data.blockedCount).toBe(1);
    expect(summaryRes.body.data.urgentCount).toBe(2);

    mockGeminiApi({
      generateAnswerText: (prompt) => prompt,
    });

    const blockedQueryRes = await ctx.owner.agent
      .post(`/api/v1/workspaces/${ctx.workspace.id}/ai/chat`)
      .send({ message: "Which of my tasks are blocked right now?" })
      .expect(200);

    expect(blockedQueryRes.body.data.mode).toBe("STRUCTURED");
    expect(blockedQueryRes.body.data.answer).toContain("Blocked by:");
    expect(blockedQueryRes.body.data.answer).toContain("Fix Schema Migration");
    expect(blockedQueryRes.body.data.answer).not.toContain(
      "Already Completed Legacy Task"
    );
  });
});
