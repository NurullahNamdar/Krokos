import type { SeatingArea } from './enums.js';

/**
 * Restaurant-wide configuration that both the web app (for display and early
 * client-side checks) and the API (authoritative enforcement) read from.
 *
 * Opening hours and fees are business settings, not code: change them here and
 * both sides pick up the new values on the next build.
 */

export const RESTAURANT_NAME = 'KROKOS';
export const RESTAURANT_TIME_ZONE = 'Europe/Istanbul';
export const CURRENCY = 'TRY';
export type Currency = typeof CURRENCY;

/** Every API route lives under this prefix (Nginx, Vite dev proxy and Vercel rewrite it). */
export const API_BASE_PATH = '/api/v1';
/** Interactive API reference (Swagger UI) and its OpenAPI 3.1 document. */
export const API_DOCS_PATH = '/api/docs';

/** HTTP header names exchanged between web and API. Always lower-case. */
export const HttpHeader = {
  REQUEST_ID: 'x-request-id',
  IDEMPOTENCY_KEY: 'idempotency-key',
} as const;

/**
 * Staff authentication: a short-lived JWT access token travels in the
 * `Authorization` header (kept in memory by the web app, never in storage);
 * the long-lived refresh token lives only in this httpOnly cookie, which the
 * browser sends to the auth endpoints and nowhere else.
 */
export const REFRESH_TOKEN_COOKIE_NAME = 'krokos_rt';
export const REFRESH_TOKEN_COOKIE_PATH = `${API_BASE_PATH}/auth`;

/** 0 = Sunday … 6 = Saturday, matching `Date.prototype.getUTCDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * A same-day service window in restaurant local time ("HH:MM", 24h).
 * `close` must be later than `open`; windows do not cross midnight.
 */
export interface ServiceWindow {
  readonly open: string;
  readonly close: string;
}

export type OpeningHours = Readonly<Record<Weekday, ServiceWindow | null>>;

/** `null` means closed all day. */
export const OPENING_HOURS: OpeningHours = Object.freeze({
  0: { open: '12:30', close: '23:30' }, // Sunday — long Aegean lunch into dinner
  1: null, // Monday — closed
  2: { open: '18:00', close: '23:30' },
  3: { open: '18:00', close: '23:30' },
  4: { open: '18:00', close: '23:30' },
  5: { open: '18:00', close: '23:30' },
  6: { open: '12:30', close: '23:30' },
});

export interface ReservationRules {
  readonly minPartySize: number;
  readonly maxPartySize: number;
  /** Bookable start times are aligned to this grid (minutes). */
  readonly slotIntervalMinutes: number;
  /** A booking must be made at least this long before its start time. */
  readonly minLeadTimeMinutes: number;
  /** How many calendar days ahead the book opens. */
  readonly maxDaysAhead: number;
  /** Table is held for this long (used for capacity overlap). */
  readonly seatingDurationMinutes: number;
  /** No new seatings in the last N minutes before closing. */
  readonly lastSeatingBeforeCloseMinutes: number;
  /** Larger parties stay PENDING until staff confirm them by phone. */
  readonly autoConfirmMaxPartySize: number;
}

export const RESERVATION_RULES: ReservationRules = Object.freeze({
  minPartySize: 1,
  maxPartySize: 10,
  slotIntervalMinutes: 15,
  minLeadTimeMinutes: 60,
  maxDaysAhead: 60,
  seatingDurationMinutes: 120,
  lastSeatingBeforeCloseMinutes: 90,
  autoConfirmMaxPartySize: 6,
});

export interface SeatingAreaConfig {
  /** Covers (seats) the area can hold at the same time. */
  readonly capacity: number;
  /** Largest single party the area can seat together. */
  readonly maxPartySize: number;
}

export const SEATING_AREAS: Readonly<Record<SeatingArea, SeatingAreaConfig>> = Object.freeze({
  INDOOR: { capacity: 40, maxPartySize: 10 },
  TERRACE: { capacity: 24, maxPartySize: 8 },
  BAR: { capacity: 8, maxPartySize: 4 },
});

/** Order in which areas are offered when the guest has no (or an unavailable) preference. */
export const SEATING_AREA_PRIORITY: readonly SeatingArea[] = Object.freeze([
  'INDOOR',
  'TERRACE',
  'BAR',
]);

export interface OrderRules {
  readonly maxLineItems: number;
  readonly maxQuantityPerLine: number;
  /** All amounts are integer minor units (kuruş). */
  readonly deliveryFeeMinor: number;
  readonly freeDeliveryThresholdMinor: number;
  readonly minDeliveryOrderMinor: number;
  readonly minPickupOrderMinor: number;
  /** Kitchen stops taking online orders this long before closing. */
  readonly lastOrderBeforeCloseMinutes: number;
  readonly lineNoteMaxLength: number;
  readonly orderNoteMaxLength: number;
}

export const ORDER_RULES: OrderRules = Object.freeze({
  maxLineItems: 25,
  maxQuantityPerLine: 20,
  deliveryFeeMinor: 7_500, // 75,00 ₺
  freeDeliveryThresholdMinor: 150_000, // 1.500,00 ₺
  minDeliveryOrderMinor: 60_000, // 600,00 ₺
  minPickupOrderMinor: 0,
  lastOrderBeforeCloseMinutes: 45,
  lineNoteMaxLength: 140,
  orderNoteMaxLength: 300,
});
