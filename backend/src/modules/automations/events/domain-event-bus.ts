import { logger } from "../../../infrastructure/logging/logger.js";
import type { DomainEvent, DomainEventType } from "./automation-events.js";

export type DomainEventHandler<T extends DomainEvent = DomainEvent> = (
  event: T
) => Promise<void> | void;

class DomainEventBus {
  private readonly handlers = new Map<
    DomainEventType | "*",
    Set<DomainEventHandler>
  >();
  private readonly inflight = new Set<Promise<void>>();

  on<K extends DomainEventType>(
    eventType: K,
    handler: DomainEventHandler<Extract<DomainEvent, { type: K }>>
  ): () => void {
    return this.subscribe(eventType, handler as DomainEventHandler);
  }

  onAll(handler: DomainEventHandler<DomainEvent>): () => void {
    return this.subscribe("*", handler);
  }

  private subscribe(
    key: DomainEventType | "*",
    handler: DomainEventHandler
  ): () => void {
    let bucket = this.handlers.get(key);
    if (!bucket) {
      bucket = new Set();
      this.handlers.set(key, bucket);
    }
    bucket.add(handler);
    return () => {
      bucket?.delete(handler);
    };
  }

  clear(): void {
    this.handlers.clear();
  }

  /**
   * Dispatches a domain event asynchronously so HTTP mutations are never blocked
   * by automation execution, while tracking inflight promises for deterministic flushing.
   */
  publish(event: DomainEvent): void {
    const promise = this.publishAndWait(event).catch((err) => {
      logger.error(
        {
          eventType: event.type,
          eventId: event.eventId,
          workspaceId: event.workspaceId,
          err: err instanceof Error ? err.message : String(err),
        },
        "Domain event dispatch failed"
      );
    });
    this.inflight.add(promise);
    void promise.finally(() => {
      this.inflight.delete(promise);
    });
  }

  async publishAndWait(event: DomainEvent): Promise<void> {
    const specific = Array.from(this.handlers.get(event.type) ?? []);
    const wildcard = Array.from(this.handlers.get("*") ?? []);
    const listeners = [...specific, ...wildcard];

    if (listeners.length === 0) return;

    await Promise.all(
      listeners.map(async (listener) => {
        try {
          await listener(event);
        } catch (err) {
          logger.error(
            {
              eventType: event.type,
              eventId: event.eventId,
              workspaceId: event.workspaceId,
              err: err instanceof Error ? err.message : String(err),
            },
            "Domain event listener error"
          );
        }
      })
    );
  }

  async flushAll(): Promise<void> {
    while (this.inflight.size > 0) {
      await Promise.allSettled(Array.from(this.inflight));
    }
  }
}

export const domainEventBus = new DomainEventBus();
