import { describe, expect, it } from 'vitest';

import { el } from '../src/i18n/locales/el';
import { en } from '../src/i18n/locales/en';
import { tr } from '../src/i18n/locales/tr';

const flatten = (value: object, prefix = ''): Map<string, string> =>
  new Map(
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'string'
        ? [[prefix + key, child] as const]
        : [...flatten(child as object, `${prefix}${key}.`)],
    ),
  );

const placeholders = (text: string): string[] =>
  [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1] ?? '').sort();

describe('dictionaries', () => {
  const reference = flatten(tr);

  it.each([
    ['en', en],
    ['el', el],
  ] as const)('%s has exactly the Turkish keys and the same placeholders', (_, dictionary) => {
    const other = flatten(dictionary);
    expect([...other.keys()].sort()).toEqual([...reference.keys()].sort());
    for (const [key, text] of reference) {
      expect(placeholders(other.get(key) ?? ''), key).toEqual(placeholders(text));
    }
  });

  it('has no empty strings (except text around an inline link, which word order may leave empty)', () => {
    for (const dictionary of [tr, en, el]) {
      for (const [key, text] of flatten(dictionary)) {
        if (/(Before|After)$/.test(key)) continue;
        expect(text.trim(), key).not.toBe('');
      }
    }
  });
});
