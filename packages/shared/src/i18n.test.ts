import { describe, expect, it } from 'vitest';

import { LOCALES } from './enums.js';
import {
  LOCALE_ENDONYMS,
  LOCALE_TAGS,
  isLocale,
  negotiateLocale,
  resolveLocalized,
} from './i18n.js';

describe('negotiateLocale', () => {
  it.each([
    [undefined, 'tr'],
    ['', 'tr'],
    ['el-GR,el;q=0.9,en;q=0.8', 'el'],
    ['de-DE,de;q=0.9,en-US;q=0.8', 'en'],
    ['en;q=0.5, el;q=0.9', 'el'],
    ['fr, *;q=0.1', 'tr'],
    ['el;q=0, en', 'en'],
    ['tr-TR', 'tr'],
    ['xx;q=abc, en;q=0.1', 'en'],
  ])('%j → %s', (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });

  it('uses the given fallback', () => {
    expect(negotiateLocale('ja-JP', 'en')).toBe('en');
  });
});

describe('resolveLocalized', () => {
  it('returns the requested language and falls back to Turkish when blank', () => {
    const text = { tr: 'Kuzu kleftiko', en: 'Lamb kleftiko', el: '  ' };
    expect(resolveLocalized(text, 'en')).toBe('Lamb kleftiko');
    expect(resolveLocalized(text, 'el')).toBe('Kuzu kleftiko');
  });
});

describe('locale tables', () => {
  it('cover every locale', () => {
    for (const locale of LOCALES) {
      expect(isLocale(locale)).toBe(true);
      expect(typeof LOCALE_TAGS[locale]).toBe('string');
      expect(typeof LOCALE_ENDONYMS[locale]).toBe('string');
    }
    expect(isLocale('de')).toBe(false);
    expect(isLocale(42)).toBe(false);
  });
});
