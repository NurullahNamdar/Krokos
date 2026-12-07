import type { Clock } from '../domain/types.js';
import { REDIS_UNAVAILABLE, type RedisGuard } from './redis-guard.js';

/**
 * A store for `express-rate-limit` that counts in Redis (shared by every API
 * instance) and silently falls back to an in-process fixed window while Redis
 * is unavailable.
 *
 * Failing *open* (no limit) would hand an outage to attackers; failing
 * *closed* (reject everything) would turn a cache outage into a full outage.
 * Per-instance limiting keeps protection in place at slightly looser bounds.
 *
 * The shape matches express-rate-limit's `Store` interface (v7/v8).
 */

export interface RateLimitInfo {
  readonly totalHits: number;
  readonly resetTime: Date | undefined;
}

/**
 * Atomic fixed-window counter: INCR, set the expiry on first hit, and return
 * both the count and the remaining window in one round trip.
 */
export const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { hits, ttl }
`;

function parseIncrementReply(reply: unknown): { hits: number; ttlMs: number } | null {
  if (!Array.isArray(reply) || reply.length !== 2) {
    return null;
  }
  const [hits, ttlMs] = reply as unknown[];
  if (typeof hits !== 'number' || typeof ttlMs !== 'number') {
    return null;
  }
  return { hits, ttlMs };
}

interface MemoryWindow {
  hits: number;
  resetAt: number;
}

/** Bounded in-process fixed-window counter used while Redis is down. */
export class InMemoryWindowCounter {
  private readonly windows = new Map<string, MemoryWindow>();
  private operationsSinceSweep = 0;

  constructor(private readonly maxKeys = 50_000) {}

  increment(key: string, now: number, windowMs: number): RateLimitInfo {
    this.maybeSweep(now);
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { hits: 0, resetAt: now + windowMs };
      this.windows.set(key, window);
    }
    window.hits += 1;
    return { totalHits: window.hits, resetTime: new Date(window.resetAt) };
  }

  decrement(key: string): void {
    const window = this.windows.get(key);
    if (window && window.hits > 0) {
      window.hits -= 1;
    }
  }

  reset(key: string): void {
    this.windows.delete(key);
  }

  clear(): void {
    this.windows.clear();
  }

  get size(): number {
    return this.windows.size;
  }

  private maybeSweep(now: number): void {
    this.operationsSinceSweep += 1;
    if (this.operationsSinceSweep < 1_000 && this.windows.size < this.maxKeys) {
      return;
    }
    this.operationsSinceSweep = 0;
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) {
        this.windows.delete(key);
      }
    }
    // Still full of live windows (e.g. a distributed flood): drop the oldest
    // entries rather than grow without bound.
    const overflow = this.windows.size - this.maxKeys;
    if (overflow > 0) {
      let removed = 0;
      for (const key of this.windows.keys()) {
        this.windows.delete(key);
        removed += 1;
        if (removed >= overflow) {
          break;
        }
      }
    }
  }
}

export class ResilientRateLimitStore {
  /** Counts are shared across instances whenever Redis is reachable. */
  readonly localKeys = false;
  readonly prefix: string;
  private windowMs = 60_000;
  private readonly memory = new InMemoryWindowCounter();

  constructor(
    private readonly guard: RedisGuard,
    private readonly clock: Clock,
    options: { readonly prefix: string },
  ) {
    this.prefix = `krokos:rl:${options.prefix}:`;
  }

  /** Called once by express-rate-limit with the limiter's options. */
  init(options: { readonly windowMs: number }): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<RateLimitInfo> {
    const now = this.clock.now().getTime();
    const reply = await this.guard.run('ratelimit.increment', (redis) =>
      redis.evalScript(INCREMENT_SCRIPT, [this.prefix + key], [String(this.windowMs)]),
    );
    if (reply !== REDIS_UNAVAILABLE) {
      const parsed = parseIncrementReply(reply);
      if (parsed) {
        return { totalHits: parsed.hits, resetTime: new Date(now + parsed.ttlMs) };
      }
    }
    return this.memory.increment(key, now, this.windowMs);
  }

  async decrement(key: string): Promise<void> {
    await this.guard.run('ratelimit.decrement', (redis) => redis.decr(this.prefix + key));
    this.memory.decrement(key);
  }

  async resetKey(key: string): Promise<void> {
    await this.guard.run('ratelimit.reset', (redis) => redis.del([this.prefix + key]));
    this.memory.reset(key);
  }

  shutdown(): void {
    this.memory.clear();
  }
}
