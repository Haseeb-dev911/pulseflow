import crypto from "node:crypto";

const HTML_ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

function decodeBasicHtmlEntities(value: string): string {
  return value.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp|#39);/gi,
    (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity
  );
}

function stripControlChars(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 0 || code === 8 || code === 11 || code === 12) {
      continue;
    }
    out += value[i];
  }
  return out;
}

/**
 * Collapses noisy spacing while preserving meaningful paragraph breaks.
 */
export function normalizeWhitespace(raw: string): string {
  return stripControlChars(raw)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Converts HTML / Tiptap markup or Markdown into readable plain text for RAG chunking.
 */
export function cleanTextForRag(raw: string): string {
  if (!raw) return "";
  const withBlockBreaks = raw
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr|pre)>/gi, "\n\n")
    .replace(/<(?:br|hr)\s*\/?>/gi, "\n")
    .replace(/<(?:li)[^>]*>/gi, "\n- ");
  const stripped = withBlockBreaks.replace(/<[^>]+>/g, " ");
  const decoded = decodeBasicHtmlEntities(stripped);
  return normalizeWhitespace(decoded);
}

/**
 * Computes a deterministic SHA-256 hash over normalized text to detect content changes
 * and skip redundant Gemini embedding requests during incremental updates.
 */
export function computeContentHash(title: string, content: string): string {
  return crypto
    .createHash("sha256")
    .update(`${title.trim()}\n${content.trim()}`)
    .digest("hex");
}
