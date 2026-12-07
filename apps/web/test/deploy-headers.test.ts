import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/**
 * The security headers live in three places: Nginx (VPS / Docker), vercel.json
 * and Cloudflare's _headers. This test fails when they drift apart.
 */
const root = new URL('../../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');

const SECURITY_HEADERS = [
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
  'Cross-Origin-Resource-Policy',
];

function nginxHeaders(): Map<string, string> {
  const conf = read('nginx/default.conf');
  return new Map(
    [...conf.matchAll(/add_header\s+([\w-]+)\s+"([^"]+)"\s+always;/g)].map(
      (match) => [match[1] ?? '', match[2] ?? ''] as const,
    ),
  );
}

interface VercelConfig {
  readonly rewrites: readonly { source: string; destination: string }[];
  readonly headers: readonly {
    source: string;
    headers: readonly { key: string; value: string }[];
  }[];
}

function vercelHeaders(): Map<string, string> {
  const config = JSON.parse(read('apps/web/vercel.json')) as VercelConfig;
  const site = config.headers.find((entry) => entry.source === '/((?!api/).*)');
  return new Map(site?.headers.map((header) => [header.key, header.value] as const));
}

function cloudflareHeaders(): Map<string, string> {
  const file = read('apps/web/public/_headers');
  const block = file.split('/*\n')[1]?.split('\n\n')[0] ?? '';
  return new Map(
    block
      .split('\n')
      .map((line) => /^\s+([\w-]+):\s(.+)$/.exec(line))
      .filter((match): match is RegExpExecArray => match !== null)
      .map((match) => [match[1] ?? '', match[2] ?? ''] as const),
  );
}

describe('deployment security headers', () => {
  const nginx = nginxHeaders();

  it.each(SECURITY_HEADERS)('%s is identical on Nginx, Vercel and Cloudflare Pages', (name) => {
    expect(nginx.get(name)).toBeTruthy();
    expect(vercelHeaders().get(name)).toBe(nginx.get(name));
    expect(cloudflareHeaders().get(name)).toBe(nginx.get(name));
  });

  it('keeps the CSP self-only, so the API must be proxied on the same origin', () => {
    expect(nginx.get('Content-Security-Policy')).toContain("connect-src 'self'");
    expect(nginx.get('Content-Security-Policy')).toContain("script-src 'self';");
  });

  it('proxies /api before the SPA fallback on Vercel', () => {
    const config = JSON.parse(read('apps/web/vercel.json')) as VercelConfig;
    expect(config.rewrites[0]?.source).toBe('/api/:path*');
    expect(config.rewrites[0]?.destination).toMatch(/^https:\/\/[^/]+\/api\/:path\*$/);
    expect(config.rewrites.at(-1)?.destination).toBe('/index.html');
  });
});
