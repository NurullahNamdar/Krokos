import { pino, type Logger, type LoggerOptions } from 'pino';

import type { Env } from '../config/env.js';

/**
 * Structured JSON logs (pretty-printed in development).
 *
 * Personal data never reaches the log sink: credentials, tokens and guest
 * contact details are redacted wherever they appear in a log object (KVKK).
 */
export const REDACTED_PATHS: readonly string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.passwordHash',
  '*.accessToken',
  '*.refreshToken',
  '*.token',
  '*.email',
  '*.phone',
  '*.guestEmail',
  '*.guestPhone',
  '*.customerEmail',
  '*.customerPhone',
];

export function createLogger(env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV' | 'APP_VERSION'>): Logger {
  const options: LoggerOptions = {
    level: env.LOG_LEVEL,
    base: { service: 'krokos-api', version: env.APP_VERSION },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: [...REDACTED_PATHS], censor: '[redacted]' },
  };

  if (env.NODE_ENV === 'development') {
    return pino({
      ...options,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss',
          ignore: 'pid,hostname,service,version',
        },
      },
    });
  }

  return pino({
    ...options,
    // "level": "info" instead of a number: friendlier for log aggregators.
    formatters: { level: (label) => ({ level: label }) },
  });
}
