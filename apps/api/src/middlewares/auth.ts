import type { UserRole } from '@krokos/shared';
import type { Request, RequestHandler } from 'express';

import type { AccessTokenIssuer } from '../domain/types.js';
import { Errors } from '../lib/errors.js';

export interface AuthenticatedUser {
  readonly id: string;
  readonly role: UserRole;
}

/**
 * The verified identity for a request. Kept in a WeakMap rather than on
 * `res.locals` (typed `any` by Express) so it stays fully type-checked and
 * cannot be set by anything but `authenticate`.
 */
const authenticatedUsers = new WeakMap<Request, AuthenticatedUser>();

const BEARER = /^Bearer ([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/;

/** Requires a valid access token in `Authorization: Bearer …`. */
export function authenticate(accessTokens: AccessTokenIssuer): RequestHandler {
  return async (req, res, next) => {
    const match = BEARER.exec(req.get('authorization') ?? '');
    const claims = match?.[1] ? await accessTokens.verify(match[1]) : null;
    if (!claims) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="krokos"');
      next(Errors.unauthenticated());
      return;
    }
    authenticatedUsers.set(req, { id: claims.sub, role: claims.role });
    next();
  };
}

/** Must run after {@link authenticate}. */
export function requireRole(...roles: readonly UserRole[]): RequestHandler {
  return (req, _res, next) => {
    const user = authenticatedUsers.get(req);
    if (!user) {
      next(Errors.unauthenticated());
      return;
    }
    if (!roles.includes(user.role)) {
      next(Errors.forbidden());
      return;
    }
    next();
  };
}

export function currentUser(req: Request): AuthenticatedUser {
  const user = authenticatedUsers.get(req);
  if (!user) {
    throw Errors.unauthenticated();
  }
  return user;
}

/**
 * CSRF defence for the cookie-authenticated endpoints (refresh, logout).
 * The refresh cookie is SameSite=Strict and path-scoped already; in addition,
 * a browser request that announces a foreign Origin is refused outright.
 */
export function requireTrustedOrigin(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, _res, next) => {
    const origin = req.get('origin');
    if (origin === undefined || allowed.has(origin) || isSameOrigin(origin, req)) {
      next();
      return;
    }
    next(Errors.forbidden('Cross-site request blocked.'));
  };
}

function isSameOrigin(origin: string, req: Request): boolean {
  try {
    return new URL(origin).host === req.get('host');
  } catch {
    return false;
  }
}
