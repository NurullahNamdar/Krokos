import { hash, verify } from '@node-rs/argon2';

import type { PasswordHasher } from '../domain/types.js';

/**
 * Argon2id (the library default) with the OWASP Password Storage Cheat Sheet
 * baseline: 19 MiB memory, 2 iterations, 1 lane. Output is a self-describing
 * PHC string, so parameters can be raised later without breaking old hashes.
 */
const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const argon2PasswordHasher: PasswordHasher = {
  hash: (plain) => hash(plain, ARGON2_OPTIONS),
  verify: async (passwordHash, plain) => {
    try {
      return await verify(passwordHash, plain);
    } catch {
      // A malformed stored hash must read as "wrong password", never as a 500.
      return false;
    }
  },
};
