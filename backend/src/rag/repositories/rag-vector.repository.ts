import mongoose, { type PipelineStage } from "mongoose";
import { env, isTest } from "../../config/env.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import {
  buildAtlasVectorIndexDefinition,
  DEFAULT_RAG_VECTOR_COLLECTION,
  getRagChunkModel,
  type IRagChunkDocument,
  type RagChunkRecord,
} from "../schemas/rag-chunk.schema.js";
import type {
  AtlasVectorIndexStatus,
  DocClassification,
  RagRetrievedChunk,
  RagSourceType,
  RagVectorRecordInput,
  RagVisibility,
} from "../types/rag.types.js";

export interface VectorSearchParams {
  workspaceId?: string;
  workspaceIds?: readonly string[];
  queryEmbedding: number[];
  limit: number;
  numCandidates?: number;
  allowedSourceTypes: readonly RagSourceType[];
  spaceId?: string;
}

interface VectorSearchAggregateRow {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  sourceType: RagSourceType;
  sourceId: mongoose.Types.ObjectId;
  parentSourceId?: mongoose.Types.ObjectId | null;
  spaceId?: mongoose.Types.ObjectId | null;
  visibility: RagVisibility;
  sourcePath?: string | null;
  featureModule?: string | null;
  docClassification?: DocClassification | null;
  isArchived: boolean;
  chunkIndex: number;
  title: string;
  content: string;
  sourceCreatedAt?: Date | null;
  sourceUpdatedAt: Date;
  ingestedAt?: Date | null;
  score: number;
}

function toRagChunkPersistenceFields(
  input: RagVectorRecordInput
): Omit<RagChunkRecord, keyof mongoose.Document | "_id" | "createdAt" | "updatedAt"> {
  return {
    workspaceId: new mongoose.Types.ObjectId(input.workspaceId),
    sourceType: input.sourceType,
    sourceId: new mongoose.Types.ObjectId(input.sourceId),
    parentSourceId: input.parentSourceId
      ? new mongoose.Types.ObjectId(input.parentSourceId)
      : null,
    spaceId: input.spaceId ? new mongoose.Types.ObjectId(input.spaceId) : null,
    visibility: input.visibility,
    sourcePath: input.sourcePath ?? null,
    featureModule: input.featureModule ?? null,
    docClassification: input.docClassification ?? null,
    isArchived: input.isArchived,
    chunkIndex: input.chunkIndex,
    title: input.title,
    content: input.content,
    contentHash: input.contentHash,
    embedding: input.embedding,
    embeddingModel: input.embeddingModel,
    ingestionRunId: input.ingestionRunId ?? null,
    sourceCreatedAt: input.sourceCreatedAt ? new Date(input.sourceCreatedAt) : null,
    sourceUpdatedAt: new Date(input.sourceUpdatedAt),
    ingestedAt: input.ingestedAt ? new Date(input.ingestedAt) : new Date(),
  };
}

function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const x = a[i];
    const y = b[i];
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function toRetrievedChunk(row: VectorSearchAggregateRow): RagRetrievedChunk {
  return {
    id: row._id.toString(),
    workspaceId: row.workspaceId.toString(),
    sourceType: row.sourceType,
    sourceId: row.sourceId.toString(),
    parentSourceId: row.parentSourceId ? row.parentSourceId.toString() : null,
    spaceId: row.spaceId ? row.spaceId.toString() : null,
    visibility: row.visibility,
    sourcePath: row.sourcePath ?? null,
    featureModule: row.featureModule ?? null,
    docClassification: row.docClassification ?? null,
    isArchived: Boolean(row.isArchived),
    chunkIndex: row.chunkIndex,
    title: row.title,
    content: row.content,
    sourceCreatedAt: row.sourceCreatedAt?.toISOString(),
    sourceUpdatedAt: new Date(row.sourceUpdatedAt).toISOString(),
    ingestedAt: row.ingestedAt ? new Date(row.ingestedAt).toISOString() : undefined,
    score: row.score,
  };
}

/**
 * MongoDB Atlas repository managing the configured RAG vector collection
 * (`ai_knowledge_chunks` by default) and `$vectorSearch` queries.
 * Uses only the primary PulseFlow MongoDB Atlas connection.
 */
export class RagVectorRepository {
  getCollectionName(): string {
    return env.RAG_VECTOR_COLLECTION || DEFAULT_RAG_VECTOR_COLLECTION;
  }

  getStagingCollectionPrefix(): string {
    return `${this.getCollectionName()}_staging_`;
  }

  buildStagingCollectionName(runId: string): string {
    return `${this.getStagingCollectionPrefix()}${Date.now()}_${runId.slice(0, 8)}`;
  }

  async ensureIndexes(collectionName?: string): Promise<void> {
    const model = getRagChunkModel(collectionName);
    await model.createIndexes();
  }

  async insertMany(
    chunks: readonly RagVectorRecordInput[],
    collectionName?: string
  ): Promise<number> {
    if (chunks.length === 0) return 0;
    const model = getRagChunkModel(collectionName);
    const docs = chunks.map(toRagChunkPersistenceFields);

    const BATCH_SIZE = 500;
    let inserted = 0;
    for (let i = 0; i < docs.length; i += BATCH_SIZE) {
      const batch = docs.slice(i, i + BATCH_SIZE);
      const created = await model.insertMany(batch, { ordered: true });
      inserted += created.length;
    }
    return inserted;
  }

  async upsertSourceChunks(
    workspaceId: string,
    sourceType: RagSourceType,
    sourceId: string,
    chunks: readonly RagVectorRecordInput[]
  ): Promise<{ upserted: number; deletedTrailing: number }> {
    const model = getRagChunkModel();
    const workspaceObjId = new mongoose.Types.ObjectId(workspaceId);
    const sourceObjId = new mongoose.Types.ObjectId(sourceId);

    if (chunks.length === 0) {
      const del = await model
        .deleteMany({
          workspaceId: workspaceObjId,
          sourceType,
          sourceId: sourceObjId,
        })
        .exec();
      return { upserted: 0, deletedTrailing: del.deletedCount ?? 0 };
    }

    const bulkOps = chunks.map((chunk) => {
      const doc = toRagChunkPersistenceFields(chunk);
      return {
        updateOne: {
          filter: {
            workspaceId: workspaceObjId,
            sourceType,
            sourceId: sourceObjId,
            chunkIndex: chunk.chunkIndex,
          },
          update: {
            $set: doc,
          },
          upsert: true,
        },
      };
    });

    await model.bulkWrite(bulkOps, { ordered: false });

    const pruneResult = await model
      .deleteMany({
        workspaceId: workspaceObjId,
        sourceType,
        sourceId: sourceObjId,
        chunkIndex: { $gte: chunks.length },
      })
      .exec();

    return {
      upserted: chunks.length,
      deletedTrailing: pruneResult.deletedCount ?? 0,
    };
  }

  async findBySource(
    workspaceId: string,
    sourceType: RagSourceType,
    sourceId: string
  ): Promise<RagChunkRecord[]> {
    return getRagChunkModel()
      .find({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        sourceType,
        sourceId: new mongoose.Types.ObjectId(sourceId),
      })
      .sort({ chunkIndex: 1 })
      .exec();
  }

  async findByWorkspaceAndSourceType(
    workspaceId: string,
    sourceType: RagSourceType
  ): Promise<
    Array<{
      sourceId: string;
      sourcePath: string | null;
      chunkIndex: number;
      contentHash: string;
    }>
  > {
    const rows = await getRagChunkModel()
      .find({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        sourceType,
      })
      .select({ sourceId: 1, sourcePath: 1, chunkIndex: 1, contentHash: 1 })
      .sort({ sourceId: 1, chunkIndex: 1 })
      .lean()
      .exec();

    return rows.map((row) => ({
      sourceId: row.sourceId.toString(),
      sourcePath: row.sourcePath ?? null,
      chunkIndex: row.chunkIndex,
      contentHash: row.contentHash,
    }));
  }

  async deleteByWorkspaceAndSourceIds(
    workspaceId: string,
    sourceType: RagSourceType,
    sourceIds: readonly string[]
  ): Promise<number> {
    if (sourceIds.length === 0) return 0;
    const result = await getRagChunkModel()
      .deleteMany({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        sourceType,
        sourceId: {
          $in: sourceIds.map((id) => new mongoose.Types.ObjectId(id)),
        },
      })
      .exec();
    return result.deletedCount ?? 0;
  }

  async listStagingCollections(): Promise<string[]> {
    const db = mongoose.connection.db;
    if (!db) return [];
    const cols = await db.listCollections().toArray();
    const prefix = this.getStagingCollectionPrefix();
    return cols.map((c) => c.name).filter((name) => name.startsWith(prefix));
  }

  async deleteMany(
    filter: Record<string, unknown>,
    collectionName?: string
  ): Promise<number> {
    const model = getRagChunkModel(collectionName);
    const result = await model.deleteMany(filter).exec();
    return result.deletedCount ?? 0;
  }

  async deleteBySource(
    workspaceId: string,
    sourceType: RagSourceType,
    sourceId: string
  ): Promise<number> {
    const result = await getRagChunkModel()
      .deleteMany({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        sourceType,
        sourceId: new mongoose.Types.ObjectId(sourceId),
      })
      .exec();
    return result.deletedCount ?? 0;
  }

  async deleteByParentSource(
    workspaceId: string,
    parentSourceId: string
  ): Promise<number> {
    const result = await getRagChunkModel()
      .deleteMany({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        parentSourceId: new mongoose.Types.ObjectId(parentSourceId),
      })
      .exec();
    return result.deletedCount ?? 0;
  }

  async deleteByWorkspace(workspaceId: string): Promise<number> {
    const result = await getRagChunkModel()
      .deleteMany({
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
      })
      .exec();
    return result.deletedCount ?? 0;
  }

  async countDocuments(
    workspaceId?: string,
    collectionName?: string
  ): Promise<number> {
    const model = getRagChunkModel(collectionName);
    const filter = workspaceId
      ? { workspaceId: new mongoose.Types.ObjectId(workspaceId) }
      : {};
    return model.countDocuments(filter).exec();
  }

  /**
   * Safe rebuild promotion: reads validated documents from a temporary staging
   * collection, upserts them into the primary RAG collection (`ai_knowledge_chunks`)
   * stamped with `ingestionRunId`, then deletes older generations. This preserves the
   * live collection UUID and keeps the Atlas Vector Search index intact while protecting
   * production from partial or failed builds.
   */
  async promoteStagingCollection(
    stagingCollectionName: string,
    ingestionRunId: string
  ): Promise<{ promoted: number; purgedPrevious: number }> {
    const stagingModel = getRagChunkModel(stagingCollectionName);
    const liveModel = getRagChunkModel();
    await liveModel.createIndexes();

    const BATCH_SIZE = 250;
    let promoted = 0;

    const cursor = stagingModel.find({}).lean().cursor();
    let batch: Array<IRagChunkDocument> = [];

    const flushBatch = async (): Promise<void> => {
      if (batch.length === 0) return;
      const ops = batch.map((doc) => {
        const {
          workspaceId,
          sourceType,
          sourceId,
          parentSourceId,
          spaceId,
          visibility,
          sourcePath,
          featureModule,
          docClassification,
          isArchived,
          chunkIndex,
          title,
          content,
          contentHash,
          embedding,
          embeddingModel,
          sourceCreatedAt,
          sourceUpdatedAt,
          ingestedAt,
        } = doc;
        return {
          updateOne: {
            filter: {
              workspaceId,
              sourceType,
              sourceId,
              chunkIndex,
            },
            update: {
              $set: {
                workspaceId,
                sourceType,
                sourceId,
                parentSourceId,
                spaceId,
                visibility,
                sourcePath: sourcePath ?? null,
                featureModule: featureModule ?? null,
                docClassification: docClassification ?? null,
                isArchived,
                chunkIndex,
                title,
                content,
                contentHash,
                embedding,
                embeddingModel,
                sourceCreatedAt,
                sourceUpdatedAt,
                ingestedAt,
                ingestionRunId,
              },
            },
            upsert: true,
          },
        };
      });
      await liveModel.bulkWrite(ops, { ordered: false });
      promoted += batch.length;
      batch = [];
    };

    for await (const doc of cursor) {
      batch.push(doc as unknown as IRagChunkDocument);
      if (batch.length >= BATCH_SIZE) {
        await flushBatch();
      }
    }
    await flushBatch();

    const purgeRes = await liveModel
      .deleteMany({
        ingestionRunId: { $ne: ingestionRunId },
      })
      .exec();

    return {
      promoted,
      purgedPrevious: purgeRes.deletedCount ?? 0,
    };
  }

  async dropStagingCollection(stagingCollectionName: string): Promise<void> {
    if (!stagingCollectionName.startsWith(this.getStagingCollectionPrefix())) {
      throw AppError.badRequest(
        "Refusing to drop a non-staging RAG collection."
      );
    }
    const db = mongoose.connection.db;
    if (!db) return;
    const collections = await db
      .listCollections({ name: stagingCollectionName })
      .toArray();
    if (collections.length > 0) {
      await db.dropCollection(stagingCollectionName);
    }
  }

  async checkVectorIndexStatus(): Promise<AtlasVectorIndexStatus> {
    const collectionName = this.getCollectionName();
    const indexName = env.ATLAS_VECTOR_INDEX_NAME || "rag_vector_index";
    const expectedDimensions = env.GEMINI_EMBEDDING_DIMENSIONS;
    const connectedDbName = mongoose.connection.name || "";

    try {
      const db = mongoose.connection.db;
      if (!db) {
        return {
          databaseName: connectedDbName || "unknown",
          collectionName,
          indexName,
          exists: false,
          ready: false,
          status: "DISCONNECTED",
          supportsSearchIndexCheck: false,
          expectedDimensions,
        };
      }

      const databaseName = db.databaseName || connectedDbName || "unknown";
      const liveModel = getRagChunkModel();
      const existingCollections = await db
        .listCollections({ name: collectionName })
        .toArray();
      if (existingCollections.length === 0) {
        await liveModel.createCollection();
      }

      const collection = liveModel.collection;
      const indexes = await collection.listSearchIndexes(indexName).toArray();
      const matched = indexes.find((idx) => idx.name === indexName);

      if (!matched) {
        return {
          databaseName,
          collectionName,
          indexName,
          exists: false,
          ready: false,
          status: "MISSING",
          supportsSearchIndexCheck: true,
          expectedDimensions,
        };
      }

      const meta = matched as unknown as {
        status?: unknown;
        queryable?: unknown;
      };
      const rawStatus =
        typeof meta.status === "string" ? meta.status : "UNKNOWN";
      const queryable = Boolean(meta.queryable ?? rawStatus === "READY");

      return {
        databaseName,
        collectionName,
        indexName,
        exists: true,
        ready: queryable || rawStatus === "READY",
        status: rawStatus,
        supportsSearchIndexCheck: true,
        expectedDimensions,
      };
    } catch {
      return {
        databaseName: connectedDbName || "unknown",
        collectionName,
        indexName,
        exists: false,
        ready: false,
        status: "UNSUPPORTED_ON_LOCAL_OR_TEST_MONGOD",
        supportsSearchIndexCheck: false,
        expectedDimensions,
      };
    }
  }

  async ensureAtlasVectorIndex(
    waitReadyMs = 20_000
  ): Promise<
    AtlasVectorIndexStatus & { createdNow?: boolean; createError?: string }
  > {
    const current = await this.checkVectorIndexStatus();
    if (current.exists || !current.supportsSearchIndexCheck) {
      return current;
    }

    try {
      const liveModel = getRagChunkModel();
      const def = buildAtlasVectorIndexDefinition();
      await liveModel.collection.createSearchIndex({
        name: def.name,
        type: "vectorSearch",
        definition: def.definition,
      });

      const deadline = Date.now() + waitReadyMs;
      let latest = await this.checkVectorIndexStatus();
      while (!latest.ready && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        latest = await this.checkVectorIndexStatus();
      }
      return { ...latest, createdNow: true };
    } catch (error) {
      return {
        ...current,
        createdNow: false,
        createError: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Executes semantic retrieval via MongoDB Atlas `$vectorSearch` pre-filtered by
   * `workspaceId` (or `workspaceIds`), `isArchived: false`, allowed `sourceType`s,
   * and optional `spaceId`.
   *
   * Note: In `NODE_ENV=test` with `MongoMemoryReplSet` (which lacks Atlas's `mongot`
   * `$vectorSearch` stage), falls back ONLY in tests to an exact workspace-filtered
   * cosine-similarity scan over stored vector chunk documents.
   */
  async vectorSearch(params: VectorSearchParams): Promise<RagRetrievedChunk[]> {
    if (params.allowedSourceTypes.length === 0 || params.limit <= 0) {
      return [];
    }

    const rawIds = params.workspaceIds?.length
      ? Array.from(new Set(params.workspaceIds))
      : params.workspaceId
        ? [params.workspaceId]
        : [];
    if (rawIds.length === 0) {
      return [];
    }

    const workspaceObjIds = rawIds.map((id) => new mongoose.Types.ObjectId(id));
    const filter: Record<string, unknown> = {
      workspaceId:
        workspaceObjIds.length === 1
          ? workspaceObjIds[0]
          : { $in: workspaceObjIds },
      isArchived: false,
      sourceType: { $in: [...params.allowedSourceTypes] },
    };

    if (params.spaceId) {
      filter.spaceId = new mongoose.Types.ObjectId(params.spaceId);
    }

    const limit = Math.min(Math.max(1, params.limit), 50);
    const numCandidates = Math.max(limit * 8, params.numCandidates ?? 60);

    const pipeline: PipelineStage[] = [
      {
        $vectorSearch: {
          index: env.ATLAS_VECTOR_INDEX_NAME || "rag_vector_index",
          path: "embedding",
          queryVector: params.queryEmbedding,
          numCandidates,
          limit,
          filter,
        },
      } as unknown as PipelineStage,
      {
        $project: {
          workspaceId: 1,
          sourceType: 1,
          sourceId: 1,
          parentSourceId: 1,
          spaceId: 1,
          visibility: 1,
          sourcePath: 1,
          featureModule: 1,
          docClassification: 1,
          isArchived: 1,
          chunkIndex: 1,
          title: 1,
          content: 1,
          sourceCreatedAt: 1,
          sourceUpdatedAt: 1,
          ingestedAt: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ];

    try {
      const rows = await getRagChunkModel()
        .aggregate<VectorSearchAggregateRow>(pipeline)
        .exec();
      return rows.map(toRetrievedChunk);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isUnsupportedStage =
        message.includes("$vectorSearch") ||
        message.includes("SearchNotEnabled") ||
        message.includes("Unrecognized pipeline stage");

      if (isTest && isUnsupportedStage) {
        return this.inTestCosineFallback(filter, params.queryEmbedding, limit);
      }

      throw new AppError(
        `Atlas Vector Search query failed (${message}). Ensure '${env.ATLAS_VECTOR_INDEX_NAME}' is configured as READY in MongoDB Atlas.`,
        502,
        ErrorCode.INTERNAL_ERROR
      );
    }
  }

  private async inTestCosineFallback(
    mongoFilter: Record<string, unknown>,
    queryEmbedding: readonly number[],
    limit: number
  ): Promise<RagRetrievedChunk[]> {
    const candidates = await getRagChunkModel()
      .find(mongoFilter)
      .select({
        workspaceId: 1,
        sourceType: 1,
        sourceId: 1,
        parentSourceId: 1,
        spaceId: 1,
        visibility: 1,
        sourcePath: 1,
        featureModule: 1,
        docClassification: 1,
        isArchived: 1,
        chunkIndex: 1,
        title: 1,
        content: 1,
        embedding: 1,
        sourceCreatedAt: 1,
        sourceUpdatedAt: 1,
        ingestedAt: 1,
      })
      .lean()
      .exec();

    const scored = candidates
      .map((doc) => ({
        row: {
          ...(doc as unknown as Omit<VectorSearchAggregateRow, "score">),
          score: cosineSimilarity(queryEmbedding, doc.embedding),
        },
      }))
      .sort((a, b) => b.row.score - a.row.score)
      .slice(0, limit)
      .map((item) => toRetrievedChunk(item.row));

    return scored;
  }
}

export const ragVectorRepository = new RagVectorRepository();
