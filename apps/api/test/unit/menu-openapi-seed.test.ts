import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  ErrorCode,
  LOCALES,
  menuCategoryCreateSchema,
  menuItemCreateSchema,
  type MenuItemCreate,
} from '@krokos/shared';

import { SEED_MENU, seedMenuImageUrl } from '../../prisma/seed-data.js';
import { SEED_MENU_DETAILS } from '../../prisma/seed-details.js';
import { ResilientCache } from '../../src/lib/cache.js';
import { canonicalJson, fingerprint } from '../../src/lib/crypto.js';
import { RedisGuard } from '../../src/lib/redis-guard.js';
import { buildOpenApiDocument } from '../../src/openapi/document.js';
import { MenuService, menuCacheKey } from '../../src/services/menu.service.js';
import { expectAppError } from '../helpers/assertions.js';
import { FakeClock, FakeRedis, InMemoryMenuRepository, MemoryLogger } from '../helpers/fakes.js';

function setupMenu() {
  const clock = new FakeClock(new Date('2026-12-08T16:00:00Z'));
  const logger = new MemoryLogger();
  const redis = new FakeRedis(clock);
  const guard = new RedisGuard(redis, logger, clock);
  const repo = new InMemoryMenuRepository();
  const service = new MenuService({ menu: repo, cache: new ResilientCache(guard, logger), clock });
  const meze = repo.addCategory({ slug: 'meze' });
  const empty = repo.addCategory({ slug: 'empty' });
  const fava = repo.addItem(meze.id, { slug: 'fava' });
  return { service, repo, redis, meze, empty, fava };
}

describe('MenuService', () => {
  it('serves the menu from cache after the first request', async () => {
    const { service, repo } = setupMenu();
    expect((await service.getPublicMenu('el')).source).toBe('origin');
    const second = await service.getPublicMenu('el');
    expect(second.source).toBe('cache');
    expect(repo.publishedMenuCalls).toBe(1);
    expect(second.menu.categories.map((c) => c.slug)).toEqual(['meze']); // empty categories hidden
    expect(second.menu.categories[0]?.items[0]?.name).toBe('Φάβα');
  });

  it('keeps serving the menu from PostgreSQL when Redis is down', async () => {
    const { service, redis, repo } = setupMenu();
    redis.failure = 'error';
    expect((await service.getPublicMenu('tr')).menu.categories).toHaveLength(1);
    expect((await service.getPublicMenu('tr')).source).toBe('origin');
    expect(repo.publishedMenuCalls).toBe(2);
  });

  it('invalidates every language after an edit', async () => {
    const { service, redis, fava } = setupMenu();
    for (const locale of LOCALES) {
      await service.getPublicMenu(locale);
    }
    await service.updateItem(fava.id, { priceMinor: 40_000 });
    for (const locale of LOCALES) {
      expect(redis.data.has(`krokos:${menuCacheKey(locale)}`)).toBe(false);
    }
    expect((await service.getPublicMenu('tr')).menu.categories[0]?.items[0]?.priceMinor).toBe(
      40_000,
    );
  });

  it('archives instead of deleting, hiding the dish from the public menu', async () => {
    const { service, fava } = setupMenu();
    const archived = await service.archiveItem(fava.id);
    expect(archived.archivedAt).toBe('2026-12-08T16:00:00.000Z');
    expect((await service.getPublicMenu('tr')).menu.categories).toEqual([]);
  });

  it('maps duplicate slugs and unknown categories to client errors', async () => {
    const { service, meze } = setupMenu();
    const base: MenuItemCreate = {
      categoryId: meze.id,
      slug: 'fava',
      name: { tr: 'A', en: 'A', el: 'A' },
      description: { tr: 'A', en: 'A', el: 'A' },
      priceMinor: 1,
      allergens: [],
      dietaryTags: [],
      isSignature: false,
      isAvailable: true,
      sortOrder: 0,
      imageUrl: null,
      portion: null,
      nutrition: null,
      ingredients: null,
    };
    await expectAppError(service.createItem(base), 409, ErrorCode.CONFLICT);
    await expectAppError(
      service.createItem({
        ...base,
        slug: 'yeni',
        categoryId: '00000000-0000-4000-8000-000000000000',
      }),
      400,
      ErrorCode.BAD_REQUEST,
    );
    await expectAppError(
      service.updateItem('00000000-0000-4000-8000-000000000000', { priceMinor: 1 }),
      404,
      ErrorCode.NOT_FOUND,
    );
  });
});

describe('idempotency fingerprint', () => {
  it('ignores key order and undefined fields', () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 2], c: undefined } })).toBe('{"a":{"d":[1,2]},"b":1}');
    expect(fingerprint({ a: 1, b: 2 })).toBe(fingerprint({ b: 2, a: 1 }));
    expect(fingerprint({ a: 1 }) === fingerprint({ a: 2 })).toBe(false);
  });
});

describe('OpenAPI document', () => {
  const document = buildOpenApiDocument({ version: '0.1.0' });
  const json = JSON.stringify(document);

  it('is a serialisable OpenAPI 3.1 document', () => {
    expect(document['openapi']).toBe('3.1.0');
    expect(json.includes('"$schema"')).toBe(false);
  });

  it('documents the required endpoints', () => {
    const paths = Object.keys(document['paths'] as Record<string, unknown>);
    for (const path of [
      '/api/v1/health',
      '/api/v1/menu',
      '/api/v1/reservations',
      '/api/v1/orders',
      '/api/v1/orders/quote',
      '/api/v1/auth/login',
      '/api/v1/auth/refresh',
      '/api/v1/admin/orders/{id}/status',
    ]) {
      expect(paths).toContain(path);
    }
  });

  it('resolves every $ref', () => {
    const components = document['components'] as Record<string, Record<string, unknown>>;
    const refs = [...json.matchAll(/"\$ref":"#\/components\/(\w+)\/([^"]+)"/g)];
    expect(refs.length > 50).toBe(true);
    for (const [, section = '', name = ''] of refs) {
      expect(components[section]?.[name] !== undefined).toBe(true);
    }
  });

  it('has unique operation ids', () => {
    const ids = json.match(/"operationId":"[^"]+"/g) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never documents a client-supplied price on order requests', () => {
    const schemas = (document['components'] as Record<string, Record<string, unknown>>)['schemas'];
    const orderRequest = JSON.stringify(schemas?.['OrderCreateRequest']);
    for (const forbidden of ['priceMinor', 'unitPriceMinor', 'totalMinor', 'subtotalMinor']) {
      expect(orderRequest.includes(forbidden)).toBe(false);
    }
  });
});

describe('seed menu', () => {
  const items = SEED_MENU.flatMap((category) => category.items);

  it('passes the admin write schemas, so the seed can never bypass validation', () => {
    for (const [index, category] of SEED_MENU.entries()) {
      const parsed = menuCategoryCreateSchema.safeParse({
        slug: category.slug,
        name: category.name,
        description: category.description,
        sortOrder: index,
      });
      expect(parsed.success ? 'ok' : JSON.stringify(parsed.error.issues)).toBe('ok');
      for (const item of category.items) {
        const parsedItem = menuItemCreateSchema.safeParse({
          ...item,
          imageUrl: seedMenuImageUrl(item.slug),
          ...SEED_MENU_DETAILS[item.slug],
          categoryId: '00000000-0000-4000-8000-000000000000',
          allergens: [...item.allergens],
          dietaryTags: [...item.dietaryTags],
        });
        expect(
          parsedItem.success ? 'ok' : `${item.slug}: ${JSON.stringify(parsedItem.error.issues)}`,
        ).toBe('ok');
      }
    }
  });

  it('has unique slugs and the signature dishes the brand is built on', () => {
    const slugs = items.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const signature of ['santorini-fava', 'saffron-seafood-kritharaki', 'lamb-kleftiko']) {
      expect(items.find((item) => item.slug === signature)?.isSignature).toBe(true);
    }
    expect(items.length >= 20).toBe(true);
  });

  it('ships portion, nutrition and ingredients for every dish, and nothing else', () => {
    const slugs = items.map((item) => item.slug).sort();
    expect(Object.keys(SEED_MENU_DETAILS).sort()).toEqual(slugs);
  });

  it('keeps calories consistent with the macronutrients (4/4/9 kcal per gram, ±15%)', () => {
    const off = Object.entries(SEED_MENU_DETAILS)
      .map(([slug, { nutrition }]) => {
        const fromMacros = 4 * nutrition.proteinG + 4 * nutrition.carbsG + 9 * nutrition.fatG;
        return { slug, kcal: nutrition.kcal, fromMacros };
      })
      .filter(({ kcal, fromMacros }) => Math.abs(kcal - fromMacros) > kcal * 0.15);
    expect(off).toEqual([]);
  });

  it('measures drinks in millilitres and food in grams', () => {
    for (const category of SEED_MENU) {
      for (const item of category.items) {
        const unit = SEED_MENU_DETAILS[item.slug]?.portion.unit;
        expect(`${item.slug}: ${String(unit)}`).toBe(
          `${item.slug}: ${category.slug === 'soft-drinks' ? 'ML' : 'G'}`,
        );
      }
    }
  });

  it('ships a photo for every dish', () => {
    const publicDir = fileURLToPath(new URL('../../../web/public', import.meta.url));
    const missing = items
      .map((item) => seedMenuImageUrl(item.slug))
      .filter((url) => !existsSync(join(publicDir, url)));
    expect(missing).toEqual([]);
  });

  it('keeps dietary tags consistent with the declared allergens', () => {
    const seaAnimals = ['FISH', 'CRUSTACEANS', 'MOLLUSCS'] as const;
    const animalProducts = [...seaAnimals, 'MILK', 'EGGS'] as const;
    const conflicts: string[] = [];
    for (const item of items) {
      const has = (allergen: string) => item.allergens.some((a) => a === allergen);
      if (item.dietaryTags.includes('VEGAN') && animalProducts.some(has)) {
        conflicts.push(`${item.slug}: vegan with animal allergens`);
      }
      if (item.dietaryTags.includes('VEGETARIAN') && seaAnimals.some(has)) {
        conflicts.push(`${item.slug}: vegetarian with seafood`);
      }
      if (item.dietaryTags.includes('GLUTEN_FREE') && has('GLUTEN')) {
        conflicts.push(`${item.slug}: gluten-free with gluten`);
      }
    }
    expect(conflicts).toEqual([]);
  });
});
