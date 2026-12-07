import { describe, expect, it } from 'vitest';

import { InvalidEnvironmentError, loadEnv } from '../../src/config/env.js';
import { normaliseUniqueTarget } from '../../src/repositories/unique-target.js';

const base = {
  DATABASE_URL: 'postgresql://krokos:secret@localhost:5432/krokos?schema=public',
  JWT_ACCESS_SECRET: 'x'.repeat(48),
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    const env = loadEnv(base);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.REDIS_URL).toBeUndefined();
    expect(env.CORS_ORIGINS).toEqual([]);
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.JWT_ACCESS_TTL_MINUTES).toBe(15);
  });

  it('parses origin lists and booleans', () => {
    const env = loadEnv({
      ...base,
      CORS_ORIGINS: 'http://localhost:5173, https://krokos.example.com/ ,',
      COOKIE_SECURE: 'true',
      TRUST_PROXY_HOPS: '1',
    });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://krokos.example.com']);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.TRUST_PROXY_HOPS).toBe(1);
  });

  it('treats an empty REDIS_URL as "run without Redis"', () => {
    expect(loadEnv({ ...base, REDIS_URL: '' }).REDIS_URL).toBeUndefined();
  });

  it('names the broken variables without echoing their values', () => {
    try {
      loadEnv({ DATABASE_URL: 'mysql://root:hunter2@db/krokos', JWT_ACCESS_SECRET: 'short' });
      throw new Error('expected loadEnv to throw');
    } catch (error) {
      expect(error instanceof InvalidEnvironmentError).toBe(true);
      const message = (error as Error).message;
      expect(message).toContain('DATABASE_URL');
      expect(message).toContain('JWT_ACCESS_SECRET');
      expect(message.includes('hunter2')).toBe(false);
    }
  });

  it('refuses .env.example placeholders in production', () => {
    expect(() =>
      loadEnv({
        ...base,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: `change-me-${'x'.repeat(40)}`,
      }),
    ).toThrow(InvalidEnvironmentError);
  });
});

describe('normaliseUniqueTarget', () => {
  it('maps Prisma unique targets to model field names', () => {
    expect(normaliseUniqueTarget(['idempotency_key'])).toEqual(['idempotencyKey']);
    expect(normaliseUniqueTarget('orders_idempotency_key_key')).toEqual(['idempotencyKey']);
    expect(normaliseUniqueTarget('menu_items_slug_key')).toEqual(['slug']);
    expect(normaliseUniqueTarget('order_items_order_id_position_key')).toEqual(['orderIdPosition']);
    expect(normaliseUniqueTarget(['code'])).toEqual(['code']);
    expect(normaliseUniqueTarget(undefined)).toEqual([]);
  });
});
