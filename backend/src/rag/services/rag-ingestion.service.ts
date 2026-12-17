import crypto from "node:crypto";
import { CommentModel } from "../../modules/comments/comment.model.js";
import { DocumentCommentModel } from "../../modules/documents/document-comment.model.js";
import { DocumentModel } from "../../modules/documents/document.model.js";
import { GoalModel } from "../../modules/goals/goal.model.js";
import { SpaceModel } from "../../modules/spaces/space.model.js";
import { SubtaskModel } from "../../modules/subtasks/subtask.model.js";
import { TaskModel } from "../../modules/tasks/task.model.js";
import { WorkspaceModel } from "../../modules/workspaces/workspace.model.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import { ragVectorRepository } from "../repositories/rag-vector.repository.js";
import { embeddingService } from "./embedding.service.js";
import {
  RAG_SOURCE_TYPES,
  type RagIngestionSummary,
  type RagSourceType,
  type RagVectorRecordInput,
  type RagVisibility,
} from "../types/rag.types.js";
import { splitTextIntoChunks } from "../utils/chunker.util.js";
import {
  cleanTextForRag,
  computeContentHash,
} from "../utils/text-cleaner.util.js";

interface ExtractedSourceItem {
  workspaceId: string;
  sourceType: RagSourceType;
  sourceId: string;
  parentSourceId?: string | null;
  spaceId?: string | null;
  visibility: RagVisibility;
  title: string;
  contextHeader: string;
  plainText: string;
  sourceCreatedAt?: Date;
  sourceUpdatedAt: Date;
}

export interface RebuildProgressEvent {
  stage: string;
  message: string;
  workspaceId?: string;
  processedRecords?: number;
}

export interface RebuildOptions {
  workspaceIds?: readonly string[];
  onProgress?: (event: RebuildProgressEvent) => void;
  maxBodyChars?: number;
  overlapChars?: number;
}

function createEmptyStats(): RagIngestionSummary["bySourceType"] {
  const stats = {} as RagIngestionSummary["bySourceType"];
  for (const type of RAG_SOURCE_TYPES) {
    stats[type] = { records: 0, chunks: 0, skipped: 0, failed: 0 };
  }
  return stats;
}

/**
 * Orchestrates full rebuild and incremental synchronization of PulseFlow
 * knowledge sources into MongoDB Atlas (`ai_knowledge_chunks`) using Gemini embeddings.
 *
 * Strictly excludes:
 * - Archived workspaces, spaces, tasks, docs, and goals
 * - Private 1:1 chats (`ChatRoom` / `ChatMessage`)
 * - Public form submissions (`FormSubmission`) & PII
 * - Historical document snapshots (`DocumentVersion`)
 * - User credentials, tokens, and invitations
 */
export class RagIngestionService {
  async rebuildAllWorkspaces(
    options: RebuildOptions = {}
  ): Promise<RagIngestionSummary> {
    const startedAt = Date.now();
    const runId = crypto.randomUUID();
    const stagingCollection =
      ragVectorRepository.buildStagingCollectionName(runId);
    const stats = createEmptyStats();

    let totalSourceRecords = 0;
    let eligibleRecords = 0;
    let skippedRecords = 0;
    let failedRecords = 0;
    let totalChunksGenerated = 0;
    let totalEmbeddingsGenerated = 0;

    options.onProgress?.({
      stage: "init",
      message: `Initialized full RAG rebuild run ${runId} (staging: ${stagingCollection}).`,
    });

    const workspaceFilter: Record<string, unknown> = {
      isArchived: { $ne: true },
    };
    if (options.workspaceIds && options.workspaceIds.length > 0) {
      workspaceFilter._id = { $in: [...options.workspaceIds] };
    }

    const workspaces = await WorkspaceModel.find(workspaceFilter)
      .select({ _id: 1, name: 1 })
      .lean()
      .exec();

    try {
      await ragVectorRepository.ensureIndexes(stagingCollection);

      for (const workspace of workspaces) {
        const workspaceId = workspace._id.toString();
        options.onProgress?.({
          stage: "workspace",
          workspaceId,
          message: `Scanning workspace '${workspace.name}' (${workspaceId})...`,
        });

        const extracted = await this.collectWorkspaceSources(workspaceId, {
          onCounted: (counts) => {
            totalSourceRecords += counts.rawScanned;
            skippedRecords += counts.skippedArchivedOrOrphaned;
          },
        });

        eligibleRecords += extracted.length;

        // Prepare candidate chunks for each extracted source item.
        const itemChunkGroups: Array<{
          item: ExtractedSourceItem;
          chunks: Array<{ index: number; content: string; contentHash: string }>;
        }> = [];

        for (const item of extracted) {
          const split = splitTextIntoChunks(item.plainText, {
            contextHeader: item.contextHeader,
            maxChars: options.maxBodyChars,
            overlapChars: options.overlapChars,
          });

          if (split.length === 0) {
            skippedRecords += 1;
            stats[item.sourceType].skipped += 1;
            continue;
          }

          stats[item.sourceType].records += 1;
          itemChunkGroups.push({
            item,
            chunks: split.map((chunk) => ({
              index: chunk.index,
              content: chunk.content,
              contentHash: computeContentHash(item.title, chunk.content),
            })),
          });
        }

        // Embed & insert in bounded batches per workspace to isolate partial errors safely.
        const CHUNK_BATCH_SIZE = 25;
        const flatChunks = itemChunkGroups.flatMap((group) =>
          group.chunks.map((chunk) => ({ item: group.item, chunk }))
        );

        const modelName = embeddingService.getConfiguredModel();
        const ingestedAtIso = new Date().toISOString();

        for (let i = 0; i < flatChunks.length; i += CHUNK_BATCH_SIZE) {
          const slice = flatChunks.slice(i, i + CHUNK_BATCH_SIZE);
          try {
            const vectors = await embeddingService.embedBatch(
              slice.map((entry) => entry.chunk.content),
              { taskType: "RETRIEVAL_DOCUMENT" }
            );
            totalEmbeddingsGenerated += vectors.length;

            const records: RagVectorRecordInput[] = slice.map((entry, idx) => ({
              workspaceId: entry.item.workspaceId,
              sourceType: entry.item.sourceType,
              sourceId: entry.item.sourceId,
              parentSourceId: entry.item.parentSourceId ?? null,
              spaceId: entry.item.spaceId ?? null,
              visibility: entry.item.visibility,
              isArchived: false,
              chunkIndex: entry.chunk.index,
              title: entry.item.title,
              content: entry.chunk.content,
              contentHash: entry.chunk.contentHash,
              embedding: vectors[idx],
              embeddingModel: modelName,
              ingestionRunId: runId,
              sourceCreatedAt: entry.item.sourceCreatedAt?.toISOString(),
              sourceUpdatedAt: entry.item.sourceUpdatedAt.toISOString(),
              ingestedAt: ingestedAtIso,
            }));

            await ragVectorRepository.insertMany(records, stagingCollection);
            totalChunksGenerated += records.length;

            for (const entry of slice) {
              stats[entry.item.sourceType].chunks += 1;
            }
          } catch (batchErr) {
            // Isolate faulty entries by falling back to item-by-item embedding inside this batch.
            for (const entry of slice) {
              try {
                const [vec] = await embeddingService.embedBatch(
                  [entry.chunk.content],
                  { taskType: "RETRIEVAL_DOCUMENT" }
                );
                totalEmbeddingsGenerated += 1;
                await ragVectorRepository.insertMany(
                  [
                    {
                      workspaceId: entry.item.workspaceId,
                      sourceType: entry.item.sourceType,
                      sourceId: entry.item.sourceId,
                      parentSourceId: entry.item.parentSourceId ?? null,
                      spaceId: entry.item.spaceId ?? null,
                      visibility: entry.item.visibility,
                      isArchived: false,
                      chunkIndex: entry.chunk.index,
                      title: entry.item.title,
                      content: entry.chunk.content,
                      contentHash: entry.chunk.contentHash,
                      embedding: vec,
                      embeddingModel: modelName,
                      ingestionRunId: runId,
                      sourceCreatedAt: entry.item.sourceCreatedAt?.toISOString(),
                      sourceUpdatedAt: entry.item.sourceUpdatedAt.toISOString(),
                      ingestedAt: ingestedAtIso,
                    },
                  ],
                  stagingCollection
                );
                totalChunksGenerated += 1;
                stats[entry.item.sourceType].chunks += 1;
              } catch {
                failedRecords += 1;
                stats[entry.item.sourceType].failed += 1;
              }
            }
            if (batchErr instanceof AppError && batchErr.statusCode === 503) {
              throw batchErr;
            }
          }

          options.onProgress?.({
            stage: "embedding",
            workspaceId,
            processedRecords: Math.min(i + CHUNK_BATCH_SIZE, flatChunks.length),
            message: `Workspace ${workspaceId}: embedded ${Math.min(i + CHUNK_BATCH_SIZE, flatChunks.length)}/${flatChunks.length} chunk(s).`,
          });
        }
      }

      if (eligibleRecords > 0 && totalChunksGenerated === 0 && failedRecords > 0) {
        throw new AppError(
          "RAG full rebuild aborted: zero chunks succeeded while record embeddings failed. Existing live index preserved.",
          502,
          ErrorCode.INTERNAL_ERROR
        );
      }

      options.onProgress?.({
        stage: "swap",
        message: `Promoting validated staging collection '${stagingCollection}' to live '${ragVectorRepository.getCollectionName()}'...`,
      });

      await ragVectorRepository.promoteStagingCollection(
        stagingCollection,
        runId
      );

      return {
        runId,
        collectionName: ragVectorRepository.getCollectionName(),
        totalSourceRecords,
        eligibleRecords,
        skippedRecords,
        failedRecords,
        totalChunksGenerated,
        totalEmbeddingsGenerated,
        durationMs: Date.now() - startedAt,
        bySourceType: stats,
      };
    } finally {
      await ragVectorRepository
        .dropStagingCollection(stagingCollection)
        .catch(() => undefined);
    }
  }

  /**
   * Future incremental synchronization helper: indexes or replaces chunks for a single entity
   * and immediately purges if the entity is deleted or archived.
   */
  async syncSourceItem(item: ExtractedSourceItem | null, fallbackDelete?: {
    workspaceId: string;
    sourceType: RagSourceType;
    sourceId: string;
  }): Promise<void> {
    if (!item) {
      if (fallbackDelete) {
        await this.purgeSource(
          fallbackDelete.workspaceId,
          fallbackDelete.sourceType,
          fallbackDelete.sourceId
        );
      }
      return;
    }

    const split = splitTextIntoChunks(item.plainText, {
      contextHeader: item.contextHeader,
    });
    if (split.length === 0) {
      await this.purgeSource(item.workspaceId, item.sourceType, item.sourceId);
      return;
    }

    const vectors = await embeddingService.embedBatch(
      split.map((s) => s.content),
      { taskType: "RETRIEVAL_DOCUMENT" }
    );
    const modelName = embeddingService.getConfiguredModel();
    const nowIso = new Date().toISOString();

    const records: RagVectorRecordInput[] = split.map((chunk, idx) => ({
      workspaceId: item.workspaceId,
      sourceType: item.sourceType,
      sourceId: item.sourceId,
      parentSourceId: item.parentSourceId ?? null,
      spaceId: item.spaceId ?? null,
      visibility: item.visibility,
      isArchived: false,
      chunkIndex: chunk.index,
      title: item.title,
      content: chunk.content,
      contentHash: computeContentHash(item.title, chunk.content),
      embedding: vectors[idx],
      embeddingModel: modelName,
      sourceCreatedAt: item.sourceCreatedAt?.toISOString(),
      sourceUpdatedAt: item.sourceUpdatedAt.toISOString(),
      ingestedAt: nowIso,
    }));

    await ragVectorRepository.upsertSourceChunks(
      item.workspaceId,
      item.sourceType,
      item.sourceId,
      records
    );
  }

  async purgeSource(
    workspaceId: string,
    sourceType: RagSourceType,
    sourceId: string
  ): Promise<void> {
    await ragVectorRepository.deleteBySource(workspaceId, sourceType, sourceId);
    if (sourceType === "TASK" || sourceType === "DOCUMENT") {
      await ragVectorRepository.deleteByParentSource(workspaceId, sourceId);
    }
  }

  async purgeWorkspace(workspaceId: string): Promise<void> {
    await ragVectorRepository.deleteByWorkspace(workspaceId);
  }

  private async collectWorkspaceSources(
    workspaceId: string,
    hooks: {
      onCounted: (counts: {
        rawScanned: number;
        skippedArchivedOrOrphaned: number;
      }) => void;
    }
  ): Promise<ExtractedSourceItem[]> {
    const [spaces, docs, docComments, tasks, subtasks, taskComments, goals] =
      await Promise.all([
        SpaceModel.find({ workspaceId }).lean().exec(),
        DocumentModel.find({ workspaceId }).lean().exec(),
        DocumentCommentModel.find({ workspaceId }).lean().exec(),
        TaskModel.find({ workspaceId }).lean().exec(),
        SubtaskModel.find({ workspaceId }).lean().exec(),
        CommentModel.find({ workspaceId }).lean().exec(),
        GoalModel.find({ workspaceId }).lean().exec(),
      ]);

    const rawScanned =
      spaces.length +
      docs.length +
      docComments.length +
      tasks.length +
      taskComments.length +
      goals.length;

    let skipped = 0;
    const results: ExtractedSourceItem[] = [];

    const activeSpaceMap = new Map<string, (typeof spaces)[number]>();
    for (const space of spaces) {
      if (space.isArchived) {
        skipped += 1;
        continue;
      }
      const spaceId = space._id.toString();
      activeSpaceMap.set(spaceId, space);

      const spaceText = cleanTextForRag(
        `${space.name}\n${space.description ?? ""}`
      );
      if (spaceText) {
        results.push({
          workspaceId,
          sourceType: "SPACE",
          sourceId: spaceId,
          spaceId,
          visibility: space.isPrivate ? "PRIVATE" : "WORKSPACE",
          title: space.name,
          contextHeader: `[Space] ${space.name}`,
          plainText: spaceText,
          sourceCreatedAt: space.createdAt,
          sourceUpdatedAt: space.updatedAt,
        });
      }
    }

    // Group active subtasks by parent taskId so tasks embed full work breakdown context.
    const subtasksByTaskId = new Map<string, Array<(typeof subtasks)[number]>>();
    for (const sub of subtasks) {
      const tId = sub.taskId.toString();
      const arr = subtasksByTaskId.get(tId) ?? [];
      arr.push(sub);
      subtasksByTaskId.set(tId, arr);
    }

    const activeDocMap = new Map<
      string,
      { spaceId: string | null; visibility: RagVisibility; title: string }
    >();

    for (const doc of docs) {
      const docSpaceId = doc.spaceId ? doc.spaceId.toString() : null;
      if (doc.isArchived || (docSpaceId && !activeSpaceMap.has(docSpaceId))) {
        skipped += 1;
        continue;
      }

      const docId = doc._id.toString();
      const docVisibility: RagVisibility =
        doc.visibility === "PRIVATE" ? "PRIVATE" : "WORKSPACE";
      activeDocMap.set(docId, {
        spaceId: docSpaceId,
        visibility: docVisibility,
        title: doc.title,
      });

      const bodyParts = [
        doc.title,
        doc.excerpt ? `Summary: ${cleanTextForRag(doc.excerpt)}` : "",
        doc.tags?.length ? `Tags: ${doc.tags.join(", ")}` : "",
        cleanTextForRag(doc.content ?? ""),
      ].filter(Boolean);

      const combined = bodyParts.join("\n\n");
      if (!combined.trim()) {
        skipped += 1;
        continue;
      }

      results.push({
        workspaceId,
        sourceType: "DOCUMENT",
        sourceId: docId,
        spaceId: docSpaceId,
        visibility: docVisibility,
        title: doc.title,
        contextHeader: `[Document] ${doc.title}`,
        plainText: combined,
        sourceCreatedAt: doc.createdAt,
        sourceUpdatedAt: doc.updatedAt,
      });
    }

    for (const dc of docComments) {
      const parentDoc = activeDocMap.get(dc.docId.toString());
      if (!parentDoc) {
        skipped += 1;
        continue;
      }
      const text = cleanTextForRag(
        `${dc.quote ? `Quoted: "${dc.quote}"\n` : ""}${dc.body}`
      );
      if (!text) {
        skipped += 1;
        continue;
      }
      results.push({
        workspaceId,
        sourceType: "DOC_COMMENT",
        sourceId: dc._id.toString(),
        parentSourceId: dc.docId.toString(),
        spaceId: parentDoc.spaceId,
        visibility: parentDoc.visibility,
        title: `Comment on ${parentDoc.title}`,
        contextHeader: `[Document Comment on "${parentDoc.title}"]`,
        plainText: text,
        sourceCreatedAt: dc.createdAt,
        sourceUpdatedAt: dc.updatedAt,
      });
    }

    const activeTaskMap = new Map<
      string,
      { spaceId: string; visibility: RagVisibility; title: string; key: string }
    >();

    for (const task of tasks) {
      const taskSpaceId = task.spaceId.toString();
      const parentSpace = activeSpaceMap.get(taskSpaceId);
      if (task.isArchived || !parentSpace) {
        skipped += 1;
        continue;
      }

      const taskId = task._id.toString();
      const visibility: RagVisibility = parentSpace.isPrivate
        ? "PRIVATE"
        : "WORKSPACE";
      activeTaskMap.set(taskId, {
        spaceId: taskSpaceId,
        visibility,
        title: task.title,
        key: task.key,
      });

      const taskSubtasks = subtasksByTaskId.get(taskId) ?? [];
      const checklistLines = (task.checklists ?? []).map(
        (c) => `- [${c.completed ? "x" : " "}] ${c.title}`
      );
      const subtaskLines = taskSubtasks.map(
        (s) => `- Subtask (${s.completed ? "done" : "open"}): ${s.title}`
      );

      const parts = [
        `${task.key}: ${task.title}`,
        `Priority: ${task.priority}`,
        task.tags?.length ? `Tags: ${task.tags.join(", ")}` : "",
        cleanTextForRag(task.description ?? ""),
        checklistLines.length ? `Checklists:\n${checklistLines.join("\n")}` : "",
        subtaskLines.length ? `Subtasks:\n${subtaskLines.join("\n")}` : "",
      ].filter(Boolean);

      results.push({
        workspaceId,
        sourceType: "TASK",
        sourceId: taskId,
        spaceId: taskSpaceId,
        visibility,
        title: `${task.key} ${task.title}`,
        contextHeader: `[Task ${task.key}] ${task.title}`,
        plainText: parts.join("\n\n"),
        sourceCreatedAt: task.createdAt,
        sourceUpdatedAt: task.updatedAt,
      });
    }

    for (const tc of taskComments) {
      const parentTask = activeTaskMap.get(tc.taskId.toString());
      if (!parentTask) {
        skipped += 1;
        continue;
      }
      const bodyText = cleanTextForRag(tc.body);
      if (!bodyText) {
        skipped += 1;
        continue;
      }
      results.push({
        workspaceId,
        sourceType: "TASK_COMMENT",
        sourceId: tc._id.toString(),
        parentSourceId: tc.taskId.toString(),
        spaceId: parentTask.spaceId,
        visibility: parentTask.visibility,
        title: `Comment on ${parentTask.key} ${parentTask.title}`,
        contextHeader: `[Comment on Task ${parentTask.key}: ${parentTask.title}]`,
        plainText: bodyText,
        sourceCreatedAt: tc.createdAt,
        sourceUpdatedAt: tc.updatedAt,
      });
    }

    for (const goal of goals) {
      const goalSpaceId = goal.spaceId ? goal.spaceId.toString() : null;
      if (goal.isArchived || (goalSpaceId && !activeSpaceMap.has(goalSpaceId))) {
        skipped += 1;
        continue;
      }

      const goalVisibility: RagVisibility =
        goal.visibility === "PRIVATE"
          ? "PRIVATE"
          : goal.visibility === "TEAM"
            ? "TEAM"
            : "WORKSPACE";

      const krLines = (goal.keyResults ?? []).map(
        (kr) =>
          `- Key Result: ${kr.title} (${kr.currentValue}/${kr.targetValue} ${kr.unit || kr.targetType})`
      );

      const parts = [
        `${goal.title} (${goal.status}, ${goal.progressPercent}% progress)`,
        cleanTextForRag(goal.description ?? ""),
        krLines.length ? `Key Results:\n${krLines.join("\n")}` : "",
      ].filter(Boolean);

      results.push({
        workspaceId,
        sourceType: "GOAL",
        sourceId: goal._id.toString(),
        spaceId: goalSpaceId,
        visibility: goalVisibility,
        title: goal.title,
        contextHeader: `[Goal] ${goal.title}`,
        plainText: parts.join("\n\n"),
        sourceCreatedAt: goal.createdAt,
        sourceUpdatedAt: goal.updatedAt,
      });
    }

    hooks.onCounted({ rawScanned, skippedArchivedOrOrphaned: skipped });
    return results;
  }
}

export const ragIngestionService = new RagIngestionService();
