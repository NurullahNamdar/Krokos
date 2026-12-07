import { MAX_MONEY_MINOR, formatMoney as formatMinor, type Locale } from '@krokos/shared';

export const formatMoney = (amountMinor: number, locale: Locale): string =>
  formatMinor(amountMinor, locale);

/** "2026-12-24" → "Thursday, 24 December" in the given BCP 47 locale, without TZ shifts. */
export function formatDate(isoDate: string, localeTag: string, withWeekday = true): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  return new Intl.DateTimeFormat(localeTag, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    ...(withWeekday ? { weekday: 'long' } : {}),
  }).format(date);
}

export function formatDateTime(isoInstant: string, localeTag: string, timeZone: string): string {
  return new Intl.DateTimeFormat(localeTag, {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoInstant));
}

/** Weekday name for 0 (Sunday) … 6 (Saturday). */
export function weekdayName(weekday: number, localeTag: string): string {
  // 2026-12-06 is a Sunday.
  return new Intl.DateTimeFormat(localeTag, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, 11, 6 + weekday)),
  );
}

/**
 * Parses a lira amount typed by staff ("1.250,50", "1250.5", "980") into
 * kuruş without floating-point arithmetic. Returns null for anything invalid.
 */
export function parseLiraToMinor(input: string): number | null {
  const compact = input.trim().replace(/\s|₺/g, '');
  if (compact === '') {
    return null;
  }
  // The last "," or "." followed by 1–2 digits is the decimal separator; all
  // other separators are thousands separators.
  const match = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(compact);
  const wholePart = match?.[1]?.replace(/[.,]/g, '') ?? '';
  const fraction = match?.[2] ?? '';
  if (!/^\d+$/.test(wholePart)) {
    return null;
  }
  const minor = Number(wholePart) * 100 + Number(fraction.padEnd(2, '0') || '0');
  return Number.isSafeInteger(minor) && minor <= MAX_MONEY_MINOR ? minor : null;
}

/** Kuruş → "1250,50" for editing in a text field (Turkish decimal comma). */
export function minorToLiraInput(amountMinor: number): string {
  const whole = Math.trunc(amountMinor / 100);
  const fraction = amountMinor % 100;
  return fraction === 0 ? String(whole) : `${String(whole)},${String(fraction).padStart(2, '0')}`;
}
