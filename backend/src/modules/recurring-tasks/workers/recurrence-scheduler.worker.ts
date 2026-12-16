import { isTest } from "../../../config/env.js";
import { logger } from "../../../infrastructure/logging/logger.js";
import { recurringTasksService } from "../recurring-tasks.service.js";

const DEFAULT_RECURRENCE_SWEEP_INTERVAL_MS = 60 * 1000;

export class RecurrenceSchedulerWorker {
  private timer: NodeJS.Timeout | null = null;
  private isTickRunning = false;

  start(intervalMs = DEFAULT_RECURRENCE_SWEEP_INTERVAL_MS): void {
    if (this.timer || isTest) return;
    this.timer = setInterval(() => {
      void this.runScheduledTick().catch((err) => {
        logger.error(
          { err: err instanceof Error ? err.message : String(err) },
          "Recurring task scheduler tick failed"
        );
      });
    }, intervalMs);
    this.timer.unref();
    logger.info({ intervalMs }, "Recurrence scheduler worker started");
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      logger.info("Recurrence scheduler worker stopped");
    }
  }

  async runScheduledTick(nowOverride?: Date): Promise<{
    processedSeriesCount: number;
    generatedOccurrencesCount: number;
    upcomingNotifiedCount: number;
  }> {
    if (this.isTickRunning) {
      return {
        processedSeriesCount: 0,
        generatedOccurrencesCount: 0,
        upcomingNotifiedCount: 0,
      };
    }

    this.isTickRunning = true;
    try {
      return await recurringTasksService.processDueSchedules(nowOverride);
    } finally {
      this.isTickRunning = false;
    }
  }
}

export const recurrenceSchedulerWorker = new RecurrenceSchedulerWorker();
