import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { API_BASE_PATH, HttpHeader } from '@krokos/shared';
import type { RequestHandler } from 'express';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

/** Accept upstream ids such as Nginx's 32-hex `$request_id`; anything else is replaced. */
const INCOMING_REQUEST_ID = /^[A-Za-z0-9-]{8,128}$/;

const HEALTH_PATH = `${API_BASE_PATH}/health`;

/**
 * Assigns every request an id (reusing the proxy's when it is trusted),
 * returns it in `X-Request-Id`, and logs one line per request — without query
 * strings, bodies, cookies or authorization headers.
 */
export function requestLogging(logger: Logger, trustIncomingId: boolean): RequestHandler {
  return pinoHttp({
    logger,
    genReqId: (req: IncomingMessage, res: ServerResponse) => {
      const incoming = req.headers[HttpHeader.REQUEST_ID];
      const id =
        trustIncomingId && typeof incoming === 'string' && INCOMING_REQUEST_ID.test(incoming)
          ? incoming
          : randomUUID();
      res.setHeader(HttpHeader.REQUEST_ID, id);
      return id;
    },
    autoLogging: { ignore: (req: IncomingMessage) => req.url === HEALTH_PATH },
    customLogLevel: (_req: IncomingMessage, res: ServerResponse, error?: Error) => {
      if (error !== undefined || res.statusCode >= 500) {
        return 'error';
      }
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
    serializers: {
      req: (req: { id: unknown; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        path: req.url.split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  });
}
