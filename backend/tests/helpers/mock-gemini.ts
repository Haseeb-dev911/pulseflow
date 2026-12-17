import { afterEach, vi } from "vitest";
import { env } from "../../src/config/env.js";

/**
 * Generates a deterministic 768-dimension (or custom dim) normalized semantic vector.
 * Documents sharing topic keywords align closely in cosine similarity so integration
 * tests exercise real vector similarity ranking offline without live Gemini calls.
 */
export function buildDeterministicVector(text: string, dims = 768): number[] {
  const lower = text.toLowerCase();
  const vec = new Array<number>(dims).fill(0);

  const topicSeeds: Array<[RegExp, number]> = [
    [/deploy|deployment|kubernetes|atlas|database/i, 0],
    [/budget|finance|invoice|revenue|payroll/i, 1],
    [/security|rbac|permission|token|auth/i, 2],
    [/template|recurring|workflow|sprint|roadmap/i, 3],
    [/alpha|secret|confidential|nebula/i, 4],
    [/goal|okr|milestone|target/i, 5],
  ];

  for (const [pattern, bucket] of topicSeeds) {
    if (pattern.test(lower)) {
      vec[bucket] += 10;
    }
  }

  for (let i = 0; i < lower.length; i += 1) {
    const code = lower.charCodeAt(i);
    const idx = (code * 31 + i * 7) % dims;
    vec[idx] += 0.25;
  }

  let sumSq = 0;
  for (const v of vec) sumSq += v * v;
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => v / norm);
}

export interface GeminiFetchSpyState {
  embedCalls: number;
  batchEmbedCalls: number;
  generateCalls: number;
  lastGenerateUserPrompt: string;
  lastGenerateSystemPrompt: string;
  restore: () => void;
}

export function mockGeminiApi(options?: {
  overrideEmbedDims?: number;
  transientFailuresBeforeSuccess?: number;
  alwaysFailEmbedStatus?: number;
  failOnTextMatch?: RegExp;
  generateAnswerText?: (userPrompt: string) => string;
}): GeminiFetchSpyState {
  const originalKey = env.GEMINI_API_KEY;
  env.GEMINI_API_KEY = "test-gemini-key-for-vitest";

  const state: GeminiFetchSpyState = {
    embedCalls: 0,
    batchEmbedCalls: 0,
    generateCalls: 0,
    lastGenerateUserPrompt: "",
    lastGenerateSystemPrompt: "",
    restore: () => {
      env.GEMINI_API_KEY = originalKey;
      vi.restoreAllMocks();
    },
  };

  let remainingTransient = options?.transientFailuresBeforeSuccess ?? 0;

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const rawBody = typeof init?.body === "string" ? init.body : "{}";
    const body = JSON.parse(rawBody) as Record<string, unknown>;

    if (url.includes(":embedContent")) {
      state.embedCalls += 1;
      if (remainingTransient > 0) {
        remainingTransient -= 1;
        return new Response(
          JSON.stringify({ error: { message: "Rate limit" } }),
          { status: 429, headers: { "Content-Type": "application/json" } }
        );
      }
      if (options?.alwaysFailEmbedStatus) {
        return new Response(
          JSON.stringify({ error: { message: "Forced embed failure" } }),
          {
            status: options.alwaysFailEmbedStatus,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      const text =
        (
          (body.content as { parts?: Array<{ text?: string }> })?.parts?.[0]
            ?.text ?? ""
        );
      if (options?.failOnTextMatch?.test(text)) {
        return new Response(
          JSON.stringify({ error: { message: "Bad chunk input" } }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const dims = options?.overrideEmbedDims ?? env.GEMINI_EMBEDDING_DIMENSIONS;
      return new Response(
        JSON.stringify({
          embedding: { values: buildDeterministicVector(text, dims) },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes(":batchEmbedContents")) {
      state.batchEmbedCalls += 1;
      if (remainingTransient > 0) {
        remainingTransient -= 1;
        return new Response(
          JSON.stringify({ error: { message: "Transient unavailable" } }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
      if (options?.alwaysFailEmbedStatus) {
        return new Response(
          JSON.stringify({ error: { message: "Forced batch embed failure" } }),
          {
            status: options.alwaysFailEmbedStatus,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      const requests = (body.requests as Array<{ content?: { parts?: Array<{ text?: string }> } }>) ?? [];
      for (const reqItem of requests) {
        const txt = reqItem.content?.parts?.[0]?.text ?? "";
        if (options?.failOnTextMatch?.test(txt)) {
          return new Response(
            JSON.stringify({ error: { message: "Poisoned batch chunk" } }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
      }

      const dims = options?.overrideEmbedDims ?? env.GEMINI_EMBEDDING_DIMENSIONS;
      return new Response(
        JSON.stringify({
          embeddings: requests.map((reqItem) => ({
            values: buildDeterministicVector(
              reqItem.content?.parts?.[0]?.text ?? "",
              dims
            ),
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes(":generateContent")) {
      state.generateCalls += 1;
      const sysParts =
        (body.systemInstruction as { parts?: Array<{ text?: string }> })?.parts ?? [];
      state.lastGenerateSystemPrompt = sysParts.map((p) => p.text ?? "").join("\n");

      const contents =
        (body.contents as Array<{ role?: string; parts?: Array<{ text?: string }> }>) ?? [];
      const lastTurn = contents[contents.length - 1];
      const userPrompt = (lastTurn?.parts ?? []).map((p) => p.text ?? "").join("\n");
      state.lastGenerateUserPrompt = userPrompt;

      if (remainingTransient > 0) {
        remainingTransient -= 1;
        return new Response(
          JSON.stringify({ error: { message: "Service busy" } }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }

      const answer = options?.generateAnswerText
        ? options.generateAnswerText(userPrompt)
        : `Grounded answer generated from supplied context.`;

      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: answer }] },
            },
          ],
          usageMetadata: {
            promptTokenCount: 120,
            candidatesTokenCount: 35,
            totalTokenCount: 155,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    throw new Error(`Unexpected fetch URL in mockGeminiApi: ${url}`);
  });

  return state;
}

export function registerGeminiMockCleanup(): void {
  afterEach(() => {
    vi.restoreAllMocks();
  });
}
