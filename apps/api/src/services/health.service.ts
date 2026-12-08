import { DependencyStatus, type Health } from '@krokos/shared';

import type { Clock } from '../domain/types.js';
import { REDIS_UNAVAILABLE, withTimeout, type RedisGuard } from '../lib/redis-guard.js';

export interface HealthServiceDeps {
  /** Resolves when a trivial query succeeds. */
  readonly pingDatabase: () => Promise<void>;
  readonly redis: RedisGuard;
  readonly clock: Clock;
  readonly version: string;
  readonly startedAt: Date;
  readonly databaseTimeoutMs?: number;
}

export interface HealthReport {
  readonly body: Health;
  /** 200 while PostgreSQL answers (Redis is optional), 503 otherwise. */
  readonly httpStatus: 200 | 503;
}

export class HealthService {
  constructor(private readonly deps: HealthServiceDeps) {}

  async check(): Promise<HealthReport> {
    const [database, redis] = await Promise.all([this.checkDatabase(), this.checkRedis()]);
    const healthy = database === DependencyStatus.UP && redis === DependencyStatus.UP;
    return {
      httpStatus: database === DependencyStatus.UP ? 200 : 503,
      body: {
        status: healthy ? 'ok' : 'degraded',
        version: this.deps.version,
        uptimeSeconds: Math.max(
          0,
          Math.round((this.deps.clock.now().getTime() - this.deps.startedAt.getTime()) / 1000),
        ),
        checks: { database, redis },
      },
    };
  }

  private async checkDatabase(): Promise<DependencyStatus> {
    try {
      // 5 s: a serverless Postgres (Neon free plan) suspends when idle and
      // its first query after waking can take a few seconds.
      await withTimeout(this.deps.pingDatabase(), this.deps.databaseTimeoutMs ?? 5_000, 'db.ping');
      return DependencyStatus.UP;
    } catch {
      return DependencyStatus.DOWN;
    }
  }

  private async checkRedis(): Promise<DependencyStatus> {
    const reply = await this.deps.redis.run('health.ping', (redis) => redis.ping());
    return reply === REDIS_UNAVAILABLE ? DependencyStatus.DOWN : DependencyStatus.UP;
  }
}
