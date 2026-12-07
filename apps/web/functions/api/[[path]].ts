/**
 * Cloudflare Pages Function: forwards every /api/* request to the API
 * (Render, Railway, a VPS…), so the browser only ever talks to the site's own
 * origin. That keeps the CSP at `connect-src 'self'` and the httpOnly refresh
 * cookie first-party (SameSite=Strict) — a cross-site API would turn it into a
 * third-party cookie that Safari and Firefox block.
 *
 * `_redirects` cannot proxy to another domain; a Function can.
 * Set API_ORIGIN (e.g. https://krokos-api.onrender.com) in the Pages project.
 */

interface Env {
  readonly API_ORIGIN?: string;
}

interface PagesContext {
  readonly request: Request;
  readonly env: Env;
}

/** Connection-level headers that must not be forwarded by a proxy. */
const HOP_BY_HOP = [
  'connection',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
];

export async function onRequest({ request, env }: PagesContext): Promise<Response> {
  if (!env.API_ORIGIN) {
    return Response.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'API_ORIGIN is not configured.' } },
      { status: 503 },
    );
  }

  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, env.API_ORIGIN);

  const headers = new Headers(request.headers);
  for (const name of HOP_BY_HOP) {
    headers.delete(name);
  }
  // Replace, never append: a visitor must not be able to choose the address the
  // API rate-limits on. Cloudflare sets CF-Connecting-IP itself.
  const visitor = request.headers.get('cf-connecting-ip');
  if (visitor) {
    headers.set('x-forwarded-for', visitor);
  } else {
    headers.delete('x-forwarded-for');
  }
  headers.set('x-forwarded-proto', 'https');
  headers.set('x-forwarded-host', incoming.host);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  return fetch(target, {
    method: request.method,
    headers,
    body: hasBody ? request.body : null,
    redirect: 'manual',
  });
}
