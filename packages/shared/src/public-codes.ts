import * as z from 'zod';

import { ValidationMessage as M } from './validation-messages.js';

/**
 * Short references guests can read over the phone ("KR-7K3M9Q").
 * Crockford Base32 drops I, L, O and U so codes are never misread.
 * Together with the guest's e-mail they authorise self-service lookups, so the
 * code itself is random (30 bits) rather than sequential.
 */
export const PUBLIC_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const PUBLIC_CODE_LENGTH = 6;

export const PublicCodePrefix = {
  RESERVATION: 'KR',
  ORDER: 'KO',
} as const;
export type PublicCodePrefix = (typeof PublicCodePrefix)[keyof typeof PublicCodePrefix];

/**
 * Encodes random bytes into a prefixed code. Callers must pass
 * `PUBLIC_CODE_LENGTH` cryptographically random bytes (e.g. `crypto.randomBytes`).
 * 256 is a multiple of 32, so `byte % 32` is unbiased.
 */
export function encodePublicCode(prefix: PublicCodePrefix, randomBytes: Uint8Array): string {
  if (randomBytes.length !== PUBLIC_CODE_LENGTH) {
    throw new RangeError(`Expected ${PUBLIC_CODE_LENGTH} random bytes, got ${randomBytes.length}`);
  }
  let body = '';
  for (const byte of randomBytes) {
    body += PUBLIC_CODE_ALPHABET.charAt(byte % PUBLIC_CODE_ALPHABET.length);
  }
  return `${prefix}-${body}`;
}

const codeBody = `[0-9A-HJKMNP-TV-Z]{${PUBLIC_CODE_LENGTH}}`;
export const RESERVATION_CODE_REGEX = new RegExp(`^${PublicCodePrefix.RESERVATION}-${codeBody}$`);
export const ORDER_CODE_REGEX = new RegExp(`^${PublicCodePrefix.ORDER}-${codeBody}$`);

/** Accepts lower-case input and surrounding spaces, as typed by guests. */
export const reservationCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(RESERVATION_CODE_REGEX, { error: M.INVALID_CODE });

export const orderCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ORDER_CODE_REGEX, { error: M.INVALID_CODE });
