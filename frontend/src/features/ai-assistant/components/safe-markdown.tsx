"use client";

import * as React from "react";
import Link from "next/link";

interface SafeMarkdownProps {
  content: string;
  onLinkClick?: () => void;
}

function isSafeInternalHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

function isSafeExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

function renderInline(
  text: string,
  onLinkClick?: () => void
): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]\n]+\]\([^)\n]+\)|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    keyCounter += 1;
    const key = `tok-${keyCounter}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-background/80 px-1 py-0.5 font-mono text-[11.5px] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]\n]+)\]\(([^)\n]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1];
        const href = linkMatch[2].trim();
        if (isSafeInternalHref(href)) {
          nodes.push(
            <Link
              key={key}
              href={href}
              onClick={onLinkClick}
              className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
            >
              {label}
            </Link>
          );
        } else if (isSafeExternalHref(href)) {
          nodes.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
            >
              {label}
            </a>
          );
        } else {
          // Reject unsafe schemes such as javascript: or data:
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const cells = splitTableCells(line);
  return (
    cells.length >= 2 &&
    cells.every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

/**
 * Pure React Markdown renderer (no `dangerouslySetInnerHTML`) supporting headings,
 * paragraphs, bold/italic, inline code, fenced code blocks, ordered/unordered lists,
 * blockquotes, tables, and safe internal/HTTPS links.
 */
export function SafeMarkdown({ content, onLinkClick }: SafeMarkdownProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  const nextKey = (prefix: string) => {
    blockKey += 1;
    return `${prefix}-${blockKey}`;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (/^```/.test(line.trim())) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        i += 1;
      }
      blocks.push(
        <pre
          key={nextKey("pre")}
          className="my-1.5 overflow-x-auto rounded-lg border border-border bg-background/90 p-2.5 font-mono text-[11.5px] leading-relaxed text-foreground"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Markdown table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={nextKey("table")}
          className="my-1.5 overflow-x-auto rounded-lg border border-border bg-background/80"
        >
          <table className="w-full border-collapse text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-border bg-muted/60">
                {headers.map((header, idx) => (
                  <th
                    key={`th-${idx}`}
                    className="px-2.5 py-1.5 font-semibold text-foreground"
                  >
                    {renderInline(header, onLinkClick)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIdx) => (
                <tr
                  key={`tr-${rowIdx}`}
                  className="border-b border-border/60 last:border-b-0"
                >
                  {headers.map((_, colIdx) => (
                    <td key={`td-${rowIdx}-${colIdx}`} className="px-2.5 py-1.5 align-top">
                      {renderInline(row[colIdx] ?? "", onLinkClick)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClass =
        level === 1
          ? "text-sm font-bold text-foreground mt-1"
          : level === 2
            ? "text-[13.5px] font-semibold text-foreground mt-1"
            : "text-[13px] font-semibold text-foreground mt-0.5";
      blocks.push(
        <p key={nextKey("h")} className={headingClass}>
          {renderInline(text, onLinkClick)}
        </p>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line.trim())) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={nextKey("bq")}
          className="my-1 border-l-2 border-primary/50 pl-2.5 text-muted-foreground italic"
        >
          {renderInline(quoteLines.join(" "), onLinkClick)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={nextKey("ul")} className="my-1 list-disc space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={`li-${idx}`}>{renderInline(item, onLinkClick)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={nextKey("ol")} className="my-1 list-decimal space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={`oli-${idx}`}>{renderInline(item, onLinkClick)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (gather contiguous normal lines)
    const paraLines: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !/^```/.test(lines[i].trim()) &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(
        lines[i].includes("|") &&
        i + 1 < lines.length &&
        isTableSeparatorLine(lines[i + 1])
      )
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p key={nextKey("p")} className="leading-relaxed">
        {renderInline(paraLines.join(" "), onLinkClick)}
      </p>
    );
  }

  return <div className="space-y-1.5 break-words">{blocks}</div>;
}
