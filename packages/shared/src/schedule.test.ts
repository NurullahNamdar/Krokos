import { describe, expect, it } from 'vitest';

import {
  ReservationTimingError,
  getReservationSlots,
  isAcceptingOrders,
  validateReservationTiming,
} from './schedule.js';
import {
  addDays,
  differenceInCalendarDays,
  formatTimeOfDay,
  generateTimeSlots,
  getWeekday,
  parseTimeOfDay,
  toZonedDateTime,
  zonedDateTimeToInstant,
} from './time.js';

/*
 * Calendar used below (Europe/Istanbul is UTC+3 all year):
 *   2026-12-06 Sunday   12:30–23:30
 *   2026-12-07 Monday   closed
 *   2026-12-08 Tuesday  18:00–23:30 → seatings 18:00 … 22:00
 */
const at = (isoInstant: string) => new Date(isoInstant);

describe('time helpers', () => {
  it('parses and formats wall-clock times', () => {
    expect(parseTimeOfDay('19:30')).toBe(1170);
    expect(formatTimeOfDay(1170)).toBe('19:30');
    expect(formatTimeOfDay(0)).toBe('00:00');
    expect(() => parseTimeOfDay('24:00')).toThrow(RangeError);
    expect(() => formatTimeOfDay(1440)).toThrow(RangeError);
  });

  it('does calendar arithmetic independent of the host time zone', () => {
    expect(getWeekday('2026-12-06')).toBe(0);
    expect(getWeekday('2026-12-08')).toBe(2);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(differenceInCalendarDays('2026-12-06', '2027-02-04')).toBe(60);
    expect(differenceInCalendarDays('2026-12-08', '2026-12-06')).toBe(-2);
    expect(() => getWeekday('2026-02-30')).toThrow(RangeError);
  });

  it('converts instants to Istanbul wall-clock time', () => {
    expect(toZonedDateTime(at('2026-12-08T21:30:00Z'), 'Europe/Istanbul')).toEqual({
      date: '2026-12-09',
      minutes: 30,
    });
  });

  it('converts restaurant-local wall-clock times back to instants', () => {
    expect(zonedDateTimeToInstant('2026-12-08', 0, 'Europe/Istanbul').toISOString()).toBe(
      '2026-12-07T21:00:00.000Z',
    );
    expect(zonedDateTimeToInstant('2026-12-08', 1170, 'Europe/Istanbul').toISOString()).toBe(
      '2026-12-08T16:30:00.000Z',
    );
    // Athens observes DST: UTC+3 in summer, UTC+2 in winter.
    expect(zonedDateTimeToInstant('2026-07-01', 0, 'Europe/Athens').toISOString()).toBe(
      '2026-06-30T21:00:00.000Z',
    );
    expect(zonedDateTimeToInstant('2026-12-08', 0, 'Europe/Athens').toISOString()).toBe(
      '2026-12-07T22:00:00.000Z',
    );
  });

  it('aligns generated slots to the grid', () => {
    expect(generateTimeSlots({ open: '12:10', close: '14:00' }, 15, 90)).toEqual([
      '12:15',
      '12:30',
    ]);
  });
});

describe('getReservationSlots', () => {
  it('lists seatings from opening until the last-seating cut-off', () => {
    const tuesday = getReservationSlots('2026-12-08');
    expect(tuesday[0]).toBe('18:00');
    expect(tuesday.at(-1)).toBe('22:00');
    expect(tuesday).toHaveLength(17);
    expect(getReservationSlots('2026-12-06')).toHaveLength(39);
  });

  it('returns nothing on closed days', () => {
    expect(getReservationSlots('2026-12-07')).toEqual([]);
  });
});

describe('validateReservationTiming', () => {
  it('accepts a slot exactly at the minimum lead time', () => {
    // 17:00 local, booking 18:00 → 60 minutes ahead
    expect(
      validateReservationTiming({ date: '2026-12-08', time: '18:00' }, at('2026-12-08T14:00:00Z')),
    ).toBeNull();
  });

  it('rejects a slot inside the lead time', () => {
    expect(
      validateReservationTiming({ date: '2026-12-08', time: '18:00' }, at('2026-12-08T14:30:00Z')),
    ).toBe(ReservationTimingError.TOO_SOON);
  });

  it('rejects a slot that has already started', () => {
    expect(
      validateReservationTiming({ date: '2026-12-08', time: '18:00' }, at('2026-12-08T16:00:00Z')),
    ).toBe(ReservationTimingError.IN_THE_PAST);
  });

  it('uses the restaurant date, not the UTC date, after local midnight', () => {
    // 21:30 UTC on the 8th is already 00:30 on the 9th in Istanbul.
    expect(
      validateReservationTiming({ date: '2026-12-08', time: '22:00' }, at('2026-12-08T21:30:00Z')),
    ).toBe(ReservationTimingError.IN_THE_PAST);
  });

  it('rejects closed days', () => {
    expect(
      validateReservationTiming({ date: '2026-12-07', time: '19:00' }, at('2026-12-06T10:00:00Z')),
    ).toBe(ReservationTimingError.CLOSED);
  });

  it('rejects times outside the seating window', () => {
    const now = at('2026-12-06T10:00:00Z');
    expect(validateReservationTiming({ date: '2026-12-08', time: '17:45' }, now)).toBe(
      ReservationTimingError.OUTSIDE_SERVICE_HOURS,
    );
    expect(validateReservationTiming({ date: '2026-12-08', time: '22:15' }, now)).toBe(
      ReservationTimingError.OUTSIDE_SERVICE_HOURS,
    );
  });

  it('enforces the booking horizon', () => {
    const now = at('2026-12-06T10:00:00Z');
    // 2027-02-04 is day 60 (a Thursday) — still bookable; day 61 is not.
    expect(validateReservationTiming({ date: '2027-02-04', time: '19:00' }, now)).toBeNull();
    expect(validateReservationTiming({ date: '2027-02-05', time: '19:00' }, now)).toBe(
      ReservationTimingError.TOO_FAR_AHEAD,
    );
  });
});

describe('isAcceptingOrders', () => {
  it.each([
    ['2026-12-08T14:59:00Z', false], // 17:59 — not open yet
    ['2026-12-08T15:00:00Z', true], // 18:00 — opening
    ['2026-12-08T19:44:00Z', true], // 22:44 — last minute before cut-off
    ['2026-12-08T19:45:00Z', false], // 22:45 — kitchen cut-off (45 min before 23:30)
    ['2026-12-07T16:00:00Z', false], // Monday — closed
  ])('at %s → %s', (instant, expected) => {
    expect(isAcceptingOrders(at(instant))).toBe(expected);
  });
});
