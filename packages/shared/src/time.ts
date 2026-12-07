import type { ServiceWindow, Weekday } from './constants.js';
import { TIME_OF_DAY_REGEX } from './primitives.js';

/**
 * Calendar and wall-clock helpers. Calendar dates ("YYYY-MM-DD") are handled as
 * UTC midnights purely for arithmetic, which keeps them independent of the host
 * process time zone; conversion from an instant to restaurant local time goes
 * through `Intl`, which knows the IANA rules for Europe/Istanbul.
 */

export const MINUTES_PER_DAY = 24 * 60;
const MS_PER_DAY = 86_400_000;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** "19:30" → 1170. Throws on malformed input. */
export function parseTimeOfDay(value: string): number {
  if (!TIME_OF_DAY_REGEX.test(value)) {
    throw new RangeError(`Invalid time of day: "${value}"`);
  }
  const hours = Number(value.slice(0, 2));
  const minutes = Number(value.slice(3, 5));
  return hours * 60 + minutes;
}

/** 1170 → "19:30". */
export function formatTimeOfDay(minutesSinceMidnight: number): string {
  if (
    !Number.isInteger(minutesSinceMidnight) ||
    minutesSinceMidnight < 0 ||
    minutesSinceMidnight >= MINUTES_PER_DAY
  ) {
    throw new RangeError(`Minutes out of range: ${String(minutesSinceMidnight)}`);
  }
  const hours = Math.floor(minutesSinceMidnight / 60);
  const minutes = minutesSinceMidnight % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function isoDateToUtcMs(isoDate: string): number {
  if (!ISO_DATE_REGEX.test(isoDate)) {
    throw new RangeError(`Invalid ISO date: "${isoDate}"`);
  }
  const ms = Date.parse(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== isoDate) {
    throw new RangeError(`Invalid ISO date: "${isoDate}"`);
  }
  return ms;
}

/** Day of week for a calendar date (0 = Sunday). */
export function getWeekday(isoDate: string): Weekday {
  return new Date(isoDateToUtcMs(isoDate)).getUTCDay() as Weekday;
}

export function addDays(isoDate: string, days: number): string {
  return new Date(isoDateToUtcMs(isoDate) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function differenceInCalendarDays(from: string, to: string): number {
  return Math.round((isoDateToUtcMs(to) - isoDateToUtcMs(from)) / MS_PER_DAY);
}

export interface ZonedDateTime {
  /** Calendar date in the target zone, "YYYY-MM-DD". */
  readonly date: string;
  /** Minutes since local midnight in the target zone. */
  readonly minutes: number;
}

const zonedFormatterCache = new Map<string, Intl.DateTimeFormat>();

/** Converts an instant to the wall-clock date/time of `timeZone`. */
export function toZonedDateTime(instant: Date, timeZone: string): ZonedDateTime {
  let formatter = zonedFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    zonedFormatterCache.set(timeZone, formatter);
  }

  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of formatter.formatToParts(instant)) {
    parts[part.type] = part.value;
  }
  const { year, month, day, hour, minute } = parts;
  if (!year || !month || !day || !hour || !minute) {
    throw new Error(`Could not resolve local time in ${timeZone}`);
  }
  return {
    date: `${year}-${month}-${day}`,
    minutes: Number(hour) * 60 + Number(minute),
  };
}

/**
 * The instant at which the wall clock of `timeZone` shows `isoDate` +
 * `minutesSinceMidnight` — e.g. the UTC instant of "midnight in Istanbul" for
 * filtering timestamps by restaurant-local day. Handles DST zones as well.
 */
export function zonedDateTimeToInstant(
  isoDate: string,
  minutesSinceMidnight: number,
  timeZone: string,
): Date {
  const wallClockAsUtc = isoDateToUtcMs(isoDate) + minutesSinceMidnight * 60_000;
  const offsetAt = (instantMs: number): number => {
    const local = toZonedDateTime(new Date(instantMs), timeZone);
    return isoDateToUtcMs(local.date) + local.minutes * 60_000 - instantMs;
  };
  // Two passes settle the offset even when the first guess lands across a DST change.
  const firstGuess = wallClockAsUtc - offsetAt(wallClockAsUtc);
  return new Date(wallClockAsUtc - offsetAt(firstGuess));
}

/**
 * Start times inside a service window, aligned to `intervalMinutes`, ending
 * `stopBeforeCloseMinutes` before closing time (inclusive of that cut-off).
 */
export function generateTimeSlots(
  window: ServiceWindow,
  intervalMinutes: number,
  stopBeforeCloseMinutes: number,
): string[] {
  const open = parseTimeOfDay(window.open);
  const close = parseTimeOfDay(window.close);
  const last = close - stopBeforeCloseMinutes;
  const first = Math.ceil(open / intervalMinutes) * intervalMinutes;

  const slots: string[] = [];
  for (let minutes = first; minutes <= last; minutes += intervalMinutes) {
    slots.push(formatTimeOfDay(minutes));
  }
  return slots;
}
