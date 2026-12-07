import {
  OPENING_HOURS,
  ORDER_RULES,
  RESERVATION_RULES,
  RESTAURANT_TIME_ZONE,
  type OpeningHours,
  type OrderRules,
  type ReservationRules,
} from './constants.js';
import {
  MINUTES_PER_DAY,
  differenceInCalendarDays,
  generateTimeSlots,
  getWeekday,
  parseTimeOfDay,
  toZonedDateTime,
} from './time.js';

/**
 * Pure scheduling rules. "now" is always injected, so the API can enforce them
 * against the server clock and tests can pin any moment in time.
 */

export interface ScheduleContext {
  readonly openingHours: OpeningHours;
  readonly timeZone: string;
}

const DEFAULT_SCHEDULE: ScheduleContext = {
  openingHours: OPENING_HOURS,
  timeZone: RESTAURANT_TIME_ZONE,
};

/** Every bookable start time on a calendar date ([] when closed). */
export function getReservationSlots(
  isoDate: string,
  rules: ReservationRules = RESERVATION_RULES,
  context: ScheduleContext = DEFAULT_SCHEDULE,
): string[] {
  const window = context.openingHours[getWeekday(isoDate)];
  if (!window) {
    return [];
  }
  return generateTimeSlots(window, rules.slotIntervalMinutes, rules.lastSeatingBeforeCloseMinutes);
}

export const ReservationTimingError = {
  /** The slot has already started. */
  IN_THE_PAST: 'IN_THE_PAST',
  /** Inside the minimum lead time. */
  TOO_SOON: 'TOO_SOON',
  /** Beyond the booking horizon. */
  TOO_FAR_AHEAD: 'TOO_FAR_AHEAD',
  /** Restaurant closed that day. */
  CLOSED: 'CLOSED',
  /** Open that day, but not a bookable start time. */
  OUTSIDE_SERVICE_HOURS: 'OUTSIDE_SERVICE_HOURS',
} as const;
export type ReservationTimingError =
  (typeof ReservationTimingError)[keyof typeof ReservationTimingError];

/** Returns why a requested slot cannot be booked at `now`, or `null` if the timing is fine. */
export function validateReservationTiming(
  request: { readonly date: string; readonly time: string },
  now: Date,
  rules: ReservationRules = RESERVATION_RULES,
  context: ScheduleContext = DEFAULT_SCHEDULE,
): ReservationTimingError | null {
  const local = toZonedDateTime(now, context.timeZone);
  const dayOffset = differenceInCalendarDays(local.date, request.date);
  const minutesUntilStart =
    dayOffset * MINUTES_PER_DAY + parseTimeOfDay(request.time) - local.minutes;

  if (minutesUntilStart <= 0) {
    return ReservationTimingError.IN_THE_PAST;
  }
  if (dayOffset > rules.maxDaysAhead) {
    return ReservationTimingError.TOO_FAR_AHEAD;
  }
  if (!context.openingHours[getWeekday(request.date)]) {
    return ReservationTimingError.CLOSED;
  }
  if (!getReservationSlots(request.date, rules, context).includes(request.time)) {
    return ReservationTimingError.OUTSIDE_SERVICE_HOURS;
  }
  if (minutesUntilStart < rules.minLeadTimeMinutes) {
    return ReservationTimingError.TOO_SOON;
  }
  return null;
}

/** Whether the kitchen accepts online orders at `now`. */
export function isAcceptingOrders(
  now: Date,
  rules: Pick<OrderRules, 'lastOrderBeforeCloseMinutes'> = ORDER_RULES,
  context: ScheduleContext = DEFAULT_SCHEDULE,
): boolean {
  const local = toZonedDateTime(now, context.timeZone);
  const window = context.openingHours[getWeekday(local.date)];
  if (!window) {
    return false;
  }
  const open = parseTimeOfDay(window.open);
  const lastOrder = parseTimeOfDay(window.close) - rules.lastOrderBeforeCloseMinutes;
  return local.minutes >= open && local.minutes < lastOrder;
}
