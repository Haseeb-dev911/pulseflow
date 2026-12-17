import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { DocClassification } from "../types/rag.types.js";

export interface DocumentationManifestEntry {
  sourcePath: string;
  title: string;
  featureModule: string;
  classification: DocClassification;
  reason: string;
}

export interface DiscoveredProductDocument {
  sourcePath: string;
  sourceId: string;
  title: string;
  featureModule: string;
  classification: DocClassification;
  markdownContent: string;
  updatedAt: Date;
}

/**
 * Controlled PulseFlow Markdown documentation manifest.
 *
 * Security & privacy policy:
 * - Only approved user-facing product & feature docs (`PUBLIC_PRODUCT`) are eligible for ingestion.
 * - Architecture internals, security audits, database schemas, deployment configs, environment variable
 *   guides, credentials, changelogs, and RAG design docs (`INTERNAL_ENGINEERING`) are explicitly excluded.
 * - Any unlisted file, `.env`, secret, or source code file is excluded by default.
 */
export const CONTROLLED_DOC_MANIFEST: readonly DocumentationManifestEntry[] = [
  // ---- Approved Public PulseFlow Product Knowledge ----
  {
    sourcePath: "backend/PROJECT_DOCS/PROJECT_OVERVIEW.md",
    title: "PulseFlow Platform Overview & Core Capabilities",
    featureModule: "Platform Overview",
    classification: "PUBLIC_PRODUCT",
    reason: "Describes core product purpose, hierarchy, RBAC, and collaboration features.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/FEATURES.md",
    title: "PulseFlow Backend Feature Inventory",
    featureModule: "Core Features",
    classification: "PUBLIC_PRODUCT",
    reason: "Documents implemented PulseFlow user workflows, modules, and capabilities.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/INVITATION_FLOW.md",
    title: "Workspace Invitations & Member Onboarding",
    featureModule: "Invitations & Roles",
    classification: "PUBLIC_PRODUCT",
    reason: "Explains inviting workspace members, roles, custom tags, and acceptance workflow.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/RECURRING_TASKS_IMPLEMENTATION_REPORT.md",
    title: "Recurring Tasks Feature Guide",
    featureModule: "Recurring Tasks",
    classification: "PUBLIC_PRODUCT",
    reason: "Explains daily/weekly/monthly/yearly/custom schedules, edit scopes, and calendar previews.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/TEMPLATES_IMPLEMENTATION_REPORT.md",
    title: "Task & Project Templates Feature Guide",
    featureModule: "Task & Project Templates",
    classification: "PUBLIC_PRODUCT",
    reason: "Explains saving and applying reusable task blueprints and full Space/Folder/List templates.",
  },
  {
    sourcePath: "frontend/PROJECT_DOCS/PROJECT_OVERVIEW.md",
    title: "PulseFlow Web App Overview",
    featureModule: "Workspace UI",
    classification: "PUBLIC_PRODUCT",
    reason: "Explains user-facing workspace shell, hierarchy navigation, and views.",
  },
  {
    sourcePath: "frontend/PROJECT_DOCS/FEATURES.md",
    title: "PulseFlow Workspace Feature Matrix",
    featureModule: "Feature Matrix",
    classification: "PUBLIC_PRODUCT",
    reason: "Summarizes all 20 user-facing frontend modules including My Tasks, Inbox, Time Tracking, Docs, Goals, Forms, and Whiteboards.",
  },
  {
    sourcePath: "frontend/PROJECT_DOCS/PHASE_06_MULTI_VIEW_TASK_ENGINES.md",
    title: "Multi-View Task Engines (Kanban, Calendar & Timeline)",
    featureModule: "Task Views",
    classification: "PUBLIC_PRODUCT",
    reason: "Explains List, Kanban Board, Calendar, and Gantt Timeline views and drag interactions.",
  },
  {
    sourcePath: "frontend/PROJECT_DOCS/PHASE_07_ADVANCED_MODULES.md",
    title: "Docs, Goals, Forms & Whiteboards Guide",
    featureModule: "Collaboration Modules",
    classification: "PUBLIC_PRODUCT",
    reason: "Explains Docs rich text editor, Goals & OKRs, Forms builder & public links, and infinite Whiteboards.",
  },

  // ---- Internal Engineering Documentation (Strictly Excluded from Chatbot Retrieval) ----
  {
    sourcePath: "README.md",
    title: "Repository Root README",
    featureModule: "Internal Repo",
    classification: "INTERNAL_ENGINEERING",
    reason: "Contains merge/dev setup details and outdated prototype pointers.",
  },
  {
    sourcePath: "frontend/README.md",
    title: "Frontend Dev Setup",
    featureModule: "Internal Repo",
    classification: "INTERNAL_ENGINEERING",
    reason: "Developer setup only.",
  },
  {
    sourcePath: "frontend/AGENTS.md",
    title: "Frontend Agent Rules",
    featureModule: "Internal Tooling",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal engineering workflow instructions.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/AI_CONTEXT.md",
    title: "Internal AI Context",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal code navigation notes.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/API_REFERENCE.md",
    title: "Internal API Reference",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal endpoint/middleware specifications.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/ARCHITECTURE.md",
    title: "Internal Backend Architecture",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal backend code architecture.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/AUTHENTICATION.md",
    title: "Authentication Implementation Internals",
    featureModule: "Security",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal cookie/token/rotation implementation details.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/CHANGELOG.md",
    title: "Backend Changelog",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal development changelog.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/DATABASE_DESIGN.md",
    title: "Database Design Internals",
    featureModule: "Database",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal MongoDB schema and index design.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/DATA_MODELS.md",
    title: "Backend Data Models",
    featureModule: "Database",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal Mongoose schema details.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/DECISIONS.md",
    title: "Architecture Decisions",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal engineering ADR decisions.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/DEPLOYMENT.md",
    title: "Deployment Guide",
    featureModule: "Operations",
    classification: "INTERNAL_ENGINEERING",
    reason: "Deployment & infrastructure configuration.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/ENVIRONMENT_VARIABLES.md",
    title: "Environment Variables Reference",
    featureModule: "Operations",
    classification: "INTERNAL_ENGINEERING",
    reason: "Environment secret/variable definitions.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/GLOBAL_SEARCH_COMMAND_CENTER_AUDIT.md",
    title: "Global Search Audit",
    featureModule: "Engineering Audit",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal security/codebase audit.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/PERFORMANCE.md",
    title: "Performance Engineering Guide",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal caching/indexing tuning.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/PHASE_CUSTOM_TAGS_AND_AUTOMATIONS.md",
    title: "Custom Tags & Automations Phase Report",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal automation engine & regression audit.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/PROGRESS.md",
    title: "Engineering Progress Log",
    featureModule: "Engineering",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal milestone tracking.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/RBAC.md",
    title: "RBAC Security Internals",
    featureModule: "Security",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal authorization implementation details.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/RELATIONSHIPS.md",
    title: "Entity Relationships",
    featureModule: "Database",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal foreign key references.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/SECURITY.md",
    title: "Security Internals",
    featureModule: "Security",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal threat model & middleware specifics.",
  },
  {
    sourcePath: "backend/PROJECT_DOCS/TESTING.md",
    title: "Testing Guide",
    featureModule: "QA",
    classification: "INTERNAL_ENGINEERING",
    reason: "Internal Vitest/Supertest details.",
  },
];

const MANIFEST_BY_PATH = new Map<string, DocumentationManifestEntry>(
  CONTROLLED_DOC_MANIFEST.map((entry) => [
    entry.sourcePath.replace(/\\/g, "/"),
    entry,
  ])
);

export function resolveRepoRoot(explicitRoot?: string): string {
  if (explicitRoot) {
    return path.resolve(explicitRoot);
  }
  const cwd = process.cwd();
  const baseName = path.basename(cwd).toLowerCase();
  if (baseName === "backend" || baseName === "frontend") {
    return path.resolve(cwd, "..");
  }
  return cwd;
}

export function deterministicDocSourceId(sourcePath: string): string {
  return crypto
    .createHash("sha256")
    .update(`PRODUCT_DOC:${sourcePath.replace(/\\/g, "/")}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Strips developer-only implementation blocks (file-list inventories, `.env` lines,
 * test-count boilerplate) from approved feature reports so ingested product chunks
 * focus on PulseFlow functionality without leaking local file paths or env details.
 */
export function sanitizePublicProductMarkdown(rawMarkdown: string): string {
  const lines = rawMarkdown.replace(/\r\n?/g, "\n").split("\n");
  const filtered: string[] = [];
  let skipSection = false;
  let skipHeadingLevel = 0;

  for (const line of lines) {
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line.trim());
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();

      if (skipSection && level <= skipHeadingLevel) {
        skipSection = false;
      }

      if (
        /^(files created|files modified|backend created|frontend created|database design|database schema|api endpoints|api contract|tests performed|verification|known limitations|remaining work|technology stack|deployment|environment variables)/i.test(
          headingText
        )
      ) {
        skipSection = true;
        skipHeadingLevel = level;
        continue;
      }
    }

    if (skipSection) {
      continue;
    }

    // Never ingest lines referencing .env files, local credentials, or conflict markers
    if (
      /backend\/\.env|\.env\.example|CLOUDINARY_|GEMINI_API_KEY|MONGODB_URI|JWT_|COOKIE_SECRET|<<<<<<<|=======|>>>>>>>/i.test(
        line
      )
    ) {
      continue;
    }

    filtered.push(line);
  }

  return filtered.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

async function listMarkdownRelativePaths(
  rootDir: string,
  subDir: string
): Promise<string[]> {
  const fullDir = path.join(rootDir, subDir);
  const collected: string[] = [];

  async function walk(current: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(abs);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        collected.push(path.relative(rootDir, abs).replace(/\\/g, "/"));
      }
    }
  }

  await walk(fullDir);
  return collected;
}

export interface DiscoveryResult {
  discoveredTotal: number;
  publicApprovedDocs: DiscoveredProductDocument[];
  internalExcludedPaths: string[];
}

export async function discoverPulseFlowDocumentation(
  repoRootOverride?: string
): Promise<DiscoveryResult> {
  const repoRoot = resolveRepoRoot(repoRootOverride);

  const [backendDocs, frontendDocs] = await Promise.all([
    listMarkdownRelativePaths(repoRoot, "backend/PROJECT_DOCS"),
    listMarkdownRelativePaths(repoRoot, "frontend/PROJECT_DOCS"),
  ]);

  const rootCandidates = ["README.md", "frontend/README.md", "frontend/AGENTS.md"];
  const allRelativePaths = new Set<string>([
    ...backendDocs,
    ...frontendDocs,
  ]);

  for (const candidate of rootCandidates) {
    try {
      await fs.access(path.join(repoRoot, candidate));
      allRelativePaths.add(candidate);
    } catch {
      // ignore missing optional root doc
    }
  }

  const publicApprovedDocs: DiscoveredProductDocument[] = [];
  const internalExcludedPaths: string[] = [];

  for (const relPath of Array.from(allRelativePaths).sort()) {
    const manifestEntry = MANIFEST_BY_PATH.get(relPath);
    if (!manifestEntry || manifestEntry.classification !== "PUBLIC_PRODUCT") {
      internalExcludedPaths.push(relPath);
      continue;
    }

    const absPath = path.join(repoRoot, relPath);
    const [rawContent, stat] = await Promise.all([
      fs.readFile(absPath, "utf8"),
      fs.stat(absPath),
    ]);

    const cleanedMarkdown = sanitizePublicProductMarkdown(rawContent);
    if (!cleanedMarkdown) {
      internalExcludedPaths.push(relPath);
      continue;
    }

    publicApprovedDocs.push({
      sourcePath: relPath,
      sourceId: deterministicDocSourceId(relPath),
      title: manifestEntry.title,
      featureModule: manifestEntry.featureModule,
      classification: "PUBLIC_PRODUCT",
      markdownContent: cleanedMarkdown,
      updatedAt: stat.mtime,
    });
  }

  return {
    discoveredTotal: allRelativePaths.size,
    publicApprovedDocs,
    internalExcludedPaths,
  };
}
