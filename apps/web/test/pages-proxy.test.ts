import { afterEach, describe, expect, it, vi } from 'vitest';

import { onRequest } from '../functions/api/[[path]]';

const API_ORIGIN = 'https://krokos-api.onrender.com';

/** Runs the Pages Function and returns the request it forwarded. */
async function forward(request: Request, env: { API_ORIGIN?: string } = { API_ORIGIN }) {
  const upstream = vi.fn((_target: URL, _init: RequestInit) =>
    Promise.resolve(new Response('{"data":{}}', { status: 200 })),
  );
  vi.stubGlobal('fetch', upstream);
  const response = await onRequest({ request, env });
  const call = upstream.mock.calls[0];
  return { response, target: call?.[0], init: call?.[1] };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Cloudflare Pages /api proxy', () => {
  it('forwards path, query, method and body to the API origin', async () => {
    const { target, init } = await forward(
      new Request('https://krokos.pages.dev/api/v1/orders/quote?locale=el', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: 'krokos_rt=abc' },
        body: '{"items":[]}',
      }),
    );
    expect(String(target)).toBe(`${API_ORIGIN}/api/v1/orders/quote?locale=el`);
    expect(init?.method).toBe('POST');
    expect(await new Response(init?.body).text()).toBe('{"items":[]}');
    const headers = new Headers(init?.headers);
    expect(headers.get('cookie')).toBe('krokos_rt=abc');
    expect(headers.get('x-forwarded-proto')).toBe('https');
    expect(headers.get('x-forwarded-host')).toBe('krokos.pages.dev');
    expect(init?.redirect).toBe('manual');
  });

  it('replaces a spoofed X-Forwarded-For with the address Cloudflare saw', async () => {
    const { init } = await forward(
      new Request('https://krokos.pages.dev/api/v1/menu', {
        headers: { 'x-forwarded-for': '1.2.3.4', 'cf-connecting-ip': '203.0.113.9' },
      }),
    );
    expect(new Headers(init?.headers).get('x-forwarded-for')).toBe('203.0.113.9');
  });

  it('drops a client-supplied X-Forwarded-For when Cloudflare gives no address', async () => {
    const { init } = await forward(
      new Request('https://krokos.pages.dev/api/v1/menu', {
        headers: { 'x-forwarded-for': '1.2.3.4', connection: 'keep-alive' },
      }),
    );
    const headers = new Headers(init?.headers);
    expect(headers.get('x-forwarded-for')).toBeNull();
    expect(headers.get('connection')).toBeNull();
  });

  it('sends no body for GET requests', async () => {
    const { init } = await forward(new Request('https://krokos.pages.dev/api/v1/health'));
    expect(init?.body).toBeNull();
  });

  it('answers 503 with the API error envelope when API_ORIGIN is missing', async () => {
    const { response, target } = await forward(
      new Request('https://krokos.pages.dev/api/v1/menu'),
      {},
    );
    expect(response.status).toBe(503);
    expect(target).toBeUndefined();
    expect(await response.json()).toEqual({
      error: { code: 'SERVICE_UNAVAILABLE', message: 'API_ORIGIN is not configured.' },
    });
  });
});
