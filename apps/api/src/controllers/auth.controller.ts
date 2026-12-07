import {
  REFRESH_TOKEN_COOKIE_NAME,
  REFRESH_TOKEN_COOKIE_PATH,
  changePasswordSchema,
  loginSchema,
} from '@krokos/shared';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';

import { sendData } from '../lib/http.js';
import { currentUser } from '../middlewares/auth.js';
import { parseBody } from '../middlewares/validate.js';
import type { AuthService, IssuedSession } from '../services/auth.service.js';

export interface AuthCookieConfig {
  /** `true` behind HTTPS; browsers drop Secure cookies on plain-http origins other than localhost. */
  readonly secure: boolean;
}

/**
 * The refresh cookie is invisible to JavaScript (httpOnly), never sent
 * cross-site (SameSite=Strict) and only sent to /api/v1/auth/* (Path).
 */
function cookieOptions(config: AuthCookieConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.secure,
    sameSite: 'strict',
    path: REFRESH_TOKEN_COOKIE_PATH,
  };
}

function readRefreshCookie(req: Request): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== 'object' || cookies === null) {
    return undefined;
  }
  const value = (cookies as Record<string, unknown>)[REFRESH_TOKEN_COOKIE_NAME];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function createAuthController(auth: AuthService, config: AuthCookieConfig) {
  const issue = (res: Response, session: IssuedSession): void => {
    res.cookie(REFRESH_TOKEN_COOKIE_NAME, session.refreshToken, {
      ...cookieOptions(config),
      expires: session.refreshTokenExpiresAt,
    });
    sendData(res, 200, session.body);
  };

  const clear = (res: Response): void => {
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, cookieOptions(config));
  };

  const login: RequestHandler = async (req, res) => {
    const { email, password } = parseBody(loginSchema, req);
    issue(res, await auth.login(email, password));
  };

  const refresh: RequestHandler = async (req, res) => {
    try {
      issue(res, await auth.refresh(readRefreshCookie(req)));
    } catch (error) {
      // A dead refresh cookie is useless; remove it so the client stops sending it.
      clear(res);
      throw error;
    }
  };

  const logout: RequestHandler = async (req, res) => {
    await auth.logout(readRefreshCookie(req));
    clear(res);
    res.status(204).end();
  };

  const me: RequestHandler = async (req, res) => {
    sendData(res, 200, await auth.getSessionUser(currentUser(req).id));
  };

  const changePassword: RequestHandler = async (req, res) => {
    const input = parseBody(changePasswordSchema, req);
    await auth.changePassword(currentUser(req).id, input.currentPassword, input.newPassword);
    clear(res);
    res.status(204).end();
  };

  return { login, refresh, logout, me, changePassword };
}
