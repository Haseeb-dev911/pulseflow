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
import { AppError } from "../../shared/errors/app-error.js";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../shared/utils/pagination.js";
import type { PaginationMeta } from "../../shared/types/api-response.js";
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
  RagConversationModel,
  toRagConversationDto,
  toRagConversationSummaryDto,
  type RagConversationDto,
  type RagConversationSummaryDto,
} from "../schemas/rag-conversation.schema.js";
import {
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
import { ragStructuredQueryService } from "./rag-structured-query.service.js";

const STRUCTURED_PATTERN =
  /\b(how many|count|total|assigned to me|my tasks|my pending|pending tasks|overdue|due today|due this week|task status|current status|how many projects|my projects|show my|list my|workload)\b/i;

const SEMANTIC_PATTERN =
  /\b(explain|summarize|summary|what does|how do|how does|architecture|documentation|document|design|decision|notes|why did|template|templates|dependency|dependencies|comment|comments|discussion)\b/i;

const GUEST_PRIVATE_QUERY_PATTERN =
  /\b(my tasks|my pending|assigned to me|overdue tasks|my projects|my workspace|our workspace|our tasks|my documents|my goals|private docs|database|collection|mongo|user id|other user|show tasks)\b/i;

export function classifyQueryIntent(
  message: string
): Exclude<RagQueryMode, "GUEST"> {
  const isStructured = STRUCTURED_PATTERN.test(message);
  const isSemantic = SEMANTIC_PATTERN.test(message);

  if (isStructured && isSemantic) return "HYBRID";
  if (isStructured) return "STRUCTURED";
  return "RAG";
}

function getPermittedSourceTypes(acl: RagAclContext): RagSourceType[] {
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
      return `/whiteboards`;
  }
}

function toSnippet(content: string): string {
  const cleaned = content.replace(/\s+/g, " ").trim();
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

function toConversationTitle(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  return cleaned.length > 80 ? `${cleaned.slice(0, 77)}...` : cleaned;
}

/**
 * Permission-aware RAG retrieval and Gemini orchestration service.
 * Enforces hard tenant separation between guest public help and workspace-scoped queries.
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

    const permittedTypes = getPermittedSourceTypes(acl);
    const requestedTypes = request.scope?.sourceTypes;
    const allowedSourceTypes =
      requestedTypes && requestedTypes.length > 0
        ? requestedTypes.filter((t) => permittedTypes.includes(t))
        : permittedTypes;

    if (allowedSourceTypes.length === 0) {
      return [];
    }

    const queryEmbedding = await embeddingService.embedText(request.message, {
      taskType: "RETRIEVAL_QUERY",
    });

    const candidateChunks = await ragVectorRepository.vectorSearch({
      workspaceId: acl.workspaceId,
      queryEmbedding,
      limit: 24,
      numCandidates: 80,
      allowedSourceTypes,
      spaceId: request.scope?.spaceId,
    });

    if (candidateChunks.length === 0) {
      return [];
    }

    const verified = await this.verifyChunksAuthorization(
      acl,
      canManageWorkspace,
      candidateChunks
    );

    return verified.slice(0, 8);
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
    let conversation = null;
    if (request.conversationId) {
      conversation = await RagConversationModel.findOne({
        _id: request.conversationId,
        workspaceId: acl.workspaceId,
        userId: acl.userId,
      }).exec();
      if (!conversation) {
        throw AppError.notFound("AI conversation not found.");
      }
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
        // If semantic search fails during a HYBRID query where structured answers already succeeded,
        // avoid blocking deterministic metrics unnecessarily; for pure RAG propagate failures cleanly.
        if (mode === "RAG" || !structuredSummary) {
          throw err;
        }
      }
    }

    const history: RagConversationTurn[] = (conversation?.messages ?? [])
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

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
      vectorCitations.length > 0 ? vectorCitations : structuredCitations;

    const now = new Date();
    if (!conversation) {
      conversation = await RagConversationModel.create({
        workspaceId: acl.workspaceId,
        userId: acl.userId,
        title: toConversationTitle(request.message),
        messages: [
          { role: "user", content: request.message, createdAt: now },
          {
            role: "assistant",
            content: geminiResult.text,
            mode,
            citations,
            createdAt: now,
          },
        ],
        lastMessageAt: now,
      });
    } else {
      const nextMessages = [
        ...conversation.messages,
        { role: "user" as const, content: request.message, createdAt: now },
        {
          role: "assistant" as const,
          content: geminiResult.text,
          mode,
          citations,
          createdAt: now,
        },
      ].slice(-100);

      conversation.messages = nextMessages;
      conversation.lastMessageAt = now;
      await conversation.save();
    }

    return {
      conversationId: conversation._id.toString(),
      answer: geminiResult.text,
      mode,
      citations,
      model: geminiResult.model,
      usage: geminiResult.usage,
    };
  }

  /**
   * Public Guest AI assistant path.
   * NEVER touches MongoDB collections, workspace data, or RAG vectors.
   */
  async answerGuestQuestion(
    request: RagGuestChatRequest
  ): Promise<RagGuestChatResponse> {
    if (GUEST_PRIVATE_QUERY_PATTERN.test(request.message)) {
      return {
        answer:
          "You are currently browsing as a guest, so I do not have access to personal tasks, workspace documents, goals, or database records. Please log in to your PulseFlow account to ask about your tasks and projects, or ask me any general question about how PulseFlow works.",
        mode: "GUEST",
        model: geminiService.getConfiguredModel(),
        requiresLoginHint: true,
      };
    }

    const geminiResult = await geminiService.generateGroundedAnswer({
      systemPrompt: PULSEFLOW_GUEST_SYSTEM_PROMPT,
      userPrompt: buildGuestUserPrompt(request.message),
      history: request.history,
      temperature: 0.3,
    });

    return {
      answer: geminiResult.text,
      mode: "GUEST",
      model: geminiResult.model,
      requiresLoginHint: false,
      usage: geminiResult.usage,
    };
  }

  async listConversations(
    workspaceId: string,
    userId: string,
    query: { page?: number; limit?: number }
  ): Promise<{ conversations: RagConversationSummaryDto[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(query, 15, 50);
    const filter = { workspaceId, userId };

    const [docs, total] = await Promise.all([
      RagConversationModel.find(filter)
        .sort({ lastMessageAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      RagConversationModel.countDocuments(filter).exec(),
    ]);

    return {
      conversations: docs.map((d) => toRagConversationSummaryDto(d)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getConversation(
    workspaceId: string,
    userId: string,
    conversationId: string
  ): Promise<RagConversationDto> {
    const doc = await RagConversationModel.findOne({
      _id: conversationId,
      workspaceId,
      userId,
    }).exec();

    if (!doc) {
      throw AppError.notFound("AI conversation not found.");
    }

    return toRagConversationDto(doc);
  }

  async deleteConversation(
    workspaceId: string,
    userId: string,
    conversationId: string
  ): Promise<void> {
    const deleted = await RagConversationModel.findOneAndDelete({
      _id: conversationId,
      workspaceId,
      userId,
    }).exec();

    if (!deleted) {
      throw AppError.notFound("AI conversation not found.");
    }
  }
}

export const ragRetrievalService = new RagRetrievalService();
