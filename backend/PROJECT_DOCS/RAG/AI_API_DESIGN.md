# PulseFlow AI & RAG API Design

> **Status:** Implemented API Specification (`Active`). Guest (`/api/v1/ai/guest/chat`) and Workspace (`/api/v1/workspaces/:workspaceId/ai/*`) routes are mounted in `backend/src/modules/index.ts`.

## 1. Alignment With Existing PulseFlow API Conventions

All endpoints will mount under the workspace-scoped API prefix in `backend/src/modules/index.ts`:
- **Base Prefix:** `/api/v1/workspaces/:workspaceId/ai`
- **Middleware Order:**
  1. Global middleware (`csrfProtection`, `globalRateLimiter` in `app.ts`)
  2. `authenticate` (`src/middleware/authenticate.ts`)
  3. `workspaceContext` (`src/middleware/workspace-context.ts`)
  4. `requirePermission(...)` (`src/middleware/authorize.ts`)
  5. `validate({ params, query, body })` (`src/middleware/validate.ts`, reading via `getValidatedBody`/`Params`/`Query`)
- **Response Envelope (`src/shared/utils/response.ts`):**
  - Success: `{ success: true, message, data, meta? }` via `sendSuccess`, `sendCreated`, `sendPaginated`.
  - Errors: `AppError` (`ValidationError`, `Forbidden`, `NotFound`, `TooManyRequests`, `InternalError`) handled by `errorHandler`.

---

## 2. Implemented Endpoints

### A. `POST /api/v1/ai/guest/chat` *(Public / Guest Mode)*
Answers general PulseFlow product questions for unauthenticated visitors using approved `PUBLIC_PRODUCT` Markdown documentation chunks (`workspaceId = 000000000000000000000001`, `visibility = "PUBLIC_PRODUCT"`) plus curated public product reference (`guest-knowledge.ts`). Evaluated first by `RagGuardrailService` so off-topic, private-workspace, or prompt-injection queries are rejected before hitting DB/vectors/Gemini. Never accesses tenant workspaces or user collections.

### B. `GET /api/v1/workspaces/:workspaceId/ai/summary` *(Proactive Workload Briefing)*
Returns a fast deterministic workload summary for the authenticated workspace caller (`dueTodayCount`, `overdueCount`, `pendingCount`, `inProgressCount`, `urgentCount`, `blockedCount`, `timezone`, `canViewTasks`) derived via `RagStructuredQueryService.getUserWorkloadSummary` using the caller's timezone (`User.timezone`) and active `TaskDependency` blockers. Requires `workspace:view`.

### C. `POST /api/v1/workspaces/:workspaceId/ai/chat` *(Authenticated Workspace Mode)*
Evaluates `RagGuardrailService` first (returning `mode: "GUARDRAIL"` for greetings, off-topic questions, or security/injection attempts), then classifies domain queries (`STRUCTURED`, `RAG`, `HYBRID`) with two-stage RBAC verification across permitted workspace entities and approved `PUBLIC_PRODUCT` docs.

- **Required Permission:** `"workspace:view"` (plus granular `task:view`, `doc:view`, `goal:view`, `space:view` checks inside retrieval & structured queries).
- **Rate Limit:** `aiRateLimiter` in `backend/src/middleware/rate-limit.ts`.
- **Request Body (Zod-validated):**
```ts
{
  message: string;           // min 1, max 2000 chars
  history?: Array<{          // optional ephemeral turns (max 10; never persisted to DB)
    role: "user" | "assistant";
    content: string;
  }>;
  scope?: {
    spaceId?: string;        // optional narrowing to a visible Space
    sourceTypes?: Array<"PRODUCT_DOC" | "DOCUMENT" | "TASK" | "TASK_COMMENT" | "DOC_COMMENT" | "GOAL" | "SPACE" | "WHITEBOARD">;
  };
}
```
- **Response (`200 OK`):**
```ts
{
  success: true,
  message: "AI response generated successfully.",
  data: {
    answer: string,
    mode: "RAG" | "STRUCTURED" | "HYBRID" | "GUARDRAIL",
    guardrailBlocked?: boolean,
    citations: Array<{
      index: number;
      sourceType: string;
      sourceId: string;
      title: string;
      snippet: string;
      score: number;
      spaceId?: string;
      href?: string;
    }>,
    model: string,
    usage?: {
      promptTokens?: number;
      candidatesTokens?: number;
      totalTokens?: number;
    }
  }
}
```

### D. Full Index Rebuild & Incremental Doc Sync CLI (`npm run rag:ingest`)
Full workspace + approved public doc reindexing is run from `backend/` via `npm run rag:ingest` (`src/rag/cli/ingest.ts`, with `--ensure-index`, `--check-only`, `--strict-index`, or `--docs-incremental` for content-hash incremental `PUBLIC_PRODUCT` doc sync) rather than an unthrottled HTTP endpoint.

---

## 3. Provider Responsibilities Summary

| Provider / Component | Input | Output | Security / Failure Behavior |
|---|---|---|---|
| **Gemini Embeddings (`EmbeddingService`)** | Cleaned text chunk(s) or user query | `number[]` validated to `GEMINI_EMBEDDING_DIMENSIONS` | Validates key, model, and vector dimensions (`gemini-embedding-001` MRL + L2 normalization); retries transient failures cleanly without leaking `GEMINI_API_KEY` |
| **MongoDB Atlas Vector Search (`RagVectorRepository`)** | Query vector + `{ workspaceId, isArchived: false, sourceType }` filter | Ranked candidate `ai_knowledge_chunks` | Enforces tenant `workspaceId` filter in `$vectorSearch`; caller permissions re-verified live against source models |
| **Google Gemini (`GeminiService`)** | System prompt + numbered verified snippets + authorized structured summary + user message | Grounded answer text | Grounding guardrails forbid inventing workspace entities or citing missing IDs; rejects oversized prompts cleanly |

---

## 4. Conversation Privacy & External Provider Disclosure

- Chatbot prompts and responses are **ephemeral**: PulseFlow does not persist AI chat history in MongoDB for either guests or authenticated users.
- Client apps keep turn history in session state (`history`, bounded to last 8–10 turns) and clear it on logout, workspace switch, or reset.
- Prompts, ephemeral turns, and authorized workspace context sent during generation are transmitted to Google's Gemini API and are governed by Google's Gemini API terms and data-handling policies.
