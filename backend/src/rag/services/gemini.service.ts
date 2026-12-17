import { env, isTest } from "../../config/env.js";
import { logger } from "../../infrastructure/logging/logger.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";
import type { RagConversationTurn, RagTokenUsage } from "../types/rag.types.js";

const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const MAX_RETRY_ATTEMPTS = 2;

export interface GeminiGenerateInput {
  systemPrompt: string;
  userPrompt: string;
  history?: readonly RagConversationTurn[];
  model?: string;
  maxOutputTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

export interface GeminiGenerateResult {
  text: string;
  model: string;
  usage?: RagTokenUsage;
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  error?: { message?: string };
}

function normalizeGenerationModel(rawModel: string): string {
  const cleaned = rawModel.trim().replace(/^models\//i, "");
  return cleaned || "gemini-3.5-flash-lite";
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function sleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Google Gemini LLM Response Generator (`gemini-2.5-flash` by default).
 * Calls Google's Generative Language `v1beta` `:generateContent` REST API
 * using `x-goog-api-key` headers. Receives strictly verified workspace context
 * or curated public guest docs—never executes database queries.
 */
export class GeminiService {
  getConfiguredModel(): string {
    return normalizeGenerationModel(env.GEMINI_MODEL);
  }

  async generateGroundedAnswer(
    input: GeminiGenerateInput
  ): Promise<GeminiGenerateResult> {
    const apiKey = env.GEMINI_API_KEY.trim();
    if (!apiKey) {
      throw new AppError(
        "AI assistant is currently unavailable because GEMINI_API_KEY is not configured.",
        503,
        ErrorCode.INTERNAL_ERROR
      );
    }

    const modelId = normalizeGenerationModel(input.model ?? env.GEMINI_MODEL);
    const endpoint = `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(modelId)}:generateContent`;

    const contents: Array<{
      role: "user" | "model";
      parts: Array<{ text: string }>;
    }> = [];

    if (input.history && input.history.length > 0) {
      const recentTurns = input.history.slice(-8);
      for (const turn of recentTurns) {
        const cleaned = turn.content.trim();
        if (!cleaned) continue;
        contents.push({
          role: turn.role === "assistant" ? "model" : "user",
          parts: [{ text: cleaned.slice(0, 2000) }],
        });
      }
    }

    contents.push({
      role: "user",
      parts: [{ text: input.userPrompt }],
    });

    const payload = {
      systemInstruction: {
        parts: [{ text: input.systemPrompt }],
      },
      contents,
      generationConfig: {
        temperature: input.temperature ?? 0.25,
        maxOutputTokens: Math.min(Math.max(input.maxOutputTokens ?? 1024, 64), 2048),
      },
    };

    let lastStatus = 0;
    let lastErrorText = "Unknown error";

    for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
      try {
        const signal = input.signal ?? AbortSignal.timeout(25000);
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(payload),
          signal,
        });

        const data = (await response.json().catch(() => null)) as GeminiGenerateContentResponse | null;

        if (!response.ok) {
          lastStatus = response.status;
          lastErrorText = data?.error?.message ?? `HTTP ${response.status}`;
          if (
            attempt < MAX_RETRY_ATTEMPTS &&
            isRetryableStatus(response.status) &&
            !input.signal?.aborted
          ) {
            await sleep(isTest ? 10 : 750 * attempt);
            continue;
          }
          throw new AppError(
            `Gemini response generation failed (${lastErrorText}).`,
            response.status === 429 ? 429 : 502,
            response.status === 429
              ? ErrorCode.RATE_LIMIT_EXCEEDED
              : ErrorCode.INTERNAL_ERROR
          );
        }

        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts ?? [];
        const answerText = parts
          .map((p) => p.text ?? "")
          .join("")
          .trim();

        if (!answerText) {
          const finishReason = candidate?.finishReason ?? "EMPTY";
          throw new AppError(
            `Gemini did not return an answer (reason: ${finishReason}). Please rephrase your question.`,
            502,
            ErrorCode.INTERNAL_ERROR
          );
        }

        const usage: RagTokenUsage | undefined = data?.usageMetadata
          ? {
              promptTokens: data.usageMetadata.promptTokenCount,
              candidatesTokens: data.usageMetadata.candidatesTokenCount,
              totalTokens: data.usageMetadata.totalTokenCount,
            }
          : undefined;

        if (usage) {
          logger.debug(
            { model: modelId, ...usage },
            "Gemini RAG response generated"
          );
        }

        return {
          text: answerText,
          model: modelId,
          usage,
        };
      } catch (err) {
        if (err instanceof AppError) {
          throw err;
        }
        lastErrorText = err instanceof Error ? err.message : String(err);
        if (input.signal?.aborted || attempt >= MAX_RETRY_ATTEMPTS) {
          throw new AppError(
            `Gemini response generation failed (${lastErrorText}).`,
            lastStatus === 429 ? 429 : 502,
            ErrorCode.INTERNAL_ERROR
          );
        }
        await sleep(isTest ? 10 : 750 * attempt);
      }
    }

    throw new AppError(
      `Gemini response generation failed (${lastErrorText}).`,
      502,
      ErrorCode.INTERNAL_ERROR
    );
  }
}

export const geminiService = new GeminiService();
