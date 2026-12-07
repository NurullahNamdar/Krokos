import * as z from 'zod';

/**
 * Wire format shared by every endpoint:
 *   success           → { "data": … }
 *   paginated success → { "data": [ … ], "meta": { page, pageSize, totalItems, totalPages } }
 *   failure           → { "error": { code, message, requestId?, issues?, details? } }
 */

export const ErrorCode = {
  // Transport / generic
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  RATE_LIMITED: 'RATE_LIMITED',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  // Domain
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  RESERVATION_TIMING_INVALID: 'RESERVATION_TIMING_INVALID',
  RESERVATION_SLOT_UNAVAILABLE: 'RESERVATION_SLOT_UNAVAILABLE',
  RESERVATION_NOT_CANCELLABLE: 'RESERVATION_NOT_CANCELLABLE',
  MENU_ITEM_UNAVAILABLE: 'MENU_ITEM_UNAVAILABLE',
  MINIMUM_ORDER_NOT_MET: 'MINIMUM_ORDER_NOT_MET',
  ORDERING_CLOSED: 'ORDERING_CLOSED',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
export const errorCodeSchema = z.enum(ErrorCode);

export const apiIssueSchema = z.object({
  /** Dot-separated path of the offending field, e.g. "guest.phone" or "items.2.quantity". */
  path: z.string(),
  code: z.string(),
  /** An i18n key from `ValidationMessage`, or Zod's default English text. */
  message: z.string(),
});
export type ApiIssue = z.infer<typeof apiIssueSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    requestId: z.string().optional(),
    issues: z.array(apiIssueSchema).optional(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export function dataEnvelopeSchema<T extends z.ZodType>(data: T) {
  return z.object({ data });
}

export const paginationMetaSchema = z.object({
  page: z.int().min(1),
  pageSize: z.int().min(1),
  totalItems: z.int().min(0),
  totalPages: z.int().min(0),
});
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;

export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), meta: paginationMetaSchema });
}

export function buildPaginationMeta(
  page: number,
  pageSize: number,
  totalItems: number,
): PaginationMeta {
  return {
    page,
    pageSize,
    totalItems,
    totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
  };
}

/** Flattens Zod issues into the transport format (no input values are echoed back). */
export function toApiIssues(error: z.ZodError): ApiIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((segment) => String(segment)).join('.'),
    code: issue.code,
    message: issue.message,
  }));
}

export const DependencyStatus = {
  UP: 'up',
  DOWN: 'down',
} as const;
export type DependencyStatus = (typeof DependencyStatus)[keyof typeof DependencyStatus];

export const healthSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  uptimeSeconds: z.number().min(0),
  checks: z.object({
    database: z.enum(DependencyStatus),
    redis: z.enum(DependencyStatus),
  }),
});
export type Health = z.infer<typeof healthSchema>;
