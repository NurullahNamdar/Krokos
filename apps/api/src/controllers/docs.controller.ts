import { createRequire } from 'node:module';
import path from 'node:path';

import { API_DOCS_PATH } from '@krokos/shared';
import type { RequestHandler } from 'express';

import { Errors } from '../lib/errors.js';

/**
 * Swagger UI served from the `swagger-ui-dist` package — no CDN, so the docs
 * page works offline and under a strict `'self'`-only CSP. Only the three
 * files the page needs are exposed, never the package directory.
 */
const ASSETS: Readonly<Record<string, string>> = {
  'swagger-ui.css': 'text/css; charset=utf-8',
  'swagger-ui-bundle.js': 'text/javascript; charset=utf-8',
  'favicon-32x32.png': 'image/png',
};

const require = createRequire(import.meta.url);

function swaggerUiDirectory(): string {
  return path.dirname(require.resolve('swagger-ui-dist/package.json'));
}

const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>KROKOS API</title>
    <link rel="icon" type="image/png" href="${API_DOCS_PATH}/assets/favicon-32x32.png" />
    <link rel="stylesheet" href="${API_DOCS_PATH}/assets/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="${API_DOCS_PATH}/assets/swagger-ui-bundle.js"></script>
    <script src="${API_DOCS_PATH}/init.js"></script>
  </body>
</html>
`;

/* External script instead of inline: the CSP allows no inline scripts. */
const INIT_SCRIPT = `window.addEventListener('load', function () {
  window.ui = SwaggerUIBundle({
    url: '${API_DOCS_PATH}/openapi.json',
    dom_id: '#swagger-ui',
    deepLinking: true,
    displayRequestDuration: true,
    withCredentials: true,
  });
});
`;

export function createDocsController(openApiDocument: Record<string, unknown>) {
  const directory = swaggerUiDirectory();

  const page: RequestHandler = (_req, res) => {
    res.type('html').setHeader('Cache-Control', 'no-cache').send(PAGE);
  };

  const init: RequestHandler = (_req, res) => {
    res.type('text/javascript').setHeader('Cache-Control', 'no-cache').send(INIT_SCRIPT);
  };

  const spec: RequestHandler = (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(openApiDocument);
  };

  const asset: RequestHandler = (req, res, next) => {
    // Express 5 types route params as string | string[] (wildcards); `:file` is a single segment.
    const param = req.params['file'];
    const file = typeof param === 'string' ? param : undefined;
    const contentType = file === undefined ? undefined : ASSETS[file];
    if (file === undefined || contentType === undefined) {
      next(Errors.notFound('Asset'));
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.sendFile(file, { root: directory, maxAge: '1d', dotfiles: 'deny' });
  };

  return { page, init, spec, asset };
}
