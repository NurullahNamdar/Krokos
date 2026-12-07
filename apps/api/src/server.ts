import type { Server } from 'node:http';

import { createApp } from './app.js';
import { InvalidEnvironmentError, loadEnv, type Env } from './config/env.js';
import { createContainer, disposeContainer } from './container.js';
import { createLogger } from './lib/logger.js';
import { connectInBackground } from './lib/redis.js';

const SHUTDOWN_GRACE_MS = 10_000;

function readConfig(): Env {
  try {
    return loadEnv();
  } catch (error) {
    if (error instanceof InvalidEnvironmentError) {
      // The logger is not configured yet; this is the one place stderr is used directly.
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

function main(): void {
  const config = readConfig();
  const logger = createLogger(config);
  const container = createContainer(config, logger);
  if (container.redis) {
    connectInBackground(container.redis, logger);
  }
  if (config.NODE_ENV === 'production' && !config.COOKIE_SECURE) {
    logger.warn({}, 'COOKIE_SECURE=false in production — refresh cookies are sent over plain HTTP');
  }

  const app = createApp(container);
  const server: Server = app.listen(config.PORT, config.HOST, (error?: Error) => {
    // Express 5 reports listen failures (e.g. EADDRINUSE) through this callback.
    if (error) {
      logger.fatal({ err: error }, 'HTTP server failed to start');
      process.exit(1);
    }
    logger.info({ port: config.PORT, env: config.NODE_ENV }, 'KROKOS API listening');
  });
  // Slightly above typical load-balancer idle timeouts, to avoid racing them on keep-alive.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  server.on('error', (error) => {
    logger.fatal({ err: error }, 'HTTP server failed');
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down: draining in-flight requests');

    const forceExit = setTimeout(() => {
      logger.error({}, 'Graceful shutdown timed out; exiting');
      process.exit(1);
    }, SHUTDOWN_GRACE_MS);
    forceExit.unref();

    server.close(() => {
      void disposeContainer(container).finally(() => {
        logger.info({}, 'Shutdown complete');
        process.exit(0);
      });
    });
    server.closeIdleConnections();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled promise rejection');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception; exiting');
    process.exit(1);
  });
}

main();
