import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { resetDatabase, startTestApp, type TestApp } from './harness.js';

/* Phase 2 acceptance: /api/v1/health and /api/docs respond correctly on a migrated database. */

describe('system endpoints', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await startTestApp();
    await resetDatabase(ctx.container);
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('GET /api/v1/health reports PostgreSQL and Redis up', async () => {
    const response = await request(ctx.app).get('/api/v1/health').expect(200);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.checks).toEqual({ database: 'up', redis: 'up' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('sets strict security headers and a request id on API responses', async () => {
    const response = await request(ctx.app).get('/api/v1/health');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('GET /api/docs serves Swagger UI under a self-only CSP', async () => {
    const response = await request(ctx.app).get('/api/docs').expect(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('/api/docs/assets/swagger-ui-bundle.js');
    expect(response.headers['content-security-policy']).toContain("script-src 'self'");

    await request(ctx.app)
      .get('/api/docs/init.js')
      .expect(200)
      .expect('content-type', /javascript/);
    await request(ctx.app).get('/api/docs/assets/swagger-ui-bundle.js').expect(200);
    await request(ctx.app).get('/api/docs/assets/package.json').expect(404);
  });

  it('GET /api/docs/openapi.json returns the OpenAPI 3.1 document', async () => {
    const response = await request(ctx.app).get('/api/docs/openapi.json').expect(200);
    expect(response.body.openapi).toBe('3.1.0');
    expect(Object.keys(response.body.paths)).toContain('/api/v1/orders');
  });

  it('answers unknown routes, malformed JSON and wrong media types with the error envelope', async () => {
    const notFound = await request(ctx.app).get('/api/v1/nope').expect(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');
    expect(notFound.body.error.requestId).toBe(notFound.headers['x-request-id']);

    const malformed = await request(ctx.app)
      .post('/api/v1/orders/quote')
      .set('Content-Type', 'application/json')
      .send('{"items": [');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('BAD_REQUEST');

    const form = await request(ctx.app)
      .post('/api/v1/auth/login')
      .type('form')
      .send('email=a@b.co&password=x');
    expect(form.status).toBe(415);
  });
});

describe('graceful degradation without Redis', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    // Nothing listens on this port: Redis is "down" for the whole suite.
    ctx = await startTestApp({ REDIS_URL: 'redis://127.0.0.1:6399/0' });
    await resetDatabase(ctx.container);
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('stays healthy (200) and reports itself degraded', async () => {
    const response = await request(ctx.app).get('/api/v1/health').expect(200);
    expect(response.body.data).toMatchObject({
      status: 'degraded',
      checks: { database: 'up', redis: 'down' },
    });
  });

  it('serves the menu straight from PostgreSQL', async () => {
    const response = await request(ctx.app).get('/api/v1/menu?locale=en').expect(200);
    expect(response.headers['x-cache']).toBe('MISS');
    expect(response.body.data.locale).toBe('en');
  });

  it('still rate-limits (per instance) instead of failing open', async () => {
    const attempts = [];
    for (let i = 0; i < 11; i += 1) {
      attempts.push(
        await request(ctx.app)
          .post('/api/v1/auth/login')
          .send({ email: 'nobody@krokos.com.tr', password: 'wrong-password' }),
      );
    }
    expect(attempts.slice(0, 10).every((r) => r.status === 401)).toBe(true);
    expect(attempts[10]?.status).toBe(429);
    expect(attempts[10]?.headers['retry-after']).toBe('900');
  });
});
