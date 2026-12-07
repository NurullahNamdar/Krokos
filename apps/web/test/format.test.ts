import { describe, expect, it } from 'vitest';

import { formatDate, minorToLiraInput, parseLiraToMinor } from '../src/lib/format';

describe('parseLiraToMinor', () => {
  it.each([
    ['980', 98_000],
    ['980,5', 98_050],
    ['980,50', 98_050],
    ['1.250,50', 125_050],
    ['1250.5', 125_050],
    ['1.250', 125_000],
    [' ₺ 1 250,05 ', 125_005],
    ['0,99', 99],
  ])('%s → %i kuruş', (input, expected) => {
    expect(parseLiraToMinor(input)).toBe(expected);
  });

  it.each(['', 'abc', '-5', '12,345x', '1e3', '9999999999'])('rejects %j', (input) => {
    expect(parseLiraToMinor(input)).toBeNull();
  });

  it('round-trips with minorToLiraInput', () => {
    for (const minor of [0, 5, 99, 100, 98_050, 125_005]) {
      expect(parseLiraToMinor(minorToLiraInput(minor))).toBe(minor);
    }
  });
});

describe('formatDate', () => {
  it('keeps the calendar day regardless of the host time zone', () => {
    expect(formatDate('2026-12-31', 'en-GB', false)).toBe('31 December');
    expect(formatDate('2026-12-31', 'en-GB')).toBe('Thursday 31 December');
  });
});
