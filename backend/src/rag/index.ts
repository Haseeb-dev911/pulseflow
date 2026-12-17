/**
 * PulseFlow RAG Module (`backend/src/rag/`)
 *
 * Implements Google Gemini embeddings (`gemini-embedding-001`), MongoDB Atlas
 * Vector Search storage/retrieval (`ai_knowledge_chunks`), authorized structured queries,
 * Gemini grounded generation (`gemini-3.5-flash-lite`), CLI ingestion (`npm run rag:ingest`),
 * and ephemeral guest/authenticated AI chat APIs.
 *
 * Documentation: `backend/PROJECT_DOCS/RAG/README.md`
 */

export * from "./controllers/rag.controller.js";
export * from "./ingestion/doc-manifest.js";
export * from "./prompts/guest-knowledge.js";
export * from "./prompts/system-prompts.js";
export * from "./repositories/rag-vector.repository.js";
export * from "./routes/rag.routes.js";
export * from "./schemas/rag-chunk.schema.js";
export * from "./services/embedding.service.js";
export * from "./services/gemini.service.js";
export * from "./services/rag-guardrail.service.js";
export * from "./services/rag-ingestion.service.js";
export * from "./services/rag-retrieval.service.js";
export * from "./services/rag-structured-query.service.js";
export * from "./types/rag.types.js";
export * from "./utils/chunker.util.js";
export * from "./utils/markdown-chunker.util.js";
export * from "./utils/text-cleaner.util.js";
