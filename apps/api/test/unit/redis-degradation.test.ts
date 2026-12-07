import { describe, expect, it } from 'vitest';
import * as z from 'zod';

import { ResilientCache } from '../../src/lib/cache.js';
import { ResilientRateLimitStore, InMemoryWindowCounter } from '../../src/lib/rate-limit-store.js';
import { REDIS_UNAVAILABLE, RedisGuard } from '../../src/lib/redis-guard.js';
import { FakeClock, FakeRedis, MemoryLogger } from '../helpers/fakes.js';

const setup = (options: { withRedis?: boolean } = {}) => {
  const clock = new FakeClock(new Date('2026-12-08T15:00:00Z'));
  const logger = new MemoryLogger();
  const redis = new FakeRedis(clock);
  const guard = new RedisGuard(options.withRedis === false ? null : redis, logger, clock, {
    operationTimeoutMs: 20,
    failureThreshold: 3,
    openDurationMs: 10_000,
  });
  return { clock, logger, redis, guard };
};

describe('RedisGuard', () => {
  it('reports unavailable without touching anything when Redis is not configured', async () => {
    const { guard } = setup({ withRedis: false });
    expect(guard.configured).toBe(false);
    expect(await guard.run('get', (r) => r.get('k'))).toBe(REDIS_UNAVAILABLE);
  });

  it('skips commands while disconnected and logs the outage once', async () => {
    const { guard, redis, logger } = setup();
    redis.status = 'reconnecting';
    for (let i = 0; i < 5; i += 1) {
      expect(await guard.run('get', (r) => r.get('k'))).toBe(REDIS_UNAVAILABLE);
    }
    expect(redis.calls).toBe(0);
    expect(logger.count('warn')).toBe(1);
  });

  it('opens the circuit after consecutive failures and stops calling Redis', async () => {
    const { guard, redis, clock } = setup();
    redis.failure = 'error';
    for (let i = 0; i < 3; i += 1) {
      expect(await guard.run('get', (r) => r.get('k'))).toBe(REDIS_UNAVAILABLE);
    }
    expect(guard.snapshot().circuitOpen).toBe(true);
    const callsWhenOpened = redis.calls;

    await guard.run('get', (r) => r.get('k'));
    expect(redis.calls).toBe(callsWhenOpened);

    // After the cool-down one trial command is let through; success closes the circuit.
    redis.failure = 'none';
    clock.advance(10_001);
    expect(await guard.run('get', (r) => r.get('k'))).toBe(null);
    expect(guard.snapshot()).toEqual({
      configured: true,
      connection: 'ready',
      circuitOpen: false,
      consecutiveFailures: 0,
    });
  });

  it('times out a hanging command instead of blocking the request', async () => {
    const { guard, redis } = setup();
    redis.failure = 'hang';
    const started = Date.now();
    expect(await guard.run('get', (r) => r.get('k'))).toBe(REDIS_UNAVAILABLE);
    expect(Date.now() - started < 1_000).toBe(true);
  });

  it('notifies listeners and logs recovery on reconnect', async () => {
    const { guard, redis, logger } = setup();
    let notified = 0;
    guard.onReady(() => {
      notified += 1;
    });
    redis.status = 'reconnecting';
    await guard.run('get', (r) => r.get('k'));
    redis.status = 'ready';
    guard.notifyReady();
    expect(notified).toBe(1);
    expect(
      logger.entries.some((e) => e.level === 'info' && e.msg?.includes('leaving degraded')),
    ).toBe(true);
  });
});

describe('ResilientCache', () => {
  const schema = z.object({ dish: z.string(), priceMinor: z.int() });
  const value = { dish: 'Kleftiko', priceMinor: 125_000 };

  it('loads from origin on a miss and from Redis afterwards', async () => {
    const { guard, logger } = setup();
    const cache = new ResilientCache(guard, logger);
    let loads = 0;
    const loader = () => {
      loads += 1;
      return Promise.resolve(value);
    };
    expect(await cache.getOrLoad('menu', 60, schema, loader)).toEqual({ value, source: 'origin' });
    expect(await cache.getOrLoad('menu', 60, schema, loader)).toEqual({ value, source: 'cache' });
    expect(loads).toBe(1);
  });

  it('serves every request from origin while Redis is down, without throwing', async () => {
    const { guard, logger, redis } = setup();
    const cache = new ResilientCache(guard, logger);
    redis.failure = 'error';
    let loads = 0;
    for (let i = 0; i < 4; i += 1) {
      const result = await cache.getOrLoad('menu', 60, schema, () => {
        loads += 1;
        return Promise.resolve(value);
      });
      expect(result.source).toBe('origin');
    }
    expect(loads).toBe(4);
  });

  it('expires entries after their TTL', async () => {
    const { guard, logger, clock } = setup();
    const cache = new ResilientCache(guard, logger);
    await cache.set('menu', value, 60);
    clock.advance(61_000);
    expect(await cache.get('menu', schema)).toBeUndefined();
  });

  it('treats entries in an outdated shape or invalid JSON as misses', async () => {
    const { guard, logger, redis } = setup();
    const cache = new ResilientCache(guard, logger);
    await redis.setWithTtl('krokos:old', JSON.stringify({ dish: 'Kleftiko', price: 1250 }), 60_000);
    await redis.setWithTtl('krokos:broken', '{not json', 60_000);
    expect(await cache.get('old', schema)).toBeUndefined();
    expect(await cache.get('broken', schema)).toBeUndefined();
  });

  it('replays invalidations that failed during an outage once Redis is back', async () => {
    const { guard, logger, redis } = setup();
    const cache = new ResilientCache(guard, logger);
    await cache.set('menu:tr', value, 300);

    redis.status = 'reconnecting';
    await cache.invalidate(['menu:tr']);
    expect(cache.pendingInvalidationCount).toBe(1);

    redis.status = 'ready';
    guard.notifyReady();
    await new Promise((resolve) => setImmediate(resolve));
    expect(cache.pendingInvalidationCount).toBe(0);
    expect(await cache.get('menu:tr', schema)).toBeUndefined();
  });
});

describe('ResilientRateLimitStore', () => {
  it('shares counts between API instances through Redis', async () => {
    const { guard, redis, clock, logger } = setup();
    const otherGuard = new RedisGuard(redis.connectAnother(), logger, clock);
    const a = new ResilientRateLimitStore(guard, clock, { prefix: 'login' });
    const b = new ResilientRateLimitStore(otherGuard, clock, { prefix: 'login' });
    a.init({ windowMs: 60_000 });
    b.init({ windowMs: 60_000 });

    await a.increment('1.2.3.4');
    await b.increment('1.2.3.4');
    const third = await a.increment('1.2.3.4');
    expect(third.totalHits).toBe(3);
    expect(third.resetTime?.toISOString()).toBe('2026-12-08T15:01:00.000Z');
  });

  it('keeps limiting in memory while Redis is down', async () => {
    const { guard, redis, clock } = setup();
    const store = new ResilientRateLimitStore(guard, clock, { prefix: 'orders' });
    store.init({ windowMs: 60_000 });
    redis.failure = 'error';

    expect((await store.increment('ip')).totalHits).toBe(1);
    expect((await store.increment('ip')).totalHits).toBe(2);
    clock.advance(60_001);
    expect((await store.increment('ip')).totalHits).toBe(1);
  });

  it('supports decrement and reset', async () => {
    const { guard, clock } = setup();
    const store = new ResilientRateLimitStore(guard, clock, { prefix: 'p' });
    store.init({ windowMs: 60_000 });
    await store.increment('ip');
    await store.increment('ip');
    await store.decrement('ip');
    expect((await store.increment('ip')).totalHits).toBe(2);
    await store.resetKey('ip');
    expect((await store.increment('ip')).totalHits).toBe(1);
  });
});

describe('InMemoryWindowCounter', () => {
  it('stays bounded under a flood of distinct keys', () => {
    const counter = new InMemoryWindowCounter(100);
    for (let i = 0; i < 5_000; i += 1) {
      counter.increment(`ip-${String(i)}`, 0, 60_000);
    }
    expect(counter.size <= 1_100).toBe(true);
  });
});
