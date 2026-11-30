import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { LeaveReminderService } from './leave-reminder.service.js';
import { RetentionService } from './retention.service.js';
import { StaleAlertService } from './stale-alert.service.js';

const TICK_MS = 60_000;
const RETENTION_EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * One background timer for time-based work: "time to leave" reminders and
 * "no update" alerts every minute, privacy cleanup every 6 hours.
 * Runs inside the API process (one instance), so the API must stay running.
 */
@Injectable()
export class JourneyMonitorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JourneyMonitorService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastRetentionAt = 0;
  private running = false;

  constructor(
    private readonly reminders: LeaveReminderService,
    private readonly staleAlerts: StaleAlertService,
    private readonly retention: RetentionService,
  ) {}

  onModuleInit(): void {
    if (process.env.VITEST) return; // no background timers in tests
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async tick(now = new Date()): Promise<void> {
    if (this.running) return; // never overlap runs
    this.running = true;
    try {
      await this.safely('time-to-leave reminders', () => this.reminders.sweep(now));
      await this.safely('no-update alerts', () => this.staleAlerts.sweep(now));
      if (now.getTime() - this.lastRetentionAt >= RETENTION_EVERY_MS) {
        this.lastRetentionAt = now.getTime();
        await this.safely('privacy cleanup', () => this.retention.run(now));
      }
    } finally {
      this.running = false;
    }
  }

  private async safely(task: string, fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (error) {
      this.logger.warn(`Background task "${task}" failed: ${(error as Error).message}`);
    }
  }
}
