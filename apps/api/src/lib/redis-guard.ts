import type { Clock, Logger } from '../domain/types.js';

/**
 * Redis is an accelerator, never a dependency: the API must keep serving
 * correct responses when Redis is missing, down, or slow. Every Redis call
 * goes through `RedisGuard.run`, which
 *
 *   1. skips Redis instantly when it is not configured or not connected
 *      (no request ever waits for a reconnect),
 *   2. bounds each command with a short timeout,
 *   3. opens a circuit breaker after consecutive failures, so a struggling
 *      Redis is left alone for a cool-down period instead of being hammered,
 *   4. logs the transition into and out of degraded mode once, not per request.
 *
 * Callers receive `REDIS_UNAVAILABLE` and fall back (database, in-memory
 * limiter, …). The guard itself never throws.
 */

/** The Redis commands KROKOS uses; `lib/redis.ts` adapts an ioredis client to it. */
export interface RedisCommands {
  /** ioredis connection status; only "ready" accepts commands. */
  readonly status: string;
  get(key: string): Promise<string | null>;
  setWithTtl(key: string, value: string, ttlMs: number): Promise<void>;
  del(keys: readonly string[]): Promise<number>;
  decr(key: string): Promise<number>;
  evalScript(script: string, keys: readonly string[], args: readonly string[]): Promise<unknown>;
  ping(): Promise<string>;
}

export const REDIS_UNAVAILABLE = Symbol('REDIS_UNAVAILABLE');
export type GuardResult<T> = T | typeof REDIS_UNAVAILABLE;

export interface RedisGuardOptions {
  /** Upper bound for a single command. */
  readonly operationTimeoutMs: number;
  /** Consecutive failures that open the circuit. */
  readonly failureThreshold: number;
  /** How long the circuit stays open before one trial command is allowed. */
  readonly openDurationMs: number;
}

export const DEFAULT_REDIS_GUARD_OPTIONS: RedisGuardOptions = Object.freeze({
  operationTimeoutMs: 150,
  failureThreshold: 5,
  openDurationMs: 30_000,
});

export class RedisTimeoutError extends Error {
  constructor(operation: string, timeoutMs: number) {
    super(`Redis ${operation} timed out after ${timeoutMs}ms`);
    this.name = 'RedisTimeoutError';
  }
}

export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operation: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new RedisTimeoutError(operation, timeoutMs));
    }, timeoutMs);
  });
  // The original promise may settle after the timeout; swallow that late
  // rejection so it never becomes an unhandled rejection.
  promise.catch(() => undefined);
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

export interface RedisGuardSnapshot {
  readonly configured: boolean;
  readonly connection: string;
  readonly circuitOpen: boolean;
  readonly consecutiveFailures: number;
}

export class RedisGuard {
  private consecutiveFailures = 0;
  private openUntil = 0;
  private degraded = false;
  private readonly readyListeners = new Set<() => void>();
  private readonly options: RedisGuardOptions;

  constructor(
    private readonly client: RedisCommands | null,
    private readonly logger: Logger,
    private readonly clock: Clock,
    options: Partial<RedisGuardOptions> = {},
  ) {
    this.options = { ...DEFAULT_REDIS_GUARD_OPTIONS, ...options };
  }

  /** Whether a Redis URL was configured at all. */
  get configured(): boolean {
    return this.client !== null;
  }

  /** Whether a command issued now would be attempted. */
  isAvailable(): boolean {
    return (
      this.client !== null &&
      this.client.status === 'ready' &&
      this.clock.now().getTime() >= this.openUntil
    );
  }

  async run<T>(
    operation: string,
    command: (client: RedisCommands) => Promise<T>,
  ): Promise<GuardResult<T>> {
    const client = this.client;
    if (client === null) {
      return REDIS_UNAVAILABLE;
    }
    if (client.status !== 'ready') {
      this.enterDegraded({ reason: 'not-connected', connection: client.status });
      return REDIS_UNAVAILABLE;
    }
    if (this.clock.now().getTime() < this.openUntil) {
      return REDIS_UNAVAILABLE;
    }

    try {
      const result = await withTimeout(command(client), this.options.operationTimeoutMs, operation);
      this.recordSuccess();
      return result;
    } catch (error) {
      this.recordFailure(operation, error);
      return REDIS_UNAVAILABLE;
    }
  }

  /** Called by the connection wiring on every (re)connect. */
  notifyReady(): void {
    this.consecutiveFailures = 0;
    this.openUntil = 0;
    this.leaveDegraded();
    for (const listener of this.readyListeners) {
      listener();
    }
  }

  /** Registers work to run whenever Redis becomes ready again. Returns an unsubscribe function. */
  onReady(listener: () => void): () => void {
    this.readyListeners.add(listener);
    return () => this.readyListeners.delete(listener);
  }

  snapshot(): RedisGuardSnapshot {
    return {
      configured: this.client !== null,
      connection: this.client?.status ?? 'not-configured',
      circuitOpen: this.clock.now().getTime() < this.openUntil,
      consecutiveFailures: this.consecutiveFailures,
    };
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.leaveDegraded();
  }

  private recordFailure(operation: string, error: unknown): void {
    this.consecutiveFailures += 1;
    const message = error instanceof Error ? error.message : String(error);
    if (this.consecutiveFailures >= this.options.failureThreshold) {
      this.openUntil = this.clock.now().getTime() + this.options.openDurationMs;
      this.enterDegraded({
        reason: 'circuit-open',
        operation,
        error: message,
        retryInMs: this.options.openDurationMs,
      });
    } else {
      this.logger.debug(
        { operation, error: message, consecutiveFailures: this.consecutiveFailures },
        'Redis command failed; using fallback',
      );
    }
  }

  private enterDegraded(context: Record<string, unknown>): void {
    if (this.degraded) {
      return;
    }
    this.degraded = true;
    this.logger.warn(
      context,
      'Redis unavailable — running in degraded mode (no shared cache, per-instance rate limits)',
    );
  }

  private leaveDegraded(): void {
    if (!this.degraded) {
      return;
    }
    this.degraded = false;
    this.logger.info({}, 'Redis available again — leaving degraded mode');
  }
}
