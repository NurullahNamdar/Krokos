import type * as z from 'zod';

import type { Logger } from '../domain/types.js';
import { REDIS_UNAVAILABLE, type RedisGuard } from './redis-guard.js';

export type CacheSource = 'cache' | 'origin';

/**
 * Read-through JSON cache on top of {@link RedisGuard}.
 *
 * - A cache problem is never a request problem: reads fall back to the loader,
 *   writes are best-effort.
 * - Every cached value is re-validated with a Zod schema on the way out, so a
 *   stale format after a deploy (or a tampered key) is treated as a miss rather
 *   than served.
 * - Invalidations that fail while Redis is unreachable are remembered and
 *   replayed as soon as it reconnects, so a menu edit made during an outage
 *   cannot resurface stale data afterwards. TTLs bound staleness in any case.
 */
export class ResilientCache {
  private readonly pendingInvalidations = new Set<string>();

  constructor(
    private readonly guard: RedisGuard,
    private readonly logger: Logger,
    private readonly namespace = 'krokos',
  ) {
    guard.onReady(() => {
      void this.flushPendingInvalidations();
    });
  }

  async get<T>(key: string, schema: z.ZodType<T>): Promise<T | undefined> {
    const raw = await this.guard.run('cache.get', (redis) => redis.get(this.fullKey(key)));
    if (raw === REDIS_UNAVAILABLE || raw === null) {
      return undefined;
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      this.logger.warn({ key }, 'Discarding cache entry that is not valid JSON');
      return undefined;
    }
    const result = schema.safeParse(parsedJson);
    if (!result.success) {
      this.logger.warn({ key }, 'Discarding cache entry that no longer matches its schema');
      return undefined;
    }
    return result.data;
  }

  /** Best effort: resolves to `false` when the value could not be stored. */
  async set(key: string, value: unknown, ttlSeconds: number): Promise<boolean> {
    const payload = JSON.stringify(value);
    const result = await this.guard.run('cache.set', (redis) =>
      redis.setWithTtl(this.fullKey(key), payload, ttlSeconds * 1000),
    );
    return result !== REDIS_UNAVAILABLE;
  }

  async getOrLoad<T>(
    key: string,
    ttlSeconds: number,
    schema: z.ZodType<T>,
    loader: () => Promise<T>,
  ): Promise<{ value: T; source: CacheSource }> {
    const cached = await this.get(key, schema);
    if (cached !== undefined) {
      return { value: cached, source: 'cache' };
    }
    const value = await loader();
    await this.set(key, value, ttlSeconds);
    return { value, source: 'origin' };
  }

  async invalidate(keys: readonly string[]): Promise<void> {
    if (keys.length === 0 || !this.guard.configured) {
      return;
    }
    const fullKeys = keys.map((key) => this.fullKey(key));
    const result = await this.guard.run('cache.del', (redis) => redis.del(fullKeys));
    if (result === REDIS_UNAVAILABLE) {
      for (const key of fullKeys) {
        this.pendingInvalidations.add(key);
      }
      this.logger.warn(
        { keys, pending: this.pendingInvalidations.size },
        'Cache invalidation deferred until Redis is reachable',
      );
    }
  }

  /** Keys waiting to be invalidated (exposed for health reporting and tests). */
  get pendingInvalidationCount(): number {
    return this.pendingInvalidations.size;
  }

  async flushPendingInvalidations(): Promise<void> {
    if (this.pendingInvalidations.size === 0) {
      return;
    }
    const keys = [...this.pendingInvalidations];
    const result = await this.guard.run('cache.del', (redis) => redis.del(keys));
    if (result !== REDIS_UNAVAILABLE) {
      for (const key of keys) {
        this.pendingInvalidations.delete(key);
      }
      this.logger.info({ count: keys.length }, 'Replayed deferred cache invalidations');
    }
  }

  private fullKey(key: string): string {
    return `${this.namespace}:${key}`;
  }
}
