import { ErrorCode, type ApiIssue } from '@krokos/shared';
import type { TFunction } from 'i18next';
import type * as z from 'zod';

import { ApiRequestError } from './api-client';

/** Field path ("guest.email") → translated message, for inline form errors. */
export type FieldErrors = Readonly<Record<string, string>>;

/** Validation messages are i18n keys ("validation.invalidPhone"); unknown text falls back. */
export function translateIssue(t: TFunction, message: string): string {
  return message.startsWith('validation.')
    ? t(message, { defaultValue: t('errors.validation') })
    : t('errors.validation');
}

export function issuesToFieldErrors(
  t: TFunction,
  issues: readonly Pick<ApiIssue, 'path' | 'message'>[],
): FieldErrors {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    errors[issue.path] ??= translateIssue(t, issue.message);
  }
  return errors;
}

export function zodToFieldErrors(t: TFunction, error: z.ZodError): FieldErrors {
  return issuesToFieldErrors(
    t,
    error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    })),
  );
}

/** A single user-facing sentence for any error thrown by the API client. */
export function describeError(t: TFunction, error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return t('errors.generic');
  }
  switch (error.code) {
    case 'NETWORK_ERROR':
      return t('errors.network');
    case ErrorCode.RATE_LIMITED:
      return t('errors.rateLimited');
    case ErrorCode.NOT_FOUND:
      return t('errors.notFound');
    case ErrorCode.RESERVATION_SLOT_UNAVAILABLE:
      return t('errors.slotUnavailable');
    case ErrorCode.RESERVATION_TIMING_INVALID:
      return t('errors.timing');
    case ErrorCode.MENU_ITEM_UNAVAILABLE:
      return t('errors.menuItemUnavailable');
    case ErrorCode.MINIMUM_ORDER_NOT_MET:
      return t('errors.minimumOrder');
    case ErrorCode.ORDERING_CLOSED:
      return t('errors.orderingClosed');
    case ErrorCode.INVALID_STATUS_TRANSITION:
      return t('errors.invalidTransition');
    case ErrorCode.CONFLICT:
      return t('errors.conflict');
    case ErrorCode.UNAUTHENTICATED:
      return t('errors.unauthenticated');
    case ErrorCode.FORBIDDEN:
      return t('errors.forbidden');
    case ErrorCode.VALIDATION_FAILED:
      return t('errors.validation');
    // Listed explicitly (not left to `default`) so a new error code fails the
    // lint until someone decides whether it needs its own sentence.
    case ErrorCode.BAD_REQUEST:
    case ErrorCode.IDEMPOTENCY_KEY_REUSED:
    case ErrorCode.INTERNAL_ERROR:
    case ErrorCode.PAYLOAD_TOO_LARGE:
    case ErrorCode.RESERVATION_NOT_CANCELLABLE:
    case ErrorCode.SERVICE_UNAVAILABLE:
    case ErrorCode.UNSUPPORTED_MEDIA_TYPE:
    case 'INVALID_RESPONSE':
      return t('errors.generic');
  }
}
