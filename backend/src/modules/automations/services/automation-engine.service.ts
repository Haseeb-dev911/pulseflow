import { logger } from "../../../infrastructure/logging/logger.js";
import {
  advanceAutomationContext,
  MAX_AUTOMATION_DEPTH,
  type AutomationExecutionContext,
  type DomainEvent,
  type DomainEventType,
} from "../events/automation-events.js";
import { domainEventBus } from "../events/domain-event-bus.js";
import {
  evaluateCondition,
  type ConditionNode,
} from "../conditions/condition-evaluator.js";
import { automationExecutionRepository } from "./automation-execution.repository.js";

export type AutomationCategory =
  | "TASK"
  | "SUBTASK_DEPENDENCY"
  | "FORM"
  | "WORKSPACE_PROJECT"
  | "COMMUNICATION"
  | "SCHEDULED";

export interface AutomationRule<E extends DomainEvent = DomainEvent> {
  id: string;
  name: string;
  category: AutomationCategory;
  eventTypes: readonly E["type"][];
  condition?: ConditionNode;
  maxAttempts?: number;
  buildIdempotencyKey: (event: E) => string;
  buildEntityRef: (event: E) => { entityType: string; entityId: string };
  toConditionContext: (event: E) => Record<string, unknown>;
  execute: (event: E, nextContext: AutomationExecutionContext) => Promise<string[]>;
}

export class AutomationEngineService {
  private readonly rulesById = new Map<string, AutomationRule>();
  private readonly rulesByEvent = new Map<DomainEventType, AutomationRule[]>();
  private unsubscribeBus: (() => void) | null = null;

  registerRules(rules: readonly AutomationRule[]): void {
    for (const rule of rules) {
      this.rulesById.set(rule.id, rule);
      for (const eventType of rule.eventTypes) {
        const list = this.rulesByEvent.get(eventType) ?? [];
        if (!list.some((existing) => existing.id === rule.id)) {
          list.push(rule);
          this.rulesByEvent.set(eventType, list);
        }
      }
    }
  }

  getRegisteredRules(): readonly AutomationRule[] {
    return Array.from(this.rulesById.values());
  }

  start(): void {
    if (this.unsubscribeBus) return;
    this.unsubscribeBus = domainEventBus.onAll((event) => this.handleEvent(event));
    logger.info(
      { ruleCount: this.rulesById.size },
      "Automation engine subscribed to domain event bus"
    );
  }

  stop(): void {
    if (this.unsubscribeBus) {
      this.unsubscribeBus();
      this.unsubscribeBus = null;
    }
  }

  resetForTesting(): void {
    this.stop();
    this.rulesById.clear();
    this.rulesByEvent.clear();
  }

  async handleEvent(event: DomainEvent): Promise<void> {
    const candidates = this.rulesByEvent.get(event.type) ?? [];
    if (candidates.length === 0) return;

    for (const rule of candidates) {
      await this.evaluateAndExecuteRule(rule, event);
    }
  }

  private async evaluateAndExecuteRule(
    rule: AutomationRule,
    event: DomainEvent
  ): Promise<void> {
    let matched: boolean;
    try {
      const ctxRecord = rule.toConditionContext(event);
      matched = evaluateCondition(rule.condition, ctxRecord);
    } catch (err) {
      logger.error(
        {
          ruleId: rule.id,
          eventType: event.type,
          err: err instanceof Error ? err.message : String(err),
        },
        "Automation condition evaluation error"
      );
      return;
    }

    if (!matched) return;

    const entityRef = rule.buildEntityRef(event);
    const idempotencyKey = `ws:${event.workspaceId}:${rule.buildIdempotencyKey(event)}`;
    const depth = event.context?.depth ?? 0;
    const correlationId = event.context?.correlationId ?? event.eventId;
    const loopToken = `${rule.id}:${entityRef.entityId}`;
    const alreadyVisited = Boolean(
      event.context?.visitedRules.includes(loopToken)
    );
    const exceedsDepth = depth >= MAX_AUTOMATION_DEPTH;

    const execution = await automationExecutionRepository.tryClaimExecution({
      workspaceId: event.workspaceId,
      ruleId: rule.id,
      ruleName: rule.name,
      eventType: event.type,
      eventId: event.eventId,
      entityType: entityRef.entityType,
      entityId: entityRef.entityId,
      idempotencyKey,
      correlationId,
      depth,
      maxAttempts: rule.maxAttempts ?? 3,
      payloadSnapshot: event as unknown as Record<string, unknown>,
    });

    if (!execution) {
      // Idempotency key already claimed: skip duplicate execution safely.
      return;
    }

    const executionId = execution._id.toString();

    if (exceedsDepth || alreadyVisited) {
      const reason = exceedsDepth
        ? `Halted at automation depth ${depth} (max ${MAX_AUTOMATION_DEPTH})`
        : `Skipped already-visited rule loop (${loopToken})`;
      await automationExecutionRepository.markSkippedLoop(executionId, reason);
      logger.warn(
        {
          ruleId: rule.id,
          workspaceId: event.workspaceId,
          correlationId,
          depth,
          reason,
        },
        "Automation loop guard prevented execution"
      );
      return;
    }

    const nextContext = advanceAutomationContext(
      event.context,
      rule.id,
      entityRef.entityId,
      event.eventId
    );

    try {
      const actionSummary = await rule.execute(event, nextContext);
      await automationExecutionRepository.markSucceeded(executionId, actionSummary);
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : String(err);
      const nextStatus = await automationExecutionRepository.markRetryOrDeadLetter(
        executionId,
        execution.attempts,
        execution.maxAttempts,
        errMessage
      );
      logger.error(
        {
          ruleId: rule.id,
          executionId,
          workspaceId: event.workspaceId,
          attempts: execution.attempts,
          nextStatus,
          err: errMessage,
        },
        "Automation rule execution failed"
      );
    }
  }

  async processDueRetries(): Promise<number> {
    const dueExecutions = await automationExecutionRepository.claimDueRetries(20);
    let processed = 0;

    for (const execution of dueExecutions) {
      const executionId = execution._id.toString();
      const rule = this.rulesById.get(execution.ruleId);
      if (!rule) {
        await automationExecutionRepository.markRetryOrDeadLetter(
          executionId,
          execution.maxAttempts,
          execution.maxAttempts,
          `Rule "${execution.ruleId}" is no longer registered.`
        );
        continue;
      }

      const event = execution.payloadSnapshot as unknown as DomainEvent;
      const entityRef = rule.buildEntityRef(event);
      const nextContext = advanceAutomationContext(
        event.context,
        rule.id,
        entityRef.entityId,
        event.eventId
      );

      try {
        const actionSummary = await rule.execute(event, nextContext);
        await automationExecutionRepository.markSucceeded(executionId, actionSummary);
        processed += 1;
      } catch (err) {
        const errMessage = err instanceof Error ? err.message : String(err);
        await automationExecutionRepository.markRetryOrDeadLetter(
          executionId,
          execution.attempts,
          execution.maxAttempts,
          errMessage
        );
      }
    }

    return processed;
  }
}

export const automationEngine = new AutomationEngineService();
