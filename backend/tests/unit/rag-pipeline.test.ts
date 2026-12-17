import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../src/config/env.js";
import { classifyQueryIntent } from "../../src/rag/services/rag-retrieval.service.js";
import { embeddingService } from "../../src/rag/services/embedding.service.js";
import { geminiService } from "../../src/rag/services/gemini.service.js";
import { splitTextIntoChunks } from "../../src/rag/utils/chunker.util.js";
import {
  cleanTextForRag,
  computeContentHash,
} from "../../src/rag/utils/text-cleaner.util.js";
import { mockGeminiApi } from "../helpers/mock-gemini.js";

describe("RAG Pipeline Unit Tests (Cleaning, Chunking, Gemini Embeddings & Generation)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cleans rich HTML markup, entities, and produces deterministic content hashes", () => {
    const html =
      "<h1>Launch &amp; Rollout</h1><p>Step 1: Verify <strong>Atlas</strong>&nbsp;indexes.</p><ul><li>Check RBAC</li></ul>";
    const cleaned = cleanTextForRag(html);

    expect(cleaned).toContain("Launch & Rollout");
    expect(cleaned).toContain("Step 1: Verify Atlas indexes.");
    expect(cleaned).toContain("- Check RBAC");
    expect(cleaned).not.toContain("<p>");

    expect(cleanTextForRag("")).toBe("");

    const h1 = computeContentHash("Doc A", cleaned);
    const h2 = computeContentHash("Doc A", cleaned);
    const h3 = computeContentHash("Doc B", cleaned);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it("chunks long documents along natural boundaries with overlap and contextual headers", () => {
    expect(splitTextIntoChunks("   ")).toEqual([]);

    const para1 = "Atlas Vector Search filters by workspaceId before computing cosine scores. ".repeat(
      12
    );
    const para2 = "RBAC validation verifies private spaces and private documents on every hit. ".repeat(
      12
    );
    const full = `${para1}\n\n${para2}`;

    const chunks = splitTextIntoChunks(full, {
      maxChars: 500,
      overlapChars: 80,
      contextHeader: "[Document] Architecture Guide",
    });

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].index).toBe(0);
    expect(chunks[0].content.startsWith("[Document] Architecture Guide\n")).toBe(
      true
    );
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(520);
    }
  });

  it("classifies structured, semantic RAG, and hybrid user intents accurately", () => {
    expect(classifyQueryIntent("How many tasks are assigned to me?")).toBe(
      "STRUCTURED"
    );
    expect(classifyQueryIntent("Show my pending tasks")).toBe("STRUCTURED");
    expect(classifyQueryIntent("What tasks are overdue right now?")).toBe(
      "STRUCTURED"
    );
    expect(classifyQueryIntent("Explain how project templates work")).toBe("RAG");
    expect(
      classifyQueryIntent(
        "Show my pending tasks and summarize our architecture document"
      )
    ).toBe("HYBRID");
  });

  it("generates Gemini 768-dim embeddings, deduplicates identical batch items, and retries transient failures", async () => {
    const spy = mockGeminiApi({ transientFailuresBeforeSuccess: 1 });

    const single = await embeddingService.embedText("Atlas architecture overview", {
      taskType: "RETRIEVAL_QUERY",
    });
    expect(single).toHaveLength(768);
    expect(spy.embedCalls).toBe(2);

    const batch = await embeddingService.embedBatch([
      "alpha doc text",
      "alpha doc text",
      "beta task text",
    ]);
    expect(batch).toHaveLength(3);
    expect(batch[0]).toEqual(batch[1]);
    expect(batch[0]).toHaveLength(768);
    expect(spy.batchEmbedCalls).toBe(1);
  });

  it("rejects mismatched embedding dimensions and never exposes GEMINI_API_KEY in errors", async () => {
    mockGeminiApi({ overrideEmbedDims: 512 });

    await expect(embeddingService.embedText("test input")).rejects.toThrow(
      /expected 768, received 512/i
    );

    mockGeminiApi({ alwaysFailEmbedStatus: 401 });
    try {
      await embeddingService.embedText("test input");
      expect.fail("Expected error on 401 Gemini failure");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(env.GEMINI_API_KEY);
      expect(msg).toContain("Gemini embedding request failed");
    }
  });

  it("generates grounded Gemini responses with token usage tracking and retry handling", async () => {
    const spy = mockGeminiApi({
      transientFailuresBeforeSuccess: 1,
      generateAnswerText: () => "Based on [1], PulseFlow uses Gemini 768-dim embeddings.",
    });

    const result = await geminiService.generateGroundedAnswer({
      systemPrompt: "Be concise.",
      userPrompt: "[1] Architecture note",
    });

    expect(result.text).toContain("Gemini 768-dim embeddings");
    expect(result.usage?.totalTokens).toBe(155);
    expect(spy.generateCalls).toBe(2);
  });
});
