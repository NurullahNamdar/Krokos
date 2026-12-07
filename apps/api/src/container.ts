import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { Env } from './config/env.js';
import type { AccessTokenIssuer, Clock } from './domain/types.js';
import { JoseAccessTokenIssuer } from './lib/access-token.js';
import { ResilientCache } from './lib/cache.js';
import { systemClock } from './lib/clock.js';
import {
  fingerprint,
  generateOpaqueToken,
  generatePublicCode,
  newId,
  sha256Hex,
} from './lib/crypto.js';
import { argon2PasswordHasher } from './lib/password.js';
import { createPrismaClient, pingDatabase } from './lib/prisma.js';
import { RedisGuard } from './lib/redis-guard.js';
import { bindRedisToGuard, createRedisClient, toRedisCommands } from './lib/redis.js';
import { PrismaMenuRepository } from './repositories/menu.repository.js';
import { PrismaOrderRepository } from './repositories/order.repository.js';
import { PrismaReservationRepository } from './repositories/reservation.repository.js';
import {
  PrismaRefreshTokenRepository,
  PrismaUserRepository,
} from './repositories/user.repository.js';
import { AuthService } from './services/auth.service.js';
import { HealthService } from './services/health.service.js';
import { MenuService } from './services/menu.service.js';
import { OrderService } from './services/order.service.js';
import { ReservationService } from './services/reservation.service.js';

/** Composition root: the only place that knows which implementation backs which interface. */
export interface AppContainer {
  readonly config: Env;
  readonly logger: Logger;
  readonly clock: Clock;
  readonly prisma: PrismaClient;
  readonly redis: Redis | null;
  readonly redisGuard: RedisGuard;
  readonly accessTokens: AccessTokenIssuer;
  readonly services: {
    readonly health: HealthService;
    readonly menu: MenuService;
    readonly reservations: ReservationService;
    readonly orders: OrderService;
    readonly auth: AuthService;
  };
}

export interface ContainerOverrides {
  readonly prisma?: PrismaClient;
  readonly clock?: Clock;
}

export function createContainer(
  config: Env,
  logger: Logger,
  overrides: ContainerOverrides = {},
): AppContainer {
  const clock = overrides.clock ?? systemClock;
  const prisma = overrides.prisma ?? createPrismaClient();

  const redis = config.REDIS_URL ? createRedisClient(config.REDIS_URL, logger) : null;
  const redisGuard = new RedisGuard(redis ? toRedisCommands(redis) : null, logger, clock);
  if (redis) {
    bindRedisToGuard(redis, redisGuard, logger);
  } else {
    logger.warn({}, 'REDIS_URL not set — running without Redis (degraded mode)');
  }
  const cache = new ResilientCache(redisGuard, logger);

  const menuRepository = new PrismaMenuRepository(prisma);
  const accessTokens = new JoseAccessTokenIssuer(
    config.JWT_ACCESS_SECRET,
    config.JWT_ACCESS_TTL_MINUTES * 60,
    clock,
  );

  return {
    config,
    logger,
    clock,
    prisma,
    redis,
    redisGuard,
    accessTokens,
    services: {
      health: new HealthService({
        pingDatabase: () => pingDatabase(prisma),
        redis: redisGuard,
        clock,
        version: config.APP_VERSION,
        startedAt: clock.now(),
      }),
      menu: new MenuService({ menu: menuRepository, cache, clock }),
      reservations: new ReservationService({
        reservations: new PrismaReservationRepository(prisma),
        clock,
        logger,
        generateCode: generatePublicCode,
      }),
      orders: new OrderService({
        orders: new PrismaOrderRepository(prisma),
        menu: menuRepository,
        clock,
        logger,
        generateCode: generatePublicCode,
        fingerprint,
      }),
      auth: new AuthService({
        users: new PrismaUserRepository(prisma),
        refreshTokens: new PrismaRefreshTokenRepository(prisma),
        passwords: argon2PasswordHasher,
        accessTokens,
        opaqueTokens: { generate: generateOpaqueToken, hash: sha256Hex },
        newId,
        clock,
        logger,
        config: {
          refreshTokenTtlMs: config.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
          reuseGraceMs: 10_000,
        },
      }),
    },
  };
}

/** Closes connections; safe to call more than once. */
export async function disposeContainer(container: AppContainer): Promise<void> {
  await Promise.allSettled([
    container.prisma.$disconnect(),
    container.redis ? container.redis.quit() : Promise.resolve(),
  ]);
}
