import * as z from 'zod';

import { DEFAULT_LOCALE, LOCALES, type Locale } from './enums.js';
import { singleLineTextSchema, multiLineTextSchema } from './primitives.js';

/** BCP 47 tags used for `Intl` formatting and the HTML `lang` attribute. */
export const LOCALE_TAGS: Readonly<Record<Locale, string>> = Object.freeze({
  tr: 'tr-TR',
  en: 'en-GB',
  el: 'el-GR',
});

/** Each language's name in that language (for the language switcher). */
export const LOCALE_ENDONYMS: Readonly<Record<Locale, string>> = Object.freeze({
  tr: 'Türkçe',
  en: 'English',
  el: 'Ελληνικά',
});

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Content stored in every supported language (menu names, descriptions…). */
export type LocalizedText = Readonly<Record<Locale, string>>;

/**
 * Write-side schema for translatable content. Every locale is required, so a
 * dish can never go live with a missing Greek or English name. The `satisfies`
 * clause turns "added a locale but forgot the schema" into a compile error.
 */
export function localizedTextSchema(options: {
  readonly min?: number;
  readonly max: number;
  readonly multiline?: boolean;
}) {
  const field = options.multiline
    ? multiLineTextSchema({ min: options.min ?? 1, max: options.max })
    : singleLineTextSchema({ min: options.min ?? 1, max: options.max });
  const shape = { tr: field, en: field, el: field } satisfies Record<Locale, typeof field>;
  return z.strictObject(shape);
}

/** Read-side schema for translatable content returned by the API. */
export const localizedTextResponseSchema = z.object({
  tr: z.string(),
  en: z.string(),
  el: z.string(),
} satisfies Record<Locale, z.ZodString>);

/** Picks the requested translation, falling back to the default locale when empty. */
export function resolveLocalized(text: LocalizedText, locale: Locale): string {
  const value = text[locale];
  return value.trim().length > 0 ? value : text[DEFAULT_LOCALE];
}

/**
 * Chooses the best supported locale for an `Accept-Language` header
 * (RFC 9110 §12.5.4): highest q-value wins, ties keep header order, region
 * subtags fall back to their primary language ("el-CY" → "el").
 */
export function negotiateLocale(
  acceptLanguage: string | null | undefined,
  fallback: Locale = DEFAULT_LOCALE,
): Locale {
  if (!acceptLanguage) {
    return fallback;
  }

  const candidates = acceptLanguage
    .split(',')
    .map((part, index) => {
      const [rawTag = '', ...params] = part.trim().split(';');
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const q = qParam === undefined ? 1 : Number.parseFloat(qParam.slice(2));
      return { tag: rawTag.trim().toLowerCase(), q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((candidate) => candidate.tag.length > 0 && candidate.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { tag } of candidates) {
    if (tag === '*') {
      return fallback;
    }
    const primary = tag.split('-')[0];
    if (isLocale(primary)) {
      return primary;
    }
  }
  return fallback;
}
