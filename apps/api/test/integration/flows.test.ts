import { randomUUID } from 'node:crypto';

import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { argon2PasswordHasher } from '../../src/lib/password.js';
import { resetDatabase, seedTestMenu, startTestApp, type TestApp } from './harness.js';

let ctx: TestApp;
let dishes: Awaited<ReturnType<typeof seedTestMenu>>;

beforeAll(async () => {
  ctx = await startTestApp();
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  await resetDatabase(ctx.container);
  await ctx.container.redis?.flushdb();
  dishes = await seedTestMenu(ctx.container);
});

const customer = {
  fullName: 'Eleni Papadopoulou',
  email: 'eleni@example.com',
  phone: '0532 123 45 67',
};

describe('menu', () => {
  it('negotiates the language and caches in Redis', async () => {
    const first = await request(ctx.app)
      .get('/api/v1/menu')
      .set('Accept-Language', 'el-GR,el;q=0.9')
      .expect(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(first.headers['content-language']).toBe('el');
    expect(first.body.data.categories[0].items[0].name).toBe('Αρνί κλέφτικο');

    const second = await request(ctx.app).get('/api/v1/menu?locale=el').expect(200);
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.headers['cache-control']).toContain('max-age=60');
  });

  it('falls back to Turkish, lets ?locale win over the header and rejects unknown locales', async () => {
    const plain = await request(ctx.app).get('/api/v1/menu').expect(200);
    expect(plain.headers['content-language']).toBe('tr');
    expect(plain.body.data.categories[0].name).toBe('Mezeler');

    const explicit = await request(ctx.app)
      .get('/api/v1/menu?locale=en')
      .set('Accept-Language', 'el')
      .expect(200);
    expect(explicit.body.data.locale).toBe('en');
    const explicitItems = explicit.body.data.categories[0].items as { name: string }[];
    expect(explicitItems.map((i) => i.name)).toEqual(['Lamb Kleftiko', 'Santorini Fava']);

    const invalid = await request(ctx.app).get('/api/v1/menu?locale=de').expect(400);
    expect(invalid.body.error.issues[0].path).toBe('locale');
  });

  it('hides archived dishes and inactive categories but flags sold-out dishes', async () => {
    const hidden = await ctx.container.prisma.menuCategory.create({
      data: {
        slug: 'tatli',
        nameTr: 'Tatlılar',
        nameEn: 'Desserts',
        nameEl: 'Γλυκά',
        isActive: false,
      },
    });
    await ctx.container.prisma.menuItem.create({
      data: {
        categoryId: hidden.id,
        slug: 'zerde',
        nameTr: 'Zerde',
        nameEn: 'Zerde',
        nameEl: 'Ζερντέ',
        descriptionTr: 'Safranlı pirinç tatlısı.',
        descriptionEn: 'Saffron rice pudding.',
        descriptionEl: 'Ρυζόγαλο με σαφράν.',
        priceMinor: 24_000,
      },
    });
    await ctx.container.prisma.menuItem.update({
      where: { id: dishes.kleftiko.id },
      data: { archivedAt: new Date() },
    });
    await ctx.container.prisma.menuItem.update({
      where: { id: dishes.fava.id },
      data: { isAvailable: false },
    });

    const menu = await request(ctx.app).get('/api/v1/menu?locale=tr').expect(200);
    expect(menu.body.data.categories).toHaveLength(1);
    expect(menu.body.data.categories[0].items).toEqual([
      expect.objectContaining({ slug: 'santorini-fava', isAvailable: false }),
    ]);
  });
});

describe('reservations', () => {
  const booking = {
    date: '2026-12-10',
    time: '20:00',
    partySize: 2,
    seatingPreference: 'TERRACE',
    guest: customer,
    locale: 'tr',
    acceptPrivacyNotice: true,
  };

  it('books, looks up and cancels a table', async () => {
    const created = await request(ctx.app).post('/api/v1/reservations').send(booking).expect(201);
    expect(created.body.data).toMatchObject({
      status: 'CONFIRMED',
      seatingArea: 'TERRACE',
      time: '20:00',
    });
    const code: string = created.body.data.code;

    await request(ctx.app)
      .post('/api/v1/reservations/lookup')
      .send({ code: code.toLowerCase(), email: 'ELENI@example.com' })
      .expect(200);

    const cancelled = await request(ctx.app)
      .post('/api/v1/reservations/cancel')
      .send({ code, email: 'eleni@example.com' })
      .expect(200);
    expect(cancelled.body.data.status).toBe('CANCELLED');
  });

  it('does not reveal a booking to someone with only the code', async () => {
    const created = await request(ctx.app).post('/api/v1/reservations').send(booking).expect(201);
    const lookup = await request(ctx.app)
      .post('/api/v1/reservations/lookup')
      .send({ code: created.body.data.code, email: 'stranger@example.com' })
      .expect(404);
    expect(lookup.body.error.code).toBe('NOT_FOUND');
    await request(ctx.app)
      .post('/api/v1/reservations/lookup')
      .send({ code: 'not-a-code', email: 'eleni@example.com' })
      .expect(400);
  });

  it('validates guest input and never trusts a client-chosen status', async () => {
    const invalid = await request(ctx.app)
      .post('/api/v1/reservations')
      .send({ ...booking, partySize: 0, guest: { ...customer, email: 'not-an-email' } })
      .expect(400);
    const issues = invalid.body.error.issues as { path: string }[];
    const paths = issues.map((issue) => issue.path);
    expect(paths).toEqual(expect.arrayContaining(['partySize', 'guest.email']));

    await request(ctx.app)
      .post('/api/v1/reservations')
      .send({ ...booking, status: 'SEATED' })
      .expect(400);
    await request(ctx.app)
      .post('/api/v1/reservations')
      .send({ ...booking, acceptPrivacyNotice: false })
      .expect(400);
  });

  it('reports availability per seating and rejects closed days', async () => {
    const availability = await request(ctx.app)
      .get('/api/v1/reservations/availability?date=2026-12-10&partySize=4')
      .expect(200);
    expect(availability.body.data.slots[0]).toEqual({
      time: '18:00',
      available: true,
      seatingAreas: ['INDOOR', 'TERRACE', 'BAR'],
    });

    const monday = await request(ctx.app)
      .post('/api/v1/reservations')
      .send({ ...booking, date: '2026-12-14' })
      .expect(422);
    expect(monday.body.error).toMatchObject({
      code: 'RESERVATION_TIMING_INVALID',
      details: { reason: 'CLOSED' },
    });
  });

  it('never overbooks under concurrent requests (advisory lock)', async () => {
    // Parties of 10 fit only indoors (40 covers), so exactly four can be seated.
    // The limiter lets 10 of these 10 requests through; all race for the same slot.
    const attempts = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(ctx.app)
          .post('/api/v1/reservations')
          .send({ ...booking, partySize: 10, seatingPreference: undefined }),
      ),
    );
    const statuses = attempts.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 201, 201, 201, 409, 409, 409, 409, 409, 409]);
    const seats = await ctx.container.prisma.reservation.aggregate({ _sum: { partySize: true } });
    expect(seats._sum.partySize).toBe(40);
  });
});

describe('orders', () => {
  const order = () => ({
    fulfillmentType: 'PICKUP',
    items: [
      { menuItemId: dishes.kleftiko.id, quantity: 2 },
      { menuItemId: dishes.fava.id, quantity: 1, note: 'Ekstra kapari' },
    ],
    customer,
    locale: 'en',
    acceptPrivacyNotice: true,
  });

  it('prices a basket on the server', async () => {
    const quote = await request(ctx.app)
      .post('/api/v1/orders/quote?locale=en')
      .send({ fulfillmentType: 'DELIVERY', items: order().items })
      .expect(200);
    expect(quote.body.data).toMatchObject({
      subtotalMinor: 288_000,
      deliveryFeeMinor: 0,
      totalMinor: 288_000,
      acceptingOrders: true,
    });
  });

  it('places an order once per idempotency key', async () => {
    const key = randomUUID();
    const first = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', key)
      .send(order())
      .expect(201);
    expect(first.body.data.totalMinor).toBe(288_000);
    expect(first.body.data.code).toMatch(/^KO-/);

    const replay = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', key)
      .send(order())
      .expect(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body.data.id).toBe(first.body.data.id);
    expect(await ctx.container.prisma.order.count()).toBe(1);
  });

  it('rejects client-supplied prices and a missing idempotency key', async () => {
    const tampered = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send({ ...order(), totalMinor: 1 })
      .expect(400);
    expect(tampered.body.error.code).toBe('VALIDATION_FAILED');

    const noKey = await request(ctx.app).post('/api/v1/orders').send(order()).expect(400);
    expect(noKey.body.error.issues[0].path).toBe('headers.idempotency-key');
  });

  it.each([
    [
      'a unit price inside a line',
      (o: Record<string, unknown>) => ({
        ...o,
        items: [{ menuItemId: dishes.fava.id, quantity: 1, unitPriceMinor: 1 }],
      }),
    ],
    [
      'a line total',
      (o: Record<string, unknown>) => ({
        ...o,
        items: [{ menuItemId: dishes.fava.id, quantity: 1, lineTotalMinor: 1 }],
      }),
    ],
    ['a subtotal', (o: Record<string, unknown>) => ({ ...o, subtotalMinor: 1 })],
    ['a delivery fee', (o: Record<string, unknown>) => ({ ...o, deliveryFeeMinor: 0 })],
    ['a discount', (o: Record<string, unknown>) => ({ ...o, discountMinor: 288_000 })],
    [
      'a negative quantity',
      (o: Record<string, unknown>) => ({
        ...o,
        items: [{ menuItemId: dishes.fava.id, quantity: -3 }],
      }),
    ],
    [
      'a fractional quantity',
      (o: Record<string, unknown>) => ({
        ...o,
        items: [{ menuItemId: dishes.fava.id, quantity: 0.5 }],
      }),
    ],
    ['a status', (o: Record<string, unknown>) => ({ ...o, status: 'COMPLETED' })],
  ])('rejects an order that carries %s and stores nothing', async (_, tamper) => {
    const response = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send(tamper(order()))
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    expect(await ctx.container.prisma.order.count()).toBe(0);
  });

  it('charges the price in the database at the moment of ordering', async () => {
    await ctx.container.prisma.menuItem.update({
      where: { id: dishes.kleftiko.id },
      data: { priceMinor: 140_000 },
    });
    const placed = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send(order())
      .expect(201);
    expect(placed.body.data.subtotalMinor).toBe(2 * 140_000 + 38_000);
    const stored = await ctx.container.prisma.order.findUniqueOrThrow({
      where: { id: placed.body.data.id },
      include: { items: true },
    });
    expect(stored.totalMinor).toBe(318_000);
    expect(stored.items.find((i) => i.menuItemId === dishes.kleftiko.id)?.unitPriceMinor).toBe(
      140_000,
    );
  });

  it('refuses unknown and sold-out dishes', async () => {
    const unknown = randomUUID();
    const quote = await request(ctx.app)
      .post('/api/v1/orders/quote')
      .send({ fulfillmentType: 'PICKUP', items: [{ menuItemId: unknown, quantity: 1 }] })
      .expect(200);
    expect(quote.body.data.unavailableMenuItemIds).toEqual([unknown]);
    expect(quote.body.data.totalMinor).toBe(0);

    await ctx.container.prisma.menuItem.update({
      where: { id: dishes.fava.id },
      data: { isAvailable: false },
    });
    const soldOut = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send(order())
      .expect(409);
    expect(soldOut.body.error).toMatchObject({
      code: 'MENU_ITEM_UNAVAILABLE',
      details: { unavailableMenuItemIds: [dishes.fava.id] },
    });
  });

  it('lets the guest track the order only with the matching e-mail', async () => {
    const placed = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Idempotency-Key', randomUUID())
      .send(order())
      .expect(201);
    const code: string = placed.body.data.code;
    await request(ctx.app)
      .post('/api/v1/orders/lookup')
      .send({ code, email: 'eleni@example.com' })
      .expect(200);
    await request(ctx.app)
      .post('/api/v1/orders/lookup')
      .send({ code, email: 'someone@example.com' })
      .expect(404);
  });
});

describe('staff authentication and admin access', () => {
  const password = 'safran-ve-zeytin-2026';

  async function createStaff(role: 'ADMIN' | 'STAFF', email: string) {
    await ctx.container.prisma.user.create({
      data: {
        email,
        fullName: 'Test Staff',
        role,
        passwordHash: await argon2PasswordHasher.hash(password),
      },
    });
  }

  function refreshCookie(setCookie: string[] | string | undefined): string {
    const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
    const cookie = cookies.find((value) => value.startsWith('krokos_rt='));
    if (!cookie) {
      throw new Error('refresh cookie not set');
    }
    return cookie;
  }

  it('signs in with an httpOnly, SameSite=Strict, path-scoped refresh cookie', async () => {
    await createStaff('ADMIN', 'admin@krokos.com.tr');
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'Admin@Krokos.com.tr', password })
      .expect(200);
    expect(login.body.data.tokenType).toBe('Bearer');
    const cookie = refreshCookie(login.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/v1/auth');

    const me = await request(ctx.app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${String(login.body.data.accessToken)}`)
      .expect(200);
    expect(me.body.data.email).toBe('admin@krokos.com.tr');
  });

  it('rotates refresh tokens and revokes the login when an old one is replayed', async () => {
    await createStaff('ADMIN', 'admin@krokos.com.tr');
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@krokos.com.tr', password });
    const original = refreshCookie(login.headers['set-cookie']).split(';')[0] ?? '';

    const refreshed = await request(ctx.app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', original)
      .expect(200);
    const rotated = refreshCookie(refreshed.headers['set-cookie']).split(';')[0] ?? '';
    expect(rotated === original).toBe(false);

    ctx.clock.advance(60_000); // past the benign-race grace period
    await request(ctx.app).post('/api/v1/auth/refresh').set('Cookie', original).expect(401);
    await request(ctx.app).post('/api/v1/auth/refresh').set('Cookie', rotated).expect(401);
  });

  it('blocks cross-site refresh attempts', async () => {
    await request(ctx.app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example')
      .expect(403);
  });

  it('enforces authentication and roles on admin routes', async () => {
    await request(ctx.app).get('/api/v1/admin/orders').expect(401);

    await createStaff('STAFF', 'garson@krokos.com.tr');
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'garson@krokos.com.tr', password });
    const token = `Bearer ${String(login.body.data.accessToken)}`;

    await request(ctx.app).get('/api/v1/admin/orders').set('Authorization', token).expect(200);
    await request(ctx.app)
      .patch(`/api/v1/admin/menu/items/${dishes.fava.id}/availability`)
      .set('Authorization', token)
      .send({ isAvailable: false })
      .expect(200);
    await request(ctx.app)
      .patch(`/api/v1/admin/menu/items/${dishes.fava.id}`)
      .set('Authorization', token)
      .send({ priceMinor: 1 })
      .expect(403);
    await request(ctx.app).get('/api/v1/admin/staff').set('Authorization', token).expect(403);
  });

  it('answers a wrong password and an unknown e-mail with the same 401', async () => {
    await createStaff('ADMIN', 'admin@krokos.com.tr');
    const wrong = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@krokos.com.tr', password: 'yanlis-parola-123' })
      .expect(401);
    const unknown = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@krokos.com.tr', password: 'yanlis-parola-123' })
      .expect(401);
    expect(wrong.body.error).toEqual({
      ...unknown.body.error,
      requestId: wrong.body.error.requestId,
    });
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('rejects forged, tampered, expired and malformed access tokens', async () => {
    await createStaff('STAFF', 'garson@krokos.com.tr');
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'garson@krokos.com.tr', password });
    const valid = String(login.body.data.accessToken);
    const userId = String(login.body.data.user.id);

    // Same claims, promoted to ADMIN, signed with a secret the server does not know.
    const forged = await new SignJWT({ role: 'ADMIN' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer('krokos-api')
      .setAudience('krokos-staff')
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(new TextEncoder().encode('attacker-secret-attacker-secret-1234'));
    const [header, payload] = valid.split('.');
    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${payload ?? ''}.`;
    const tampered = `${header ?? ''}.${Buffer.from(JSON.stringify({ sub: userId, role: 'ADMIN' })).toString('base64url')}.${valid.split('.')[2] ?? ''}`;

    for (const token of [forged, unsigned, tampered, 'not-a-jwt']) {
      const response = await request(ctx.app)
        .get('/api/v1/admin/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    }
    await request(ctx.app).get('/api/v1/admin/orders').set('Authorization', valid).expect(401); // no "Bearer"

    ctx.clock.advance(16 * 60_000); // access tokens live 15 minutes
    await request(ctx.app)
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${valid}`)
      .expect(401);
  });

  it('gives ADMIN the staff and pricing endpoints; a deactivated account cannot refresh', async () => {
    await createStaff('ADMIN', 'admin@krokos.com.tr');
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@krokos.com.tr', password });
    const token = `Bearer ${String(login.body.data.accessToken)}`;

    await request(ctx.app).get('/api/v1/admin/staff').set('Authorization', token).expect(200);
    const repriced = await request(ctx.app)
      .patch(`/api/v1/admin/menu/items/${dishes.fava.id}`)
      .set('Authorization', token)
      .send({ priceMinor: 42_000 })
      .expect(200);
    expect(repriced.body.data.priceMinor).toBe(42_000);

    const filtered = await request(ctx.app)
      .get(`/api/v1/admin/menu/items?categoryId=${dishes.category.id}&includeArchived=false`)
      .set('Authorization', token)
      .expect(200);
    expect(filtered.body.data).toHaveLength(2);

    // Access tokens are stateless (15 min); deactivation takes effect at the next refresh.
    const cookie = refreshCookie(login.headers['set-cookie']).split(';')[0] ?? '';
    await ctx.container.prisma.user.updateMany({ data: { isActive: false } });
    await request(ctx.app).post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('logs out by revoking the refresh token', async () => {
    await createStaff('ADMIN', 'admin@krokos.com.tr');
    const login = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@krokos.com.tr', password });
    const cookie = refreshCookie(login.headers['set-cookie']).split(';')[0] ?? '';
    await request(ctx.app).post('/api/v1/auth/logout').set('Cookie', cookie).expect(204);
    await request(ctx.app).post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);
  });
});
