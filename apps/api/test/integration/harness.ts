import type { Express } from 'express';

import { createApp } from '../../src/app.js';
import { loadEnv, type Env } from '../../src/config/env.js';
import { createContainer, disposeContainer, type AppContainer } from '../../src/container.js';
import { createLogger } from '../../src/lib/logger.js';
import { FakeClock } from '../helpers/fakes.js';

/**
 * Integration tests run the real app against real PostgreSQL and Redis:
 *
 *   DATABASE_URL=postgresql://…/krokos_test REDIS_URL=redis://… pnpm --filter @krokos/api test:integration
 *
 * The database must be migrated (`prisma migrate deploy`) and is truncated
 * between tests — never point these variables at a database you care about.
 */

/** Tuesday 2026-12-08 19:00 in Istanbul: open for orders and bookings. */
export const TEST_NOW = '2026-12-08T16:00:00Z';

export interface TestApp {
  readonly app: Express;
  readonly container: AppContainer;
  readonly clock: FakeClock;
  close(): Promise<void>;
}

export function testEnv(overrides: Record<string, string | undefined> = {}): Env {
  const databaseUrl = process.env['DATABASE_URL'];
  if (!databaseUrl?.includes('test')) {
    throw new Error(
      'Integration tests require DATABASE_URL pointing at a dedicated *test* database',
    );
  }
  return loadEnv({
    DATABASE_URL: databaseUrl,
    REDIS_URL: process.env['REDIS_URL'],
    JWT_ACCESS_SECRET: 'integration-test-secret-that-is-long-enough-123',
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:5173',
    ...overrides,
  });
}

async function waitForRedis(container: AppContainer): Promise<void> {
  const redis = container.redis;
  if (!redis) {
    return;
  }
  await redis.connect().catch(() => undefined);
  for (let attempt = 0; attempt < 50 && redis.status !== 'ready'; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

export async function startTestApp(
  overrides: Record<string, string | undefined> = {},
): Promise<TestApp> {
  const config = testEnv(overrides);
  const clock = new FakeClock(new Date(TEST_NOW));
  const container = createContainer(config, createLogger(config), { clock });
  await waitForRedis(container);
  if (container.redis?.status === 'ready') {
    await container.redis.flushdb();
  }
  return {
    app: createApp(container),
    container,
    clock,
    close: () => disposeContainer(container),
  };
}

export async function resetDatabase(container: AppContainer): Promise<void> {
  await container.prisma.$executeRawUnsafe(
    'TRUNCATE order_items, orders, reservations, menu_items, menu_categories, refresh_tokens, users RESTART IDENTITY CASCADE',
  );
}

/** Minimal menu: one active category with two dishes. */
export async function seedTestMenu(container: AppContainer) {
  const category = await container.prisma.menuCategory.create({
    data: { slug: 'meze', nameTr: 'Mezeler', nameEn: 'Meze', nameEl: 'Μεζέδες' },
  });
  const kleftiko = await container.prisma.menuItem.create({
    data: {
      categoryId: category.id,
      slug: 'lamb-kleftiko',
      nameTr: 'Kuzu Kleftiko',
      nameEn: 'Lamb Kleftiko',
      nameEl: 'Αρνί κλέφτικο',
      descriptionTr: 'Ağır ateşte kuzu.',
      descriptionEn: 'Slow-cooked lamb.',
      descriptionEl: 'Σιγοψημένο αρνί.',
      priceMinor: 125_000,
      allergens: ['MILK'],
      dietaryTags: ['GLUTEN_FREE'],
      isSignature: true,
    },
  });
  const fava = await container.prisma.menuItem.create({
    data: {
      categoryId: category.id,
      slug: 'santorini-fava',
      nameTr: 'Santorini Favası',
      nameEn: 'Santorini Fava',
      nameEl: 'Φάβα Σαντορίνης',
      descriptionTr: 'Sarı bezelye püresi.',
      descriptionEn: 'Yellow split pea purée.',
      descriptionEl: 'Φάβα.',
      priceMinor: 38_000,
      dietaryTags: ['VEGAN', 'GLUTEN_FREE'],
    },
  });
  return { category, kleftiko, fava };
}
