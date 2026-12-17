import { splitTextIntoChunks, type TextChunk } from "./chunker.util.js";
import { normalizeWhitespace } from "./text-cleaner.util.js";

export interface MarkdownSectionChunk extends TextChunk {
  heading: string;
}

interface ParsedSection {
  heading: string;
  body: string;
}

/**
 * Splits Markdown by top-level and nested headings while keeping fenced code blocks
 * intact (so `#` comments inside code fences do not split sections falsely).
 */
export function parseMarkdownSections(
  markdown: string,
  docTitle: string
): ParsedSection[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const sections: ParsedSection[] = [];

  const headingStack: string[] = [];
  let currentBody: string[] = [];
  let inCodeFence = false;

  const flushSection = () => {
    const joined = normalizeWhitespace(currentBody.join("\n"));
    if (joined.length > 0) {
      const heading =
        headingStack.length > 0 ? headingStack.join(" > ") : docTitle;
      sections.push({ heading, body: joined });
    }
    currentBody = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      currentBody.push(line);
      continue;
    }

    if (!inCodeFence) {
      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
      if (headingMatch) {
        flushSection();
        const level = headingMatch[1].length;
        const text = headingMatch[2].replace(/`/g, "").trim();
        headingStack.length = Math.max(0, level - 1);
        headingStack[level - 1] = text;
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        continue;
      }
    }

    currentBody.push(line);
  }

  flushSection();
  return sections;
}

/**
 * Chunks Markdown documentation along section boundaries (preserving tables, lists,
 * and code blocks where possible) and prefixes each chunk with `[docTitle > heading]`.
 */
export function chunkMarkdownDocument(params: {
  title: string;
  featureModule: string;
  markdown: string;
  maxChars?: number;
  overlapChars?: number;
}): MarkdownSectionChunk[] {
  const { title, featureModule, markdown } = params;
  const maxChars = params.maxChars ?? 1100;
  const overlapChars = params.overlapChars ?? 140;

  const sections = parseMarkdownSections(markdown, title);
  const allChunks: MarkdownSectionChunk[] = [];
  let runningIndex = 0;

  for (const section of sections) {
    const header = `[PulseFlow Product Docs · ${featureModule}] ${title} — ${section.heading}`;
    const pieces = splitTextIntoChunks(section.body, {
      contextHeader: header,
      maxChars,
      overlapChars,
    });

    for (const piece of pieces) {
      allChunks.push({
        index: runningIndex,
        content: piece.content,
        heading: section.heading,
      });
      runningIndex += 1;
    }
  }

  return allChunks;
}
