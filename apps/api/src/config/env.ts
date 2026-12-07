import * as z from 'zod';

/**
 * Environment contract. The process refuses to start with an invalid
 * configuration and prints which variables are wrong — never their values.
 */

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const originSchema = z.url({ protocol: /^https?$/ }).transform((value) => new URL(value).origin);

const commaSeparatedOrigins = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0),
  )
  .pipe(z.array(originSchema));

/** Values that ship in .env.example; refusing them in production stops accidental deploys. */
const PLACEHOLDER_MARKER = 'change-me';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    APP_VERSION: z.string().min(1).default('0.1.0'),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Optional: without it the API runs in degraded mode (no shared cache / rate-limit store). */
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),

    CORS_ORIGINS: commaSeparatedOrigins.default([]),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ACCESS_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    COOKIE_SECURE: booleanString.default(false),

    API_DOCS_ENABLED: booleanString.default(true),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') {
      return;
    }
    for (const key of ['JWT_ACCESS_SECRET', 'DATABASE_URL', 'REDIS_URL'] as const) {
      if (env[key]?.includes(PLACEHOLDER_MARKER)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} still contains the .env.example placeholder`,
        });
      }
    }
  });

export type Env = z.output<typeof envSchema>;

export class InvalidEnvironmentError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
    this.name = 'InvalidEnvironmentError';
  }
}

export function loadEnv(source: Readonly<Record<string, string | undefined>> = process.env): Env {
  // Treat empty strings as "not set" so `REDIS_URL=` disables Redis instead of failing.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    throw new InvalidEnvironmentError(
      result.error.issues.map(
        (issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`,
      ),
    );
  }
  return result.data;
}
