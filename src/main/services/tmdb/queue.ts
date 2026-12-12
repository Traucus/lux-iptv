import { TmdbAuthError, TmdbRateLimitError } from './client.js';

export type QueuePriority = 'visible' | 'background';

export type QueueClock = {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

export const realClock: QueueClock = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise((resolve) => {
      const handle = setTimeout(resolve, ms);
      handle.unref?.();
    }),
};

type Job = {
  key: string;
  priority: QueuePriority;
  run: () => Promise<void>;
  waiters: Array<() => void>;
  rateLimitRetries: number;
};

export type TmdbQueueOptions = {
  concurrency?: number;
  clock?: QueueClock;
  /** Pause before each background job, so the full pass goes slowly. */
  backgroundDelayMs?: number;
  /** Times one job is put back after a 429 before it is dropped. */
  maxRateLimitRetries?: number;
  onAuthError?: () => void;
  onIdle?: () => void;
};

/**
 * Deduplicated two-level queue. Visible jobs always start before background
 * jobs. At most `concurrency` jobs run at once. A 429 blocks every new start
 * until Retry-After has passed and puts the job back at the front. A 401
 * stops the queue until `restart()`.
 */
export class TmdbQueue {
  private readonly visible: Job[] = [];
  private readonly background: Job[] = [];
  private readonly byKey = new Map<string, Job>();
  private active = 0;
  private paused = false;
  private stopped = false;
  private blockedUntil = 0;
  private readonly concurrency: number;
  private readonly clock: QueueClock;
  private readonly backgroundDelayMs: number;
  private readonly maxRateLimitRetries: number;

  constructor(private readonly options: TmdbQueueOptions = {}) {
    this.concurrency = options.concurrency ?? 4;
    this.clock = options.clock ?? realClock;
    this.backgroundDelayMs = options.backgroundDelayMs ?? 0;
    this.maxRateLimitRetries = options.maxRateLimitRetries ?? 5;
  }

  get pending(): number {
    return this.visible.length + this.background.length;
  }

  get running(): number {
    return this.active;
  }

  get isStopped(): boolean {
    return this.stopped;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  has(key: string): boolean {
    return this.byKey.has(key);
  }

  /**
   * Adds a job unless one with the same key is waiting or running. A visible
   * request for a waiting background job moves it to the visible lane.
   * Resolves when the job finished (whatever its outcome) or was dropped.
   */
  enqueue(key: string, priority: QueuePriority, run: () => Promise<void>): Promise<void> {
    return new Promise<void>((resolve) => {
      const existing = this.byKey.get(key);
      if (existing) {
        existing.waiters.push(resolve);
        if (priority === 'visible' && existing.priority === 'background') {
          const index = this.background.indexOf(existing);
          if (index >= 0) {
            this.background.splice(index, 1);
            existing.priority = 'visible';
            this.visible.push(existing);
          }
        }
      } else {
        const job: Job = { key, priority, run, waiters: [resolve], rateLimitRetries: 0 };
        this.byKey.set(key, job);
        (priority === 'visible' ? this.visible : this.background).push(job);
      }
      // A stopped queue keeps the job for restart() but does not make callers wait.
      if (this.stopped) resolve();
      this.pump();
    });
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    this.pump();
  }

  /** Stops starting jobs (401). Waiting jobs stay queued. */
  stop(): void {
    this.stopped = true;
  }

  /** Clears a 401 stop (the key changed) and starts again. */
  restart(): void {
    this.stopped = false;
    this.blockedUntil = 0;
    this.pump();
  }

  /** Drops every waiting job (waiters resolve). Running jobs finish. */
  clear(): void {
    for (const job of [...this.visible, ...this.background]) this.finish(job);
    this.visible.length = 0;
    this.background.length = 0;
  }

  private pump(): void {
    while (!this.paused && !this.stopped && this.active < this.concurrency) {
      const job = this.visible.shift() ?? this.background.shift();
      if (!job) break;
      this.active++;
      void this.execute(job);
    }
    if (this.active === 0 && this.pending === 0) this.options.onIdle?.();
  }

  private async execute(job: Job): Promise<void> {
    let requeue = false;
    try {
      await this.waitUnblocked();
      if (job.priority === 'background' && this.backgroundDelayMs > 0) {
        await this.clock.sleep(this.backgroundDelayMs);
        // A 429 may have arrived during the delay.
        await this.waitUnblocked();
      }
      if (this.stopped) {
        requeue = true;
        return;
      }
      await job.run();
    } catch (err) {
      if (err instanceof TmdbRateLimitError) {
        this.blockedUntil = Math.max(this.blockedUntil, this.clock.now() + err.retryAfterSeconds * 1000);
        job.rateLimitRetries++;
        requeue = job.rateLimitRetries <= this.maxRateLimitRetries;
      } else if (err instanceof TmdbAuthError) {
        this.stopped = true;
        requeue = true;
        this.options.onAuthError?.();
      }
    } finally {
      this.active--;
      if (requeue) {
        (job.priority === 'visible' ? this.visible : this.background).unshift(job);
        // Nobody should wait on a stopped queue; the job stays for restart().
        if (this.stopped) for (const resolve of job.waiters.splice(0)) resolve();
      } else {
        this.finish(job);
      }
      this.pump();
    }
  }

  /** Sleeps until no Retry-After window is open (it may move while sleeping). */
  private async waitUnblocked(): Promise<void> {
    for (let wait = this.blockedUntil - this.clock.now(); wait > 0; wait = this.blockedUntil - this.clock.now()) {
      await this.clock.sleep(wait);
    }
  }

  private finish(job: Job): void {
    if (this.byKey.get(job.key) === job) this.byKey.delete(job.key);
    for (const resolve of job.waiters.splice(0)) resolve();
  }
}
