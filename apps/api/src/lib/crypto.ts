import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { PUBLIC_CODE_LENGTH, encodePublicCode, type PublicCodePrefix } from '@krokos/shared';

/** Human-friendly random reference such as "KR-7K3M9Q". */
export function generatePublicCode(prefix: PublicCodePrefix): string {
  return encodePublicCode(prefix, randomBytes(PUBLIC_CODE_LENGTH));
}

/** 256-bit opaque refresh token, URL-safe. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function newId(): string {
  return randomUUID();
}

/**
 * JSON with object keys sorted recursively, so semantically equal payloads hash
 * identically regardless of key order (used for idempotency fingerprints).
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(entries.map(([key, entry]) => [key, sortKeys(entry)]));
  }
  return value;
}

export function fingerprint(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}
