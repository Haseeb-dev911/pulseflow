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
Answers general PulseFlow product questions for unauthenticated visitors strictly from curated public product knowledge (`guest-knowledge.ts`). Never executes MongoDB or vector queries.

### B. `POST /api/v1/workspaces/:workspaceId/ai/chat` *(Authenticated Workspace Mode)*
Ask a workspace question using query intent classification (`STRUCTURED`, `RAG`, `HYBRID`) with two-stage RBAC verification.

- **Required Permission:** `"workspace:view"` (plus granular `task:view`, `doc:view`, `goal:view`, `space:view` checks inside retrieval & structured queries).
- **Rate Limit:** `aiRateLimiter` in `backend/src/middleware/rate-limit.ts`.
- **Request Body (Zod-validated):**
```ts
{
  message: string;           // min 1, max 2000 chars
  conversationId?: string;   // optional existing ObjectId owned by (workspaceId, userId)
  scope?: {
    spaceId?: string;        // optional narrowing to a visible Space
    sourceTypes?: Array<"DOCUMENT" | "TASK" | "TASK_COMMENT" | "DOC_COMMENT" | "GOAL" | "SPACE" | "WHITEBOARD">;
  };
}
```
- **Response (`200 OK`):**
```ts
{
  success: true,
  message: "AI response generated successfully.",
  data: {
    conversationId: string,
    answer: string,
    mode: "RAG" | "STRUCTURED" | "HYBRID",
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

### C. `GET /api/v1/workspaces/:workspaceId/ai/conversations`
List the authenticated user's own AI conversations inside the current workspace (`(workspaceId, userId)` scoped, paginated).

### D. `GET /api/v1/workspaces/:workspaceId/ai/conversations/:conversationId`
Fetch messages and saved citations for one conversation owned by the caller.

### E. `DELETE /api/v1/workspaces/:workspaceId/ai/conversations/:conversationId`
Delete a conversation owned by the caller.

### F. Full Index Rebuild CLI (`npm run rag:ingest`)
Full workspace reindexing is run from `backend/` via `npm run rag:ingest` (`src/rag/cli/ingest.ts`) rather than an unthrottled HTTP endpoint.

---

## 3. Provider Responsibilities Summary

| Provider / Component | Input | Output | Security / Failure Behavior |
|---|---|---|---|
| **Gemini Embeddings (`EmbeddingService`)** | Cleaned text chunk(s) or user query | `number[]` validated to `GEMINI_EMBEDDING_DIMENSIONS` | Validates key, model, and vector dimensions (`gemini-embedding-001` MRL + L2 normalization); retries transient failures cleanly without leaking `GEMINI_API_KEY` |
| **MongoDB Atlas Vector Search (`RagVectorRepository`)** | Query vector + `{ workspaceId, isArchived: false, sourceType }` filter | Ranked candidate `ai_knowledge_chunks` | Enforces tenant `workspaceId` filter in `$vectorSearch`; caller permissions re-verified live against source models |
| **Google Gemini (`GeminiService`)** | System prompt + numbered verified snippets + authorized structured summary + user message | Grounded answer text | Grounding guardrails forbid inventing workspace entities or citing missing IDs; rejects oversized prompts cleanly |

---

## 4. Conversation History Boundaries

- AI conversations belong strictly to `(workspaceId, userId)`. Even Workspace Admins/Owners should not inspect private AI chat logs of other members unless an explicit audit feature is designed separately.
- Bound recent turn window sent to Gemini (e.g., last 6–10 turns) to avoid exceeding context limits or drifting away from freshly retrieved workspace context.
