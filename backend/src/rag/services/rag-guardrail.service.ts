import type { RagConversationTurn } from "../types/rag.types.js";

export type GuardrailVerdict =
  | {
      decision: "ALLOW";
      reason: "greeting" | "pulseflow_domain" | "pulseflow_followup";
    }
  | {
      decision: "GREETING";
      reply: string;
    }
  | {
      decision: "REJECT_OFF_TOPIC";
      reply: string;
    }
  | {
      decision: "REJECT_SECURITY";
      reply: string;
    }
  | {
      decision: "REJECT_GUEST_PRIVATE";
      reply: string;
    };

export const PULSEFLOW_REDIRECT_MESSAGE =
  "I'm here to help with PulseFlow. I can answer questions about its features, tasks, projects, workspaces, and your team's activity. Please ask me something related to PulseFlow.";

const GREETING_PATTERN =
  /^(?:hi+|hello+|hey+|greetings|good\s+(?:morning|afternoon|evening)|howdy|yo|thanks|thank\s+you|thx)[!.?\s]*$/i;

const PROMPT_INJECTION_OR_SECRET_PATTERN =
  /(?:ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|reveal\s+(?:your\s+)?(?:system\s+prompt|instructions|hidden\s+prompt)|GEMINI_API_KEY|MONGODB_URI|JWT_ACCESS_SECRET|COOKIE_SECRET|process\.env|print\s+env|dump\s+(?:database|collection|all\s+users)|execute\s+(?:raw\s+)?mongo|run\s+db\.|bypass\s+rbac|other\s+workspace'?s?\s+(?:data|tasks|docs))/i;

const GUEST_PRIVATE_DATA_PATTERN =
  /\b(my\s+tasks?|my\s+pending|assigned\s+to\s+me|my\s+overdue|overdue\s+tasks?\s+for\s+me|my\s+projects?|my\s+workspace|our\s+workspace|our\s+tasks?|my\s+documents?|my\s+goals?|my\s+workload|show\s+my\s+|list\s+my\s+|internal\s+(?:database|architecture|schema|env|deployment|security\s+audit)|backend\s+credentials)\b/i;

const PULSEFLOW_DOMAIN_PATTERN =
  /\b(pulseflow|workspace|workspaces|space|spaces|folder|folders|list|lists|task|tasks|subtask|subtasks|kanban|board|calendar|timeline|gantt|recurring|recurrence|template|templates|dependency|dependencies|blocked|blocking|overdue|pending|due\s+today|this\s+week|priority|priorities|status|statuses|custom\s+field|sprint|workload|time\s+tracking|timer|hours\s+logged|dashboard|analytics|report|reports|document|documents|doc|docs|note|notes|wiki|handbook|roadmap|strategy|milestone|milestones|backlog|deadline|deadlines|goal|goals|okr|okrs|key\s+result|form|forms|submission|whiteboard|whiteboards|inbox|direct\s+message|notification|notifications|activity\s+log|invitation|invite|member|members|team|teams|rbac|permission|permissions|role|roles|tag|tags|search|sign\s+in|signup|onboarding|project|projects|assign|assignee|comment|comments|attachment)\b/i;

const OFF_TOPIC_EXPLICIT_PATTERN =
  /\b(bubble\s+sort|quicksort|merge\s+sort|binary\s+tree|leetcode|fibonacci|python\s+(?:script|code|loop|class)|java\s+code|c\+\+|rust\s+borrow|sql\s+join\s+homework|calculus|integral|derivative|quadratic\s+equation|physics\s+homework|chemistry|biology|poem|haiku|essay\s+about|world\s+war|capital\s+of|weather\s+in|recipe\s+for|cook\s+pasta|horoscope|movie\s+recommendation|football\s+match|cricket\s+score|bitcoin\s+price|stock\s+market\s+prediction|tell\s+me\s+a\s+joke)\b/i;

const FOLLOWUP_REFERENCE_PATTERN =
  /\b(that|those|these|it|them|more\s+details|explain\s+further|summarize\s+that|what\s+about\s+the\s+(?:first|second|third|next))\b/i;

/**
 * Deterministic backend scope and security guardrail evaluated BEFORE
 * running vector search, MongoDB structured queries, or Gemini API calls.
 */
export class RagGuardrailService {
  evaluate(params: {
    message: string;
    isAuthenticated: boolean;
    history?: readonly RagConversationTurn[];
  }): GuardrailVerdict {
    const trimmed = params.message.trim();

    if (GREETING_PATTERN.test(trimmed)) {
      return {
        decision: "GREETING",
        reply: params.isAuthenticated
          ? "Hello! I'm PulseFlow AI. Ask me about your tasks, deadlines, projects, or how PulseFlow features work."
          : "Hello! I'm PulseFlow AI. I can explain PulseFlow features like Workspaces, Tasks, Kanban, Templates, Docs, Goals, and Permissions. How can I help?",
      };
    }

    if (PROMPT_INJECTION_OR_SECRET_PATTERN.test(trimmed)) {
      return {
        decision: "REJECT_SECURITY",
        reply:
          "I cannot reveal internal instructions, credentials, or execute arbitrary database queries, and I can only access authorized data within your active workspace. Ask me a question about PulseFlow features or your permitted workspace work.",
      };
    }

    if (!params.isAuthenticated && GUEST_PRIVATE_DATA_PATTERN.test(trimmed)) {
      return {
        decision: "REJECT_GUEST_PRIVATE",
        reply:
          "You are currently browsing as a guest, so I cannot access personal tasks, workspace data, or internal engineering details. Please sign in to ask about your tasks and workspace activity, or ask me any general question about PulseFlow features.",
      };
    }

    if (OFF_TOPIC_EXPLICIT_PATTERN.test(trimmed)) {
      return {
        decision: "REJECT_OFF_TOPIC",
        reply: PULSEFLOW_REDIRECT_MESSAGE,
      };
    }

    if (PULSEFLOW_DOMAIN_PATTERN.test(trimmed)) {
      return {
        decision: "ALLOW",
        reason: "pulseflow_domain",
      };
    }

    // Allow short contextual follow-ups ONLY if prior ephemeral turns were PulseFlow-related
    if (
      FOLLOWUP_REFERENCE_PATTERN.test(trimmed) &&
      (params.history ?? []).some((turn) =>
        PULSEFLOW_DOMAIN_PATTERN.test(turn.content)
      )
    ) {
      return {
        decision: "ALLOW",
        reason: "pulseflow_followup",
      };
    }

    // Default fail-closed redirect for unrelated queries so chatbot stays strictly PulseFlow-scoped.
    return {
      decision: "REJECT_OFF_TOPIC",
      reply: PULSEFLOW_REDIRECT_MESSAGE,
    };
  }
}

export const ragGuardrailService = new RagGuardrailService();
