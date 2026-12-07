import { ErrorCode, HttpHeader, toApiIssues, type ApiError } from '@krokos/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';

import { AppError, Errors } from '../lib/errors.js';

/** body-parser marks its failures with a `type` and an HTTP `status`. */
function bodyParserError(error: unknown): AppError | null {
  if (typeof error !== 'object' || error === null || !('type' in error)) {
    return null;
  }
  switch ((error as { type: unknown }).type) {
    case 'entity.parse.failed':
      return Errors.badRequest('The request body is not valid JSON.');
    case 'entity.too.large':
      return Errors.payloadTooLarge();
    case 'encoding.unsupported':
    case 'charset.unsupported':
      return Errors.unsupportedMediaType();
    default:
      return null;
  }
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof ZodError) {
    return Errors.validation(toApiIssues(error));
  }
  return (
    bodyParserError(error) ??
    new AppError(500, ErrorCode.INTERNAL_ERROR, 'An unexpected error occurred.', { cause: error })
  );
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(Errors.notFound('Route'));
};

/**
 * Last middleware. Produces the shared error envelope; 5xx details go to the
 * log (with the request id the client also receives), never to the client.
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const appError = toAppError(error);
    const requestIdHeader = res.getHeader(HttpHeader.REQUEST_ID);
    const requestId = typeof requestIdHeader === 'string' ? requestIdHeader : undefined;

    if (appError.status >= 500) {
      logger.error(
        { err: error, requestId, method: req.method, path: req.path },
        'Unhandled error while processing request',
      );
    }

    for (const [name, value] of Object.entries(appError.headers ?? {})) {
      res.setHeader(name, value);
    }

    const body: ApiError = {
      error: {
        code: appError.code,
        message: appError.message,
        ...(requestId !== undefined ? { requestId } : {}),
        ...(appError.issues !== undefined ? { issues: [...appError.issues] } : {}),
        ...(appError.details !== undefined ? { details: { ...appError.details } } : {}),
      },
    };
    res.status(appError.status).json(body);
  };
}
