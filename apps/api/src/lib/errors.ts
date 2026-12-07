import { ErrorCode, type ApiIssue } from '@krokos/shared';

interface AppErrorOptions {
  readonly issues?: readonly ApiIssue[];
  /** Safe, structured context for the client (never secrets or stack traces). */
  readonly details?: Readonly<Record<string, unknown>>;
  readonly cause?: unknown;
  /** Extra response headers, e.g. `Retry-After`. */
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * The only error type that reaches the client with its own message. Anything
 * else becomes a generic 500 so internals never leak.
 */
export class AppError extends Error {
  readonly issues: readonly ApiIssue[] | undefined;
  readonly details: Readonly<Record<string, unknown>> | undefined;
  readonly headers: Readonly<Record<string, string>> | undefined;

  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    options: AppErrorOptions = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'AppError';
    this.issues = options.issues;
    this.details = options.details;
    this.headers = options.headers;
  }
}

export const Errors = {
  badRequest: (message: string, details?: Record<string, unknown>) =>
    new AppError(400, ErrorCode.BAD_REQUEST, message, details ? { details } : {}),
  validation: (issues: readonly ApiIssue[]) =>
    new AppError(400, ErrorCode.VALIDATION_FAILED, 'The request is invalid.', { issues }),
  unauthenticated: (message = 'Authentication is required.') =>
    new AppError(401, ErrorCode.UNAUTHENTICATED, message),
  forbidden: (message = 'You do not have permission to do this.') =>
    new AppError(403, ErrorCode.FORBIDDEN, message),
  notFound: (resource: string) =>
    new AppError(404, ErrorCode.NOT_FOUND, `${resource} was not found.`),
  conflict: (message: string, details?: Record<string, unknown>) =>
    new AppError(409, ErrorCode.CONFLICT, message, details ? { details } : {}),
  invalidTransition: (from: string, to: string) =>
    new AppError(
      409,
      ErrorCode.INVALID_STATUS_TRANSITION,
      `Cannot change status from ${from} to ${to}.`,
      {
        details: { from, to },
      },
    ),
  payloadTooLarge: () =>
    new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, 'The request body is too large.'),
  unsupportedMediaType: () =>
    new AppError(415, ErrorCode.UNSUPPORTED_MEDIA_TYPE, 'Request bodies must be application/json.'),
  rateLimited: (retryAfterSeconds: number) =>
    new AppError(429, ErrorCode.RATE_LIMITED, 'Too many requests. Please try again later.', {
      details: { retryAfterSeconds },
      headers: { 'Retry-After': String(retryAfterSeconds) },
    }),
  serviceUnavailable: (message = 'The service is temporarily unavailable.') =>
    new AppError(503, ErrorCode.SERVICE_UNAVAILABLE, message),
} as const;
