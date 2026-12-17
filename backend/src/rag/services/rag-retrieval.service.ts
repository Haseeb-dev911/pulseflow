import mongoose from "mongoose";
import { DocumentModel } from "../../modules/documents/document.model.js";
import { GoalModel } from "../../modules/goals/goal.model.js";
import {
  assertSpaceAccess,
  getVisibleSpaceIds,
} from "../../modules/spaces/space.service.js";
import { TaskModel } from "../../modules/tasks/task.model.js";
import { TeamModel } from "../../modules/teams/team.model.js";
import { hasPermission } from "../../shared/constants/rbac.js";
import {
  PULSEFLOW_GUEST_SYSTEM_PROMPT,
} from "../prompts/guest-knowledge.js";
import {
  PULSEFLOW_RAG_SYSTEM_PROMPT,
  buildGroundedUserPrompt,
  buildGuestUserPrompt,
} from "../prompts/system-prompts.js";
import { ragVectorRepository } from "../repositories/rag-vector.repository.js";
import {
  SYSTEM_PRODUCT_DOC_WORKSPACE_ID,
  type RagAclContext,
  type RagChatRequest,
  type RagChatResponse,
  type RagCitation,
  type RagConversationTurn,
  type RagGuestChatRequest,
  type RagGuestChatResponse,
  type RagQueryMode,
  type RagRetrievedChunk,
  type RagSourceType,
} from "../types/rag.types.js";
import { embeddingService } from "./embedding.service.js";
import { geminiService } from "./gemini.service.js";
import {
  PULSEFLOW_REDIRECT_MESSAGE,
  ragGuardrailService,
} from "./rag-guardrail.service.js";
import { ragStructuredQueryService } from "./rag-structured-query.service.js";

const STRUCTURED_PATTERN =
  /\b(how many|count|total|assigned to me|my tasks|my pending|pending tasks|overdue|due today|due this week|in progress|working on|blocked|blocker|blockers|highest priority|prioritize|task status|current status|how many projects|my projects|show my|list my|workload)\b/i;

const SEMANTIC_PATTERN =
  /\b(explain|summarize|summary|what does|how do|how does|architecture|documentation|document|design|decision|notes|why did|template|templates|dependency|dependencies|comment|comments|discussion|kanban|calendar|timeline|goal|goals|form|forms|whiteboard|recurring|rbac|permission)\b/i;

export function classifyQueryIntent(
  message: string
): Exclude<RagQueryMode, "GUEST" | "GUARDRAIL"> {
  const isStructured = STRUCTURED_PATTERN.test(message);
  const isSemantic = SEMANTIC_PATTERN.test(message);

  if (isStructured && isSemantic) return "HYBRID";
  if (isStructured) return "STRUCTURED";
  return "RAG";
}

function getPermittedWorkspaceSourceTypes(acl: RagAclContext): RagSourceType[] {
  const allowed: RagSourceType[] = [];
  if (hasPermission(acl, "task:view")) {
    allowed.push("TASK", "TASK_COMMENT");
  }
  if (hasPermission(acl, "doc:view")) {
    allowed.push("DOCUMENT", "DOC_COMMENT", "WHITEBOARD");
  }
  if (hasPermission(acl, "goal:view")) {
    allowed.push("GOAL");
  }
  if (hasPermission(acl, "space:view")) {
    allowed.push("SPACE");
  }
  return allowed;
}

function isApprovedPublicProductChunk(chunk: RagRetrievedChunk): boolean {
  return (
    chunk.workspaceId === SYSTEM_PRODUCT_DOC_WORKSPACE_ID &&
    chunk.sourceType === "PRODUCT_DOC" &&
    chunk.visibility === "PUBLIC_PRODUCT" &&
    chunk.docClassification === "PUBLIC_PRODUCT" &&
    !chunk.isArchived
  );
}

function buildProductDocHref(chunk: RagRetrievedChunk): string {
  const mod = (chunk.featureModule ?? "").toLowerCase();
  const src = (chunk.sourcePath ?? "").toLowerCase();
  if (mod.includes("task view") || src.includes("multi_view")) return "/spaces";
  if (mod.includes("template")) return "/templates";
  if (mod.includes("recurring") || mod.includes("task")) return "/my-tasks";
  if (mod.includes("invitation")) return "/people";
  if (mod.includes("collaboration")) return "/docs";
  return "/dashboard";
}

function buildCitationHref(chunk: RagRetrievedChunk): string {
  switch (chunk.sourceType) {
    case "DOCUMENT":
      return `/docs?docId=${chunk.sourceId}`;
    case "DOC_COMMENT":
      return chunk.parentSourceId
        ? `/docs?docId=${chunk.parentSourceId}`
        : "/docs";
    case "TASK":
      return `/my-tasks?taskId=${chunk.sourceId}`;
    case "TASK_COMMENT":
      return chunk.parentSourceId
        ? `/my-tasks?taskId=${chunk.parentSourceId}`
        : "/my-tasks";
    case "GOAL":
      return "/goals";
    case "SPACE":
      return "/spaces";
    case "WHITEBOARD":
      return "/whiteboards";
    case "PRODUCT_DOC":
      return buildProductDocHref(chunk);
  }
}

function toSnippet(content: string): string {
  const cleaned = content.replace(/\s+/g, " ").trim();
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

/**
 * Permission-aware RAG retrieval and Gemini orchestration service.
 * Conversation turns remain ephemeral (supplied via request history and never stored in MongoDB)
 * to minimize retention of user prompts and workspace answers.
 */
export class RagRetrievalService {
  async retrieveAuthorizedChunks(
    acl: RagAclContext,
    request: RagChatRequest
  ): Promise<RagRetrievedChunk[]> {
    const canManageWorkspace = hasPermission(acl, "workspace:manage");

    if (request.scope?.spaceId) {
      await assertSpaceAccess(
        acl.workspaceId,
        request.scope.spaceId,
        acl.userId,
        canManageWorkspace
      );
    }

    const permittedWorkspaceTypes = getPermittedWorkspaceSourceTypes(acl);
    const requestedTypes = request.scope?.sourceTypes;
    const allowedWorkspaceTypes =
      requestedTypes && requestedTypes.length > 0
        ? requestedTypes.filter((t) => permittedWorkspaceTypes.includes(t))
        : permittedWorkspaceTypes;

    const wantsProductDocs =
      !request.scope?.spaceId &&
      (!requestedTypes ||
        requestedTypes.length === 0 ||
        requestedTypes.includes("PRODUCT_DOC"));

    if (allowedWorkspaceTypes.length === 0 && !wantsProductDocs) {
      return [];
    }

    const queryEmbedding = await embeddingService.embedText(request.message, {
      taskType: "RETRIEVAL_QUERY",
    });

    const [workspaceCandidates, productDocCandidates] = await Promise.all([
      allowedWorkspaceTypes.length > 0
        ? ragVectorRepository.vectorSearch({
            workspaceId: acl.workspaceId,
            queryEmbedding,
            limit: 24,
            numCandidates: 80,
            allowedSourceTypes: allowedWorkspaceTypes,
            spaceId: request.scope?.spaceId,
          })
        : Promise.resolve([]),
      wantsProductDocs
        ? ragVectorRepository.vectorSearch({
            workspaceId: SYSTEM_PRODUCT_DOC_WORKSPACE_ID,
            queryEmbedding,
            limit: 4,
            numCandidates: 24,
            allowedSourceTypes: ["PRODUCT_DOC"],
          })
        : Promise.resolve([]),
    ]);

    const verifiedWorkspace =
      workspaceCandidates.length > 0
        ? await this.verifyChunksAuthorization(
            acl,
            canManageWorkspace,
            workspaceCandidates
          )
        : [];

    const verifiedProductDocs = productDocCandidates.filter(
      isApprovedPublicProductChunk
    );

    const workspaceTake = verifiedWorkspace.slice(0, 6);
    const productBudget = Math.max(0, 8 - workspaceTake.length);
    return [
      ...workspaceTake,
      ...verifiedProductDocs.slice(0, productBudget),
    ];
  }

  /**
   * Authoritative Stage-2 ACL gate: validates every candidate vector hit against live
   * PulseFlow MongoDB documents so deleted, archived, unassigned, private-space,
   * or private-doc/goal items can never leak even if stale vectors exist.
   */
  private async verifyChunksAuthorization(
    acl: RagAclContext,
    canManageWorkspace: boolean,
    chunks: readonly RagRetrievedChunk[]
  ): Promise<RagRetrievedChunk[]> {
    const visibleSpaceIds = new Set(
      await getVisibleSpaceIds(acl.workspaceId, acl.userId, canManageWorkspace, {
        isArchived: false,
      })
    );

    const workspaceObjId = new mongoose.Types.ObjectId(acl.workspaceId);
    const taskIds = new Set<string>();
    const docIds = new Set<string>();
    const goalIds = new Set<string>();

    for (const chunk of chunks) {
      if (chunk.workspaceId !== acl.workspaceId || chunk.isArchived) {
        continue;
      }
      if (chunk.sourceType === "TASK") {
        taskIds.add(chunk.sourceId);
      } else if (chunk.sourceType === "TASK_COMMENT" && chunk.parentSourceId) {
        taskIds.add(chunk.parentSourceId);
      } else if (chunk.sourceType === "DOCUMENT") {
        docIds.add(chunk.sourceId);
      } else if (chunk.sourceType === "DOC_COMMENT" && chunk.parentSourceId) {
        docIds.add(chunk.parentSourceId);
      } else if (chunk.sourceType === "GOAL") {
        goalIds.add(chunk.sourceId);
      }
    }

    const [tasks, docs, goals, teams] = await Promise.all([
      taskIds.size > 0
        ? TaskModel.find({
            _id: { $in: Array.from(taskIds) },
            workspaceId: workspaceObjId,
            isArchived: { $ne: true },
          })
            .select({ _id: 1, spaceId: 1, assigneeIds: 1, reporterId: 1 })
            .lean()
            .exec()
        : Promise.resolve([]),
      docIds.size > 0
        ? DocumentModel.find({
            _id: { $in: Array.from(docIds) },
            workspaceId: workspaceObjId,
            isArchived: { $ne: true },
          })
            .select({ _id: 1, spaceId: 1, visibility: 1, authorId: 1, collaboratorIds: 1 })
            .lean()
            .exec()
        : Promise.resolve([]),
      goalIds.size > 0
        ? GoalModel.find({
            _id: { $in: Array.from(goalIds) },
            workspaceId: workspaceObjId,
            isArchived: { $ne: true },
          })
            .select({ _id: 1, spaceId: 1, visibility: 1, ownerId: 1, memberIds: 1, teamId: 1 })
            .lean()
            .exec()
        : Promise.resolve([]),
      goalIds.size > 0 && !canManageWorkspace
        ? TeamModel.find({
            workspaceId: workspaceObjId,
            $or: [{ leadId: acl.userId }, { memberIds: acl.userId }],
          })
            .select({ _id: 1 })
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);

    const taskById = new Map(tasks.map((t) => [t._id.toString(), t]));
    const docById = new Map(docs.map((d) => [d._id.toString(), d]));
    const goalById = new Map(goals.map((g) => [g._id.toString(), g]));
    const userTeamIds = new Set(teams.map((tm) => tm._id.toString()));

    const authorized: RagRetrievedChunk[] = [];

    for (const chunk of chunks) {
      if (chunk.workspaceId !== acl.workspaceId || chunk.isArchived) {
        continue;
      }

      if (chunk.sourceType === "SPACE") {
        if (visibleSpaceIds.has(chunk.sourceId)) {
          authorized.push(chunk);
        }
        continue;
      }

      if (chunk.sourceType === "TASK" || chunk.sourceType === "TASK_COMMENT") {
        const targetTaskId =
          chunk.sourceType === "TASK" ? chunk.sourceId : chunk.parentSourceId;
        if (!targetTaskId) continue;
        const task = taskById.get(targetTaskId);
        if (!task) continue;

        const spaceOk = visibleSpaceIds.has(task.spaceId.toString());
        const isAssignee = (task.assigneeIds ?? []).some(
          (id) => id.toString() === acl.userId
        );
        const isReporter = task.reporterId.toString() === acl.userId;

        if (canManageWorkspace || spaceOk || isAssignee || isReporter) {
          authorized.push(chunk);
        }
        continue;
      }

      if (chunk.sourceType === "DOCUMENT" || chunk.sourceType === "DOC_COMMENT") {
        const targetDocId =
          chunk.sourceType === "DOCUMENT" ? chunk.sourceId : chunk.parentSourceId;
        if (!targetDocId) continue;
        const doc = docById.get(targetDocId);
        if (!doc) continue;

        if (doc.spaceId && !visibleSpaceIds.has(doc.spaceId.toString())) {
          continue;
        }
        if (canManageWorkspace || doc.visibility !== "PRIVATE") {
          authorized.push(chunk);
          continue;
        }
        const isAuthor = doc.authorId.toString() === acl.userId;
        const isCollab = (doc.collaboratorIds ?? []).some(
          (id) => id.toString() === acl.userId
        );
        if (isAuthor || isCollab) {
          authorized.push(chunk);
        }
        continue;
      }

      if (chunk.sourceType === "GOAL") {
        const goal = goalById.get(chunk.sourceId);
        if (!goal) continue;
        if (goal.spaceId && !visibleSpaceIds.has(goal.spaceId.toString())) {
          continue;
        }
        if (canManageWorkspace || goal.visibility === "WORKSPACE") {
          authorized.push(chunk);
          continue;
        }
        const isOwnerOrMember =
          goal.ownerId.toString() === acl.userId ||
          (goal.memberIds ?? []).some((id) => id.toString() === acl.userId);
        if (goal.visibility === "PRIVATE") {
          if (isOwnerOrMember) authorized.push(chunk);
          continue;
        }
        if (goal.visibility === "TEAM") {
          const teamMatch =
            goal.teamId && userTeamIds.has(goal.teamId.toString());
          if (isOwnerOrMember || teamMatch) {
            authorized.push(chunk);
          }
        }
      }
    }

    return authorized;
  }

  async answerWorkspaceQuestion(
    acl: RagAclContext,
    request: RagChatRequest
  ): Promise<RagChatResponse> {
    const guardrail = ragGuardrailService.evaluate({
      message: request.message,
      isAuthenticated: true,
      history: request.history,
    });

    if (guardrail.decision !== "ALLOW") {
      return {
        answer: guardrail.reply ?? PULSEFLOW_REDIRECT_MESSAGE,
        mode: "GUARDRAIL",
        citations: [],
        model: geminiService.getConfiguredModel(),
        guardrailBlocked: guardrail.decision !== "GREETING",
      };
    }

    const mode = classifyQueryIntent(request.message);
    let structuredSummary = "";
    let structuredCitations: RagCitation[] = [];
    let retrievedChunks: RagRetrievedChunk[] = [];

    if (mode === "STRUCTURED" || mode === "HYBRID") {
      const structuredOut = await ragStructuredQueryService.runAuthorizedQueries(
        acl,
        request.message,
        request.scope?.spaceId
      );
      structuredSummary = structuredOut.summary;
      structuredCitations = structuredOut.citations;
    }

    if (mode === "RAG" || mode === "HYBRID") {
      try {
        retrievedChunks = await this.retrieveAuthorizedChunks(acl, request);
      } catch (err) {
        if (mode === "RAG" || !structuredSummary) {
          throw err;
        }
      }
    }

    const history: RagConversationTurn[] = (request.history ?? []).slice(-10);

    const userPrompt = buildGroundedUserPrompt({
      userQuestion: request.message,
      chunks: retrievedChunks,
      structuredSummary,
    });

    const geminiResult = await geminiService.generateGroundedAnswer({
      systemPrompt: PULSEFLOW_RAG_SYSTEM_PROMPT,
      userPrompt,
      history,
    });

    const vectorCitations: RagCitation[] = retrievedChunks.map((chunk, idx) => ({
      index: idx + 1,
      sourceType: chunk.sourceType,
      sourceId: chunk.sourceId,
      title: chunk.title,
      snippet: toSnippet(chunk.content),
      score: Math.round(chunk.score * 1000) / 1000,
      spaceId: chunk.spaceId ?? undefined,
      href: buildCitationHref(chunk),
    }));

    const citations =
      structuredCitations.length > 0 && mode === "STRUCTURED"
        ? structuredCitations
        : vectorCitations.length > 0
          ? vectorCitations
          : structuredCitations;

    return {
      answer: geminiResult.text,
      mode,
      citations,
      model: geminiResult.model,
      usage: geminiResult.usage,
      guardrailBlocked: false,
    };
  }

  /**
   * Public Guest AI assistant path.
   * Rejects private/off-topic/security prompts before any retrieval or LLM call.
   * Only retrieves verified `PUBLIC_PRODUCT` documentation chunks plus curated static guide.
   * NEVER accesses tenant workspaces, tasks, goals, user profiles, or private collections.
   */
  async answerGuestQuestion(
    request: RagGuestChatRequest
  ): Promise<RagGuestChatResponse> {
    const guardrail = ragGuardrailService.evaluate({
      message: request.message,
      isAuthenticated: false,
      history: request.history,
    });

    if (guardrail.decision !== "ALLOW") {
      return {
        answer: guardrail.reply ?? PULSEFLOW_REDIRECT_MESSAGE,
        mode:
          guardrail.decision === "REJECT_GUEST_PRIVATE" ? "GUEST" : "GUARDRAIL",
        citations: [],
        model: geminiService.getConfiguredModel(),
        requiresLoginHint: guardrail.decision === "REJECT_GUEST_PRIVATE",
        guardrailBlocked: guardrail.decision !== "GREETING",
      };
    }

    let guestChunks: RagRetrievedChunk[] = [];
    try {
      const hasProductDocs =
        (await ragVectorRepository.countDocuments(
          SYSTEM_PRODUCT_DOC_WORKSPACE_ID
        )) > 0;
      if (hasProductDocs) {
        const queryEmbedding = await embeddingService.embedText(request.message, {
          taskType: "RETRIEVAL_QUERY",
        });
        const hits = await ragVectorRepository.vectorSearch({
          workspaceId: SYSTEM_PRODUCT_DOC_WORKSPACE_ID,
          queryEmbedding,
          limit: 4,
          numCandidates: 24,
          allowedSourceTypes: ["PRODUCT_DOC"],
        });
        guestChunks = hits.filter(isApprovedPublicProductChunk).slice(0, 4);
      }
    } catch {
      guestChunks = [];
    }

    const citations: RagCitation[] = guestChunks.map((chunk, idx) => ({
      index: idx + 1,
      sourceType: "PRODUCT_DOC",
      sourceId: chunk.sourceId,
      title: chunk.title,
      snippet: toSnippet(chunk.content),
      score: Math.round(chunk.score * 1000) / 1000,
    }));

    const geminiResult = await geminiService.generateGroundedAnswer({
      systemPrompt: PULSEFLOW_GUEST_SYSTEM_PROMPT,
      userPrompt: buildGuestUserPrompt(request.message, guestChunks),
      history: (request.history ?? []).slice(-10),
      temperature: 0.3,
    });

    return {
      answer: geminiResult.text,
      mode: "GUEST",
      citations,
      model: geminiResult.model,
      requiresLoginHint: false,
      guardrailBlocked: false,
      usage: geminiResult.usage,
    };
  }
}

export const ragRetrievalService = new RagRetrievalService();
