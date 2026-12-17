/**
 * Document-aware chunking utilities tuned to stay safely inside Gemini's
 * 2,048-token embedding window (`gemini-embedding-001`) while preserving
 * paragraph, sentence, and entity context across chunk boundaries.
 */

export interface RagChunkOptions {
  maxChars: number;
  overlapChars: number;
  contextHeader?: string;
}

export interface TextChunk {
  index: number;
  content: string;
}

export const DEFAULT_CHUNK_OPTIONS: RagChunkOptions = {
  maxChars: 1000,
  overlapChars: 160,
};

function findNaturalBreakPoint(
  text: string,
  start: number,
  hardEnd: number
): number {
  const minAcceptedBreak = start + Math.floor((hardEnd - start) * 0.55);

  const paragraphBreak = text.lastIndexOf("\n\n", hardEnd);
  if (paragraphBreak >= minAcceptedBreak) {
    return paragraphBreak + 2;
  }

  const lineBreak = text.lastIndexOf("\n", hardEnd);
  if (lineBreak >= minAcceptedBreak) {
    return lineBreak + 1;
  }

  const windowSlice = text.slice(minAcceptedBreak, hardEnd);
  const sentenceMatch = windowSlice.match(/.*[.!?](?:\s|$)/);
  if (sentenceMatch && sentenceMatch[0].length > 0) {
    return minAcceptedBreak + sentenceMatch[0].length;
  }

  const spaceBreak = text.lastIndexOf(" ", hardEnd);
  if (spaceBreak >= minAcceptedBreak) {
    return spaceBreak + 1;
  }

  return hardEnd;
}

/**
 * Splits normalized text along paragraph -> line -> sentence -> word boundaries
 * with configurable overlap and optional header prepended to every chunk.
 */
export function splitTextIntoChunks(
  text: string,
  options: Partial<RagChunkOptions> = {}
): TextChunk[] {
  const normalized = text.trim();
  if (!normalized) return [];

  const header = options.contextHeader?.trim();
  const maxBodyChars = Math.max(
    180,
    (options.maxChars ?? DEFAULT_CHUNK_OPTIONS.maxChars) -
      (header ? header.length + 2 : 0)
  );
  const overlapChars = Math.min(
    Math.max(0, options.overlapChars ?? DEFAULT_CHUNK_OPTIONS.overlapChars),
    Math.floor(maxBodyChars * 0.4)
  );

  const chunks: TextChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < normalized.length) {
    const hardEnd = Math.min(start + maxBodyChars, normalized.length);
    const end =
      hardEnd < normalized.length
        ? findNaturalBreakPoint(normalized, start, hardEnd)
        : hardEnd;

    const bodySlice = normalized.slice(start, end).trim();
    if (bodySlice.length > 0) {
      const content = header ? `${header}\n${bodySlice}` : bodySlice;
      chunks.push({ index, content });
      index += 1;
    }

    if (end >= normalized.length) {
      break;
    }

    const nextStart = Math.max(start + 1, end - overlapChars);
    start = nextStart;
  }

  return chunks;
}
