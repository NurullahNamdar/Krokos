import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

import type { Clock } from '../domain/types.js';
import { Errors } from '../lib/errors.js';
import { ResilientRateLimitStore } from '../lib/rate-limit-store.js';
import type { RedisGuard } from '../lib/redis-guard.js';

export interface RateLimitPolicy {
  readonly windowMs: number;
  readonly limit: number;
  /** Count only failed attempts (e.g. wrong passwords). */
  readonly skipSuccessfulRequests?: boolean;
}

const MINUTE = 60_000;

/**
 * Per-client limits. Keys are the client IP as resolved through the trusted
 * proxy chain (`trust proxy`), with IPv6 addresses grouped by /56 subnet.
 */
export const RATE_LIMITS = {
  /** Everything under /api. */
  global: { windowMs: MINUTE, limit: 300 },
  /** Brute-force protection: only failed sign-ins count. */
  login: { windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true },
  refresh: { windowMs: 15 * MINUTE, limit: 60 },
  reservationCreate: { windowMs: 60 * MINUTE, limit: 10 },
  orderCreate: { windowMs: 60 * MINUTE, limit: 20 },
  /** Code + e-mail lookups: slows down guessing of booking codes. */
  lookup: { windowMs: 15 * MINUTE, limit: 30 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export function createRateLimiter(
  name: RateLimitName,
  deps: { readonly guard: RedisGuard; readonly clock: Clock },
  policy: RateLimitPolicy = RATE_LIMITS[name],
): RequestHandler {
  return rateLimit({
    windowMs: policy.windowMs,
    limit: policy.limit,
    skipSuccessfulRequests: policy.skipSuccessfulRequests ?? false,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // A separate store per limiter (express-rate-limit forbids sharing one).
    store: new ResilientRateLimitStore(deps.guard, deps.clock, { prefix: name }),
    handler: (_req, _res, next, options) => {
      next(Errors.rateLimited(Math.ceil(options.windowMs / 1000)));
    },
  });
}

export type RateLimiters = Readonly<Record<RateLimitName, RequestHandler>>;

export function createRateLimiters(deps: {
  readonly guard: RedisGuard;
  readonly clock: Clock;
}): RateLimiters {
  return {
    global: createRateLimiter('global', deps),
    login: createRateLimiter('login', deps),
    refresh: createRateLimiter('refresh', deps),
    reservationCreate: createRateLimiter('reservationCreate', deps),
    orderCreate: createRateLimiter('orderCreate', deps),
    lookup: createRateLimiter('lookup', deps),
  };
}
