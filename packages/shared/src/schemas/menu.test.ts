import { describe, expect, it } from 'vitest';

import { issueCodes, issueMessages } from '../test-utils.js';
import { ValidationMessage } from '../validation-messages.js';
import {
  menuCategoryCreateSchema,
  menuItemCreateSchema,
  menuItemUpdateSchema,
  menuQuerySchema,
} from './menu.js';

const CATEGORY_ID = '2d0f6a7b-5e3c-4b4d-9a9f-8c7e6d5c4b32';

const kleftiko = {
  categoryId: CATEGORY_ID,
  slug: 'lamb-kleftiko',
  name: { tr: 'Kuzu Kleftiko', en: 'Lamb Kleftiko', el: 'Αρνί Κλέφτικο' },
  description: {
    tr: 'Kâğıtta 7 saat ağır ateşte pişmiş kuzu, safranlı patates.',
    en: 'Lamb slow-cooked in parchment for 7 hours, saffron potatoes.',
    el: 'Αρνί σιγοψημένο σε λαδόκολλα για 7 ώρες, πατάτες με κρόκο.',
  },
  priceMinor: 98_000,
  allergens: ['CELERY'],
  dietaryTags: ['GLUTEN_FREE'],
  isSignature: true,
} as const;

describe('menuItemCreateSchema', () => {
  it('applies defaults', () => {
    const item = menuItemCreateSchema.parse(kleftiko);
    expect(item.isAvailable).toBe(true);
    expect(item.sortOrder).toBe(0);
    expect(item.imageUrl).toBeNull();
  });

  it('requires every translation', () => {
    const result = menuItemCreateSchema.safeParse({
      ...kleftiko,
      name: { tr: 'Kuzu Kleftiko', en: 'Lamb Kleftiko' },
    });
    expect(Object.keys(issueMessages(result))).toContain('name.el');
  });

  it('rejects blank translations', () => {
    const result = menuItemCreateSchema.safeParse({
      ...kleftiko,
      name: { ...kleftiko.name, el: '   ' },
    });
    expect(issueMessages(result)['name.el']).toEqual([ValidationMessage.REQUIRED]);
  });

  it('rejects free prices, float prices and duplicate tags', () => {
    expect(menuItemCreateSchema.safeParse({ ...kleftiko, priceMinor: 0 }).success).toBe(false);
    expect(menuItemCreateSchema.safeParse({ ...kleftiko, priceMinor: 980.5 }).success).toBe(false);
    const duplicate = menuItemCreateSchema.safeParse({
      ...kleftiko,
      allergens: ['CELERY', 'CELERY'],
    });
    expect(issueMessages(duplicate)['allergens']).toEqual([ValidationMessage.DUPLICATE_VALUES]);
  });

  it('accepts only https image URLs or paths under the site /images/', () => {
    expect(
      menuItemCreateSchema.safeParse({ ...kleftiko, imageUrl: 'https://cdn.example.com/k.webp' })
        .success,
    ).toBe(true);
    expect(
      menuItemCreateSchema.safeParse({ ...kleftiko, imageUrl: '/images/menu/lamb-kleftiko.webp' })
        .success,
    ).toBe(true);
    for (const bad of [
      '//evil.example.com/k.webp',
      '/images/../admin.webp',
      '/images/menu/k.svg',
      '/api/v1/menu',
      'images/menu/k.webp',
    ]) {
      expect(menuItemCreateSchema.safeParse({ ...kleftiko, imageUrl: bad }).success).toBe(false);
    }
    expect(
      menuItemCreateSchema.safeParse({ ...kleftiko, imageUrl: 'http://cdn.example.com/k.webp' })
        .success,
    ).toBe(false);
    expect(
      menuItemCreateSchema.safeParse({ ...kleftiko, imageUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });
});

describe('dish details', () => {
  it('accepts portion, nutrition and ingredients, or null for each', () => {
    const withDetails = menuItemCreateSchema.safeParse({
      ...kleftiko,
      portion: { amount: 500, unit: 'G' },
      nutrition: { kcal: 890, proteinG: 55, carbsG: 48, fatG: 52 },
      ingredients: { tr: 'Kuzu, patates', en: 'Lamb, potatoes', el: 'Αρνί, πατάτες' },
    });
    expect(withDetails.success).toBe(true);
    const parsed = menuItemCreateSchema.parse(kleftiko);
    expect([parsed.portion, parsed.nutrition, parsed.ingredients]).toEqual([null, null, null]);
  });

  it('rejects fractional, negative or unbounded values and partial groups', () => {
    for (const patch of [
      { portion: { amount: 0, unit: 'G' } },
      { portion: { amount: 250.5, unit: 'ML' } },
      { portion: { amount: 250, unit: 'KG' } },
      { portion: { amount: 250 } },
      { nutrition: { kcal: -1, proteinG: 1, carbsG: 1, fatG: 1 } },
      { nutrition: { kcal: 300, proteinG: Number.NaN, carbsG: 1, fatG: 1 } },
      { nutrition: { kcal: 300 } },
      { ingredients: { tr: 'Kuzu', en: '', el: 'Αρνί' } },
      { ingredients: { tr: `Kuzu${String.fromCharCode(10)}Patates`, en: 'Lamb', el: 'Αρνί' } },
    ]) {
      expect(menuItemCreateSchema.safeParse({ ...kleftiko, ...patch }).success).toBe(false);
    }
  });
});

describe('menuItemUpdateSchema', () => {
  it('accepts a partial patch without injecting defaults', () => {
    expect(menuItemUpdateSchema.parse({ priceMinor: 99_000 })).toEqual({ priceMinor: 99_000 });
  });

  it('stays strict after .partial()', () => {
    expect(issueCodes(menuItemUpdateSchema.safeParse({ priceMinor: 1, id: 'x' }))).toContain(
      'unrecognized_keys',
    );
  });

  it('rejects an empty patch', () => {
    expect(issueMessages(menuItemUpdateSchema.safeParse({}))['']).toEqual([
      ValidationMessage.NO_CHANGES,
    ]);
  });
});

describe('menuCategoryCreateSchema', () => {
  it('defaults description, order and visibility', () => {
    expect(
      menuCategoryCreateSchema.parse({
        slug: 'meze',
        name: { tr: 'Mezeler', en: 'Meze', el: 'Μεζέδες' },
      }),
    ).toEqual({
      slug: 'meze',
      name: { tr: 'Mezeler', en: 'Meze', el: 'Μεζέδες' },
      description: null,
      sortOrder: 0,
      isActive: true,
    });
  });
});

describe('menuQuerySchema', () => {
  it('accepts supported locales only', () => {
    expect(menuQuerySchema.parse({ locale: 'el' })).toEqual({ locale: 'el' });
    expect(menuQuerySchema.parse({})).toEqual({});
    expect(menuQuerySchema.safeParse({ locale: 'de' }).success).toBe(false);
  });
});
