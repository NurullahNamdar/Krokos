import { describe, expect, it } from 'vitest';

import {
  PUBLIC_CODE_ALPHABET,
  PublicCodePrefix,
  encodePublicCode,
  orderCodeSchema,
  reservationCodeSchema,
} from './public-codes.js';

describe('public codes', () => {
  it('uses Crockford Base32 without ambiguous letters', () => {
    expect(PUBLIC_CODE_ALPHABET).toHaveLength(32);
    for (const ambiguous of ['I', 'L', 'O', 'U']) {
      expect(PUBLIC_CODE_ALPHABET.includes(ambiguous)).toBe(false);
    }
  });

  it('encodes random bytes deterministically', () => {
    const bytes = Uint8Array.from([0, 31, 32, 255, 100, 7]);
    expect(encodePublicCode(PublicCodePrefix.RESERVATION, bytes)).toBe('KR-0Z0Z47');
  });

  it('round-trips through the schemas', () => {
    const code = encodePublicCode(PublicCodePrefix.ORDER, Uint8Array.from([1, 2, 3, 4, 5, 6]));
    expect(orderCodeSchema.parse(code)).toBe(code);
    expect(reservationCodeSchema.safeParse(code).success).toBe(false);
  });

  it('normalises guest input', () => {
    expect(reservationCodeSchema.parse(' kr-7k3m9q ')).toBe('KR-7K3M9Q');
  });

  it('rejects ambiguous characters and wrong lengths', () => {
    expect(reservationCodeSchema.safeParse('KR-7K3M9O').success).toBe(false);
    expect(reservationCodeSchema.safeParse('KR-7K3M9').success).toBe(false);
  });

  it('requires the exact number of bytes', () => {
    expect(() => encodePublicCode(PublicCodePrefix.ORDER, new Uint8Array(5))).toThrow(RangeError);
  });
});
