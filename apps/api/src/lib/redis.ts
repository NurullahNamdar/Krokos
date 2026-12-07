import { Redis } from 'ioredis';

import type { Logger } from '../domain/types.js';
import type { RedisCommands, RedisGuard } from './redis-guard.js';

/**
 * ioredis is configured to *never* make a request wait for Redis:
 *   - enableOfflineQueue: false → commands fail immediately while disconnected
 *     (RedisGuard then falls back) instead of queueing until a reconnect;
 *   - maxRetriesPerRequest: 1 → no long per-command retry loops;
 *   - the client keeps reconnecting in the background with capped back-off.
 */
export function createRedisClient(url: string, logger: Logger): Redis {
  const client = new Redis(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    enableReadyCheck: true,
    retryStrategy: (attempt) => Math.min(attempt * 250, 5_000),
  });
  let lastErrorLoggedAt = 0;
  client.on('error', (error: Error) => {
    // ioredis emits an error on every failed reconnect; log at most every 30s.
    const now = Date.now();
    if (now - lastErrorLoggedAt > 30_000) {
      lastErrorLoggedAt = now;
      logger.warn({ error: error.message }, 'Redis connection error');
    }
  });
  return client;
}

/** Wires connection events to the guard so it can recover and replay deferred work. */
export function bindRedisToGuard(client: Redis, guard: RedisGuard, logger: Logger): void {
  client.on('ready', () => {
    logger.info({}, 'Redis connected');
    guard.notifyReady();
  });
}

/** Starts connecting without blocking startup: the API serves requests with or without Redis. */
export function connectInBackground(client: Redis, logger: Logger): void {
  client.connect().catch((error: unknown) => {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error) },
      'Redis not reachable at startup — continuing in degraded mode and retrying in the background',
    );
  });
}

export function toRedisCommands(client: Redis): RedisCommands {
  return {
    get status() {
      return client.status;
    },
    get: (key) => client.get(key),
    setWithTtl: async (key, value, ttlMs) => {
      await client.set(key, value, 'PX', ttlMs);
    },
    del: (keys) => (keys.length === 0 ? Promise.resolve(0) : client.del(...keys)),
    decr: (key) => client.decr(key),
    evalScript: (script, keys, args) => client.eval(script, keys.length, ...keys, ...args),
    ping: () => client.ping(),
  };
}
