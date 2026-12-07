import { toApiIssues } from '@krokos/shared';
import type { Request, RequestHandler } from 'express';
import type * as z from 'zod';

import { Errors } from '../lib/errors.js';

/**
 * Request validation. Controllers parse each input source through a shared Zod
 * schema and receive fully typed, normalised data; anything else becomes a 400
 * listing every problem (as i18n keys) — never a partially trusted object.
 */
export function parseWith<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw Errors.validation(toApiIssues(result.error));
  }
  return result.data;
}

export const parseBody = <S extends z.ZodType>(schema: S, req: Request): z.output<S> =>
  parseWith(schema, req.body);

export const parseQuery = <S extends z.ZodType>(schema: S, req: Request): z.output<S> =>
  parseWith(schema, req.query);

export const parseParams = <S extends z.ZodType>(schema: S, req: Request): z.output<S> =>
  parseWith(schema, req.params);

/** Parses a single header; issues are reported under `headers.<name>`. */
export function parseHeader<S extends z.ZodType>(
  schema: S,
  req: Request,
  name: string,
): z.output<S> {
  const result = schema.safeParse(req.get(name));
  if (!result.success) {
    throw Errors.validation(
      toApiIssues(result.error).map((issue) => ({
        ...issue,
        path: `headers.${name.toLowerCase()}`,
      })),
    );
  }
  return result.data;
}

/** Mutating requests that carry a body must declare it as JSON (blocks form-encoded CSRF payloads). */
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  const contentLength = req.get('content-length');
  const hasBody =
    req.get('transfer-encoding') !== undefined ||
    (contentLength !== undefined && contentLength !== '0');
  if (hasBody && req.is('application/json') === false) {
    next(Errors.unsupportedMediaType());
    return;
  }
  next();
};
