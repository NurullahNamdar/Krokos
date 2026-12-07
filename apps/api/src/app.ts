import { API_BASE_PATH, API_DOCS_PATH } from '@krokos/shared';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';

import type { AppContainer } from './container.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createRateLimiters } from './middlewares/rate-limit.js';
import { requestLogging } from './middlewares/request-logging.js';
import { apiSecurityHeaders, corsPolicy, noStoreByDefault } from './middlewares/security.js';
import { requireJsonBody } from './middlewares/validate.js';
import { createApiRouter, createDocsRouter } from './routes/index.js';

/** Builds the Express application. Pure wiring: no listening, no process handlers. */
export function createApp(container: AppContainer): Express {
  const { config, logger } = container;
  const app = express();

  app.disable('x-powered-by');
  // Client IPs (rate limits, logs) come from X-Forwarded-For only for this many trusted hops.
  app.set('trust proxy', config.TRUST_PROXY_HOPS);
  // No nested objects (`?a[b]=1`); repeated keys still become arrays, which the
  // Zod query schemas reject, so parameter pollution never reaches a service.
  app.set('query parser', 'simple');

  app.use(requestLogging(logger, config.TRUST_PROXY_HOPS > 0));
  app.use(apiSecurityHeaders());
  app.use(corsPolicy(config.CORS_ORIGINS));

  const limiters = createRateLimiters({ guard: container.redisGuard, clock: container.clock });
  app.use('/api', limiters.global, noStoreByDefault);

  app.use(requireJsonBody);
  app.use(express.json({ limit: '32kb', strict: true, type: 'application/json' }));
  app.use(cookieParser());

  app.use(API_BASE_PATH, createApiRouter(container, limiters));
  if (config.API_DOCS_ENABLED) {
    app.use(API_DOCS_PATH, createDocsRouter(container));
  }

  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
