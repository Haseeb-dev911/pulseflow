import { env, isTest } from "../../config/env.js";
import { AppError, ErrorCode } from "../../shared/errors/app-error.js";

const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const FULL_GEMINI_EMBEDDING_DIMENSIONS = 3072;
const MIN_EMBEDDING_DIMENSIONS = 128;
const MAX_EMBEDDING_DIMENSIONS = 3072;
const MAX_BATCH_REQUESTS = 100;
const MAX_RETRY_ATTEMPTS = 3;

export type GeminiEmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export interface EmbedTextOptions {
  taskType?: GeminiEmbeddingTaskType;
  model?: string;
  dimensions?: number;
  title?: string;
  signal?: AbortSignal;
}

interface GeminiContentEmbedding {
  values?: unknown;
}

interface GeminiSingleEmbedResponse {
  embedding?: GeminiContentEmbedding;
  error?: { message?: string };
}

interface GeminiBatchEmbedResponse {
  embeddings?: GeminiContentEmbedding[];
  error?: { message?: string };
}

function normalizeModelResourceName(model: string): {
  modelId: string;
  resourceName: string;
} {
  const trimmed = model.trim().replace(/^models\//i, "");
  if (!trimmed) {
    throw AppError.internal("GEMINI_EMBEDDING_MODEL is not configured.");
  }
  return {
    modelId: trimmed,
    resourceName: `models/${trimmed}`,
  };
}

function l2NormalizeVector(values: number[]): number[] {
  let sumSquares = 0;
  for (const v of values) {
    sumSquares += v * v;
  }
  if (sumSquares <= 0) {
    return values;
  }
  const norm = Math.sqrt(sumSquares);
  return values.map((v) => v / norm);
}

function validateEmbeddingVector(
  rawValues: unknown,
  expectedDimensions: number
): number[] {
  if (!Array.isArray(rawValues) || rawValues.length !== expectedDimensions) {
    const actual = Array.isArray(rawValues) ? rawValues.length : "non-array";
    throw new AppError(
      `Gemini embedding dimension mismatch: expected ${expectedDimensions}, received ${actual}.`,
      502,
      ErrorCode.INTERNAL_ERROR
    );
  }

  const numericValues: number[] = [];
  for (const item of rawValues) {
    if (typeof item !== "number" || !Number.isFinite(item)) {
      throw new AppError(
        "Gemini returned a non-numeric or non-finite embedding value.",
        502,
        ErrorCode.INTERNAL_ERROR
      );
    }
    numericValues.push(item);
  }

  // MRL truncated embeddings (< 3072 dims for gemini-embedding-001) are L2-normalized for cosine similarity.
  return expectedDimensions < FULL_GEMINI_EMBEDDING_DIMENSIONS
    ? l2NormalizeVector(numericValues)
    : numericValues;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function computeRetryDelayMs(
  attempt: number,
  retryAfterHeader: string | null,
  status?: number
): number {
  if (isTest) {
    return 10;
  }
  const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : Number.NaN;
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.min(retryAfterSeconds * 1000, 35_000);
  }
  const jitter = Math.floor(Math.random() * 400);
  if (status === 429) {
    return Math.min(10_000 * attempt + jitter, 32_000);
  }
  return Math.min(600 * 2 ** (attempt - 1) + jitter, 8_000);
}

async function sleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Google Gemini Embedding Service (`gemini-embedding-001`, 768 dims by default).
 * Uses Google's Generative Language `v1beta` REST API via `x-goog-api-key` headers,
 * performs bounded retries on transient rate-limit/server errors, validates output
 * dimensions, and avoids duplicate embedding calls for identical strings in a batch.
 */
export class EmbeddingService {
  private getConfig(options?: EmbedTextOptions): {
    apiKey: string;
    modelId: string;
    resourceName: string;
    dimensions: number;
  } {
    const apiKey = env.GEMINI_API_KEY.trim();
    if (!apiKey) {
      throw new AppError(
        "GEMINI_API_KEY is not configured.",
        503,
        ErrorCode.INTERNAL_ERROR
      );
    }

    const { modelId, resourceName } = normalizeModelResourceName(
      options?.model ?? env.GEMINI_EMBEDDING_MODEL
    );
    const dimensions = options?.dimensions ?? env.GEMINI_EMBEDDING_DIMENSIONS;

    if (
      !Number.isInteger(dimensions) ||
      dimensions < MIN_EMBEDDING_DIMENSIONS ||
      dimensions > MAX_EMBEDDING_DIMENSIONS
    ) {
      throw AppError.badRequest(
        `GEMINI_EMBEDDING_DIMENSIONS must be an integer between ${MIN_EMBEDDING_DIMENSIONS} and ${MAX_EMBEDDING_DIMENSIONS}.`
      );
    }

    return { apiKey, modelId, resourceName, dimensions };
  }

  getConfiguredModel(): string {
    return normalizeModelResourceName(env.GEMINI_EMBEDDING_MODEL).modelId;
  }

  getConfiguredDimensions(): number {
    return env.GEMINI_EMBEDDING_DIMENSIONS;
  }

  private async postGeminiJson<T>(
    endpoint: string,
    apiKey: string,
    body: unknown,
    timeoutMs: number,
    externalSignal?: AbortSignal
  ): Promise<{ ok: boolean; status: number; data: T | null }> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
      try {
        const signal = externalSignal ?? AbortSignal.timeout(timeoutMs);
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(body),
          signal,
        });

        const data = (await response.json().catch(() => null)) as T | null;

        if (response.ok) {
          return { ok: true, status: response.status, data };
        }

        if (
          attempt < MAX_RETRY_ATTEMPTS &&
          isRetryableStatus(response.status) &&
          !externalSignal?.aborted
        ) {
          await sleep(
            computeRetryDelayMs(
              attempt,
              response.headers.get("retry-after"),
              response.status
            )
          );
          continue;
        }

        return { ok: false, status: response.status, data };
      } catch (err) {
        lastError = err;
        if (externalSignal?.aborted || attempt >= MAX_RETRY_ATTEMPTS) {
          break;
        }
        await sleep(computeRetryDelayMs(attempt, null));
      }
    }

    const message =
      lastError instanceof Error ? lastError.message : "Network error";
    throw new AppError(
      `Gemini embedding request failed (${message}).`,
      502,
      ErrorCode.INTERNAL_ERROR
    );
  }

  async embedText(
    text: string,
    options?: EmbedTextOptions
  ): Promise<number[]> {
    const trimmed = text.trim();
    if (!trimmed) {
      throw AppError.validation("Cannot generate an embedding for empty text.");
    }

    const { apiKey, modelId, resourceName, dimensions } = this.getConfig(options);
    const endpoint = `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(modelId)}:embedContent`;

    const requestPayload: Record<string, unknown> = {
      model: resourceName,
      content: {
        parts: [{ text: trimmed }],
      },
      outputDimensionality: dimensions,
    };

    if (options?.taskType) {
      requestPayload.taskType = options.taskType;
    }
    if (options?.taskType === "RETRIEVAL_DOCUMENT" && options.title?.trim()) {
      requestPayload.title = options.title.trim().slice(0, 200);
    }

    const result = await this.postGeminiJson<GeminiSingleEmbedResponse>(
      endpoint,
      apiKey,
      requestPayload,
      15000,
      options?.signal
    );

    if (!result.ok) {
      const upstreamMessage =
        result.data?.error?.message ?? `HTTP ${result.status}`;
      throw new AppError(
        `Gemini embedding request failed (${upstreamMessage}).`,
        result.status === 429 ? 429 : 502,
        result.status === 429
          ? ErrorCode.RATE_LIMIT_EXCEEDED
          : ErrorCode.INTERNAL_ERROR
      );
    }

    return validateEmbeddingVector(result.data?.embedding?.values, dimensions);
  }

  async embedBatch(
    texts: readonly string[],
    options?: EmbedTextOptions
  ): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const cleanedTexts = texts.map((t) => t.trim());
    if (cleanedTexts.some((t) => t.length === 0)) {
      throw AppError.validation(
        "Embedding batch cannot contain empty text items."
      );
    }

    // Deduplicate identical strings within the batch to save Gemini quota.
    const uniqueTexts: string[] = [];
    const textToUniqueIndex = new Map<string, number>();
    const originalToUniqueIndex: number[] = [];

    for (const item of cleanedTexts) {
      let uniqueIdx = textToUniqueIndex.get(item);
      if (uniqueIdx === undefined) {
        uniqueIdx = uniqueTexts.length;
        uniqueTexts.push(item);
        textToUniqueIndex.set(item, uniqueIdx);
      }
      originalToUniqueIndex.push(uniqueIdx);
    }

    const { apiKey, modelId, resourceName, dimensions } = this.getConfig(options);
    const endpoint = `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(modelId)}:batchEmbedContents`;

    const uniqueVectors: number[][] = [];
    for (let offset = 0; offset < uniqueTexts.length; offset += MAX_BATCH_REQUESTS) {
      const slice = uniqueTexts.slice(offset, offset + MAX_BATCH_REQUESTS);
      const requests = slice.map((item) => {
        const entry: Record<string, unknown> = {
          model: resourceName,
          content: {
            parts: [{ text: item }],
          },
          outputDimensionality: dimensions,
        };
        if (options?.taskType) {
          entry.taskType = options.taskType;
        }
        return entry;
      });

      const result = await this.postGeminiJson<GeminiBatchEmbedResponse>(
        endpoint,
        apiKey,
        { requests },
        30000,
        options?.signal
      );

      if (!result.ok) {
        const upstreamMessage =
          result.data?.error?.message ?? `HTTP ${result.status}`;
        throw new AppError(
          `Gemini batch embedding request failed (${upstreamMessage}).`,
          result.status === 429 ? 429 : 502,
          result.status === 429
            ? ErrorCode.RATE_LIMIT_EXCEEDED
            : ErrorCode.INTERNAL_ERROR
        );
      }

      const returned = result.data?.embeddings;
      if (!Array.isArray(returned) || returned.length !== slice.length) {
        throw new AppError(
          `Gemini batch embedding count mismatch: expected ${slice.length}, received ${Array.isArray(returned) ? returned.length : 0}.`,
          502,
          ErrorCode.INTERNAL_ERROR
        );
      }

      for (const embedding of returned) {
        uniqueVectors.push(
          validateEmbeddingVector(embedding.values, dimensions)
        );
      }
    }

    return originalToUniqueIndex.map((uniqueIdx) => uniqueVectors[uniqueIdx]);
  }
}

export const embeddingService = new EmbeddingService();
