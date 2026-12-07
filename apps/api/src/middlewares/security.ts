import cors from 'cors';
import type { RequestHandler } from 'express';
import helmet from 'helmet';

import { HttpHeader } from '@krokos/shared';

/**
 * Security headers for JSON responses. The API never serves HTML (except the
 * docs, which override the CSP below), so its policy denies everything: a
 * response accidentally rendered as a document can run nothing and be framed
 * nowhere.
 */
export function apiSecurityHeaders(): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'no-referrer' },
    strictTransportSecurity: { maxAge: 63_072_000, includeSubDomains: true },
  });
}

/** Swagger UI needs its own scripts/styles and inline style attributes — nothing third-party. */
export function docsContentSecurityPolicy(): RequestHandler {
  return helmet.contentSecurityPolicy({
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
  });
}

/**
 * CORS is only needed when the web app is served from a different origin than
 * the API. In the default deployments (Vite proxy, Nginx, Vercel rewrite) the
 * browser sees a single origin and this is a no-op.
 */
export function corsPolicy(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return cors({
    origin: (origin, callback) => {
      callback(null, origin === undefined || allowed.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: [
      HttpHeader.REQUEST_ID,
      'RateLimit',
      'RateLimit-Policy',
      'Retry-After',
      'X-Cache',
      'Idempotent-Replayed',
    ],
    maxAge: 600,
  });
}

/** API responses are personal and dynamic: never stored by browsers or proxies unless a route opts in. */
export const noStoreByDefault: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};
