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

  const conn = await connectDatabase();
  if (!conn) {
    throw new Error("MongoDB Atlas connection failed to establish.");
  }

  const actualDbName =
    conn.connection.db?.databaseName ?? conn.connection.name ?? "unknown";
  console.log(`Connected database   : ${actualDbName}`);

  try {
    await ragVectorRepository.ensureIndexes();
    const indexStatus = await ragVectorRepository.checkVectorIndexStatus();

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
      console.log(
        `\n[Check Only] Verified connection to '${actualDbName}.${indexStatus.collectionName}' without modifying data.\n`
      );
      return;
    }

    const summary = await ragIngestionService.rebuildAllWorkspaces({
      onProgress: (event) => {
        console.log(`[RAG Ingest:${event.stage}] ${event.message}`);
      },
    });

    console.log("\n=== RAG Full Rebuild Summary ===");
    console.log(`Run ID                  : ${summary.runId}`);
    console.log(`Connected Database      : ${actualDbName}`);
    console.log(`Target Collection       : ${summary.collectionName}`);
    console.log(`Total Source Records    : ${summary.totalSourceRecords}`);
    console.log(`Eligible Records        : ${summary.eligibleRecords}`);
    console.log(`Skipped Records         : ${summary.skippedRecords}`);
    console.log(`Failed Records          : ${summary.failedRecords}`);
    console.log(`Chunks Generated        : ${summary.totalChunksGenerated}`);
    console.log(`Embeddings Generated    : ${summary.totalEmbeddingsGenerated}`);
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
