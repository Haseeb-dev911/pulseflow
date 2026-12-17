import { connectDatabase, disconnectDatabase } from "../../config/db.js";
import { env } from "../../config/env.js";
import { ragVectorRepository } from "../repositories/rag-vector.repository.js";
import { buildAtlasVectorIndexDefinition } from "../schemas/rag-chunk.schema.js";
import { ragIngestionService } from "../services/rag-ingestion.service.js";

function assertRequiredIngestionEnv(): void {
  const missing: string[] = [];
  if (!env.MONGODB_URI.trim()) {
    missing.push("MONGODB_URI");
  }
  if (!env.GEMINI_API_KEY.trim()) {
    missing.push("GEMINI_API_KEY");
  }
  if (!env.GEMINI_EMBEDDING_MODEL.trim()) {
    missing.push("GEMINI_EMBEDDING_MODEL");
  }
  if (missing.length > 0) {
    throw new Error(
      `Cannot run rag:ingest. Missing required environment variable(s): ${missing.join(", ")}`
    );
  }
}

async function runCli(): Promise<void> {
  console.log("\n=== PulseFlow RAG Full Ingestion CLI ===");
  assertRequiredIngestionEnv();

  console.log(`Embedding model      : ${env.GEMINI_EMBEDDING_MODEL}`);
  console.log(`Embedding dimensions : ${env.GEMINI_EMBEDDING_DIMENSIONS}`);
  console.log(`Vector collection    : ${env.RAG_VECTOR_COLLECTION}`);
  console.log(`Atlas search index   : ${env.ATLAS_VECTOR_INDEX_NAME}\n`);

  const strictIndex = process.argv.includes("--strict-index");
  const checkOnly = process.argv.includes("--check-only");
  const ensureIndex =
    process.argv.includes("--ensure-index") || (!checkOnly && !strictIndex);
  const docsIncremental = process.argv.includes("--docs-incremental");

  const conn = await connectDatabase();
  if (!conn) {
    throw new Error("MongoDB Atlas connection failed to establish.");
  }

  const actualDbName =
    conn.connection.db?.databaseName ?? conn.connection.name ?? "unknown";
  console.log(`Connected database   : ${actualDbName}`);

  try {
    await ragVectorRepository.ensureIndexes();
    let indexStatus = await ragVectorRepository.checkVectorIndexStatus();

    if (!indexStatus.exists && ensureIndex && indexStatus.supportsSearchIndexCheck) {
      console.log(
        `[Index Ensure] Vector index '${indexStatus.indexName}' missing; attempting Atlas search index creation...`
      );
      const ensured = await ragVectorRepository.ensureAtlasVectorIndex(20_000);
      indexStatus = ensured;
      if (ensured.createError) {
        console.warn(
          `[Index Ensure] Could not auto-create search index: ${ensured.createError}`
        );
      } else if (ensured.createdNow) {
        console.log(
          `[Index Ensure] Created Atlas Vector Search index '${ensured.indexName}' (status=${ensured.status}, ready=${ensured.ready}).`
        );
      }
    }

    console.log(
      `[Index Check] target='${indexStatus.databaseName}.${indexStatus.collectionName}' index='${indexStatus.indexName}' status=${indexStatus.status} ready=${indexStatus.ready}`
    );

    if (!indexStatus.ready) {
      const def = JSON.stringify(buildAtlasVectorIndexDefinition(), null, 2);
      if (strictIndex) {
        throw new Error(
          `Atlas Vector Search index '${indexStatus.indexName}' on '${indexStatus.databaseName}.${indexStatus.collectionName}' is not ready (status=${indexStatus.status}). Required Atlas definition:\n${def}`
        );
      }
      console.warn(
        `\n[WARN] Atlas Vector Search index '${indexStatus.indexName}' on '${indexStatus.databaseName}.${indexStatus.collectionName}' is '${indexStatus.status}'.\nCreate/verify this Search Index in MongoDB Atlas before querying:\n${def}\n`
      );
    }

    if (checkOnly) {
      const currentCount = await ragVectorRepository.countDocuments();
      console.log(
        `\n[Check Only] Verified connection to '${actualDbName}.${indexStatus.collectionName}' (current chunks: ${currentCount}) without modifying data.\n`
      );
      return;
    }

    if (docsIncremental) {
      const syncSummary = await ragIngestionService.syncProductDocsIncremental({
        onProgress: (event) => {
          console.log(`[RAG Doc Sync:${event.stage}] ${event.message}`);
        },
      });
      const finalCount = await ragVectorRepository.countDocuments();
      console.log("\n=== RAG Incremental Product Docs Sync ===");
      console.log(`Target Collection       : ${syncSummary.collectionName}`);
      console.log(`Docs Discovered         : ${syncSummary.docsDiscovered}`);
      console.log(`Docs Public Approved    : ${syncSummary.docsPublicApproved}`);
      console.log(`Docs Internal Excluded  : ${syncSummary.docsInternalExcluded}`);
      console.log(`Docs Unchanged Skipped  : ${syncSummary.docsUnchangedSkipped}`);
      console.log(`Docs Updated            : ${syncSummary.docsUpdated}`);
      console.log(`Docs Removed            : ${syncSummary.docsRemoved}`);
      console.log(`Chunks Upserted         : ${syncSummary.chunksUpserted}`);
      console.log(`Embeddings Generated    : ${syncSummary.embeddingsGenerated}`);
      console.log(`Failed Docs             : ${syncSummary.failedDocs}`);
      console.log(`Total Collection Chunks : ${finalCount}`);
      console.log(`Duration (ms)           : ${syncSummary.durationMs}`);
      console.log("=========================================\n");
      if (syncSummary.failedDocs > 0) {
        process.exitCode = 1;
      }
      return;
    }

    const summary = await ragIngestionService.rebuildAllWorkspaces({
      onProgress: (event) => {
        console.log(`[RAG Ingest:${event.stage}] ${event.message}`);
      },
    });

    const finalCount = await ragVectorRepository.countDocuments();
    const leftoverStaging = await ragVectorRepository.listStagingCollections();

    console.log("\n=== RAG Full Rebuild Summary ===");
    console.log(`Run ID                  : ${summary.runId}`);
    console.log(`Connected Database      : ${actualDbName}`);
    console.log(`Target Collection       : ${summary.collectionName}`);
    console.log(`Docs Discovered         : ${summary.docsDiscovered ?? 0}`);
    console.log(`Docs Public Approved    : ${summary.docsPublicApproved ?? 0}`);
    console.log(`Docs Internal Excluded  : ${summary.docsInternalExcluded ?? 0}`);
    console.log(`Docs Processed          : ${summary.docsProcessed ?? 0}`);
    console.log(`Total Source Records    : ${summary.totalSourceRecords}`);
    console.log(`Eligible Records        : ${summary.eligibleRecords}`);
    console.log(`Skipped Records         : ${summary.skippedRecords}`);
    console.log(`Failed Records          : ${summary.failedRecords}`);
    console.log(`Chunks Generated        : ${summary.totalChunksGenerated}`);
    console.log(`Embeddings Generated    : ${summary.totalEmbeddingsGenerated}`);
    console.log(`Live Collection Count   : ${finalCount}`);
    console.log(`Leftover Staging Cols   : ${leftoverStaging.length}`);
    console.log(`Duration (ms)           : ${summary.durationMs}`);
    console.log("By Source Type          :");
    for (const [sourceType, bucket] of Object.entries(summary.bySourceType)) {
      console.log(
        `  - ${sourceType.padEnd(13)} records=${bucket.records} chunks=${bucket.chunks} skipped=${bucket.skipped} failed=${bucket.failed}`
      );
    }
    console.log("================================\n");

    if (summary.failedRecords > 0) {
      process.exitCode = 1;
    }
  } finally {
    await disconnectDatabase();
  }
}

runCli().catch((err) => {
  console.error(
    "\n[RAG INGEST ERROR]",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
