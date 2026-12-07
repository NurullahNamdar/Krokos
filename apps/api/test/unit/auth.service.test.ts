import { describe, expect, it } from 'vitest';

import { ErrorCode } from '@krokos/shared';

import { generateOpaqueToken, newId, sha256Hex } from '../../src/lib/crypto.js';
import { AuthService } from '../../src/services/auth.service.js';
import { expectAppError } from '../helpers/assertions.js';
import {
  FakeClock,
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
  MemoryLogger,
  fakeAccessTokens,
  fakePasswordHasher,
} from '../helpers/fakes.js';

const PASSWORD = 'safran-ve-zeytin-2026';
const DAY = 86_400_000;

function setup() {
  const clock = new FakeClock(new Date('2026-12-06T10:00:00Z'));
  const users = new InMemoryUserRepository();
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const logger = new MemoryLogger();
  const user = users.add();
  const service = new AuthService({
    users,
    refreshTokens,
    passwords: fakePasswordHasher,
    accessTokens: fakeAccessTokens,
    opaqueTokens: { generate: generateOpaqueToken, hash: sha256Hex },
    newId,
    clock,
    logger,
    config: { refreshTokenTtlMs: 7 * DAY, reuseGraceMs: 10_000 },
  });
  return { clock, users, refreshTokens, logger, user, service };
}

describe('AuthService.login', () => {
  it('issues an access token and stores only a hash of the refresh token', async () => {
    const { service, refreshTokens, users, user } = setup();
    const session = await service.login(user.email, PASSWORD);
    expect(session.body).toEqual({
      accessToken: `access:${user.id}:ADMIN`,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: 'ADMIN' },
    });
    const stored = [...refreshTokens.rows.values()];
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).toBe(sha256Hex(session.refreshToken));
    expect(stored[0]?.tokenHash === session.refreshToken).toBe(false);
    expect(session.refreshTokenExpiresAt.toISOString()).toBe('2026-12-13T10:00:00.000Z');
    expect((await users.findById(user.id))?.lastLoginAt?.toISOString()).toBe(
      '2026-12-06T10:00:00.000Z',
    );
  });

  it('answers unknown e-mails and wrong passwords identically', async () => {
    const { service, user } = setup();
    const wrongPassword = await expectAppError(
      service.login(user.email, 'nope'),
      401,
      ErrorCode.UNAUTHENTICATED,
    );
    const unknownUser = await expectAppError(
      service.login('ghost@krokos.com.tr', PASSWORD),
      401,
      ErrorCode.UNAUTHENTICATED,
    );
    expect(wrongPassword.message).toBe(unknownUser.message);
  });

  it('rejects deactivated staff', async () => {
    const { service, users } = setup();
    const inactive = users.add({ email: 'former@krokos.com.tr', isActive: false });
    await expectAppError(service.login(inactive.email, PASSWORD), 401, ErrorCode.UNAUTHENTICATED);
  });
});

describe('AuthService.refresh', () => {
  it('rotates the refresh token', async () => {
    const { service, user, refreshTokens } = setup();
    const login = await service.login(user.email, PASSWORD);
    const refreshed = await service.refresh(login.refreshToken);
    expect(refreshed.refreshToken === login.refreshToken).toBe(false);
    expect(refreshed.body.user.id).toBe(user.id);
    expect(refreshTokens.activeCount()).toBe(1);
  });

  it('treats an immediate replay as a benign race (no family revocation)', async () => {
    const { service, user, refreshTokens } = setup();
    const login = await service.login(user.email, PASSWORD);
    await service.refresh(login.refreshToken);
    await expectAppError(service.refresh(login.refreshToken), 401, ErrorCode.UNAUTHENTICATED);
    expect(refreshTokens.activeCount()).toBe(1);
  });

  it('revokes the whole login when a rotated token is replayed later (theft)', async () => {
    const { service, user, refreshTokens, clock, logger } = setup();
    const login = await service.login(user.email, PASSWORD);
    const legit = await service.refresh(login.refreshToken);
    clock.advance(60_000);

    await expectAppError(service.refresh(login.refreshToken), 401, ErrorCode.UNAUTHENTICATED);
    expect(refreshTokens.activeCount()).toBe(0);
    expect(
      logger.entries.some((e) => e.level === 'warn' && e.msg?.includes('reuse detected')),
    ).toBe(true);
    // The legitimate holder is signed out too.
    await expectAppError(service.refresh(legit.refreshToken), 401, ErrorCode.UNAUTHENTICATED);
  });

  it('rejects expired, unknown and missing tokens', async () => {
    const { service, user, clock } = setup();
    const login = await service.login(user.email, PASSWORD);
    clock.advance(7 * DAY + 1);
    await expectAppError(service.refresh(login.refreshToken), 401, ErrorCode.UNAUTHENTICATED);
    await expectAppError(service.refresh('forged'), 401, ErrorCode.UNAUTHENTICATED);
    await expectAppError(service.refresh(undefined), 401, ErrorCode.UNAUTHENTICATED);
  });

  it('stops refreshing once the account is deactivated', async () => {
    const { service, user, users } = setup();
    const login = await service.login(user.email, PASSWORD);
    users.rows.set(user.id, { ...user, isActive: false });
    await expectAppError(service.refresh(login.refreshToken), 401, ErrorCode.UNAUTHENTICATED);
  });
});

describe('AuthService session management', () => {
  it('logout revokes the login', async () => {
    const { service, user, refreshTokens } = setup();
    const login = await service.login(user.email, PASSWORD);
    await service.logout(login.refreshToken);
    expect(refreshTokens.activeCount()).toBe(0);
    await service.logout(undefined); // no-op
  });

  it('changing the password signs out every device', async () => {
    const { service, user, refreshTokens } = setup();
    await service.login(user.email, PASSWORD);
    await service.login(user.email, PASSWORD);
    await service.changePassword(user.id, PASSWORD, 'yeni-safran-parolasi-2027');
    expect(refreshTokens.activeCount()).toBe(0);
    await expectAppError(service.login(user.email, PASSWORD), 401, ErrorCode.UNAUTHENTICATED);
    expect((await service.login(user.email, 'yeni-safran-parolasi-2027')).body.user.id).toBe(
      user.id,
    );
  });

  it('refuses a duplicate staff e-mail', async () => {
    const { service, user } = setup();
    await expectAppError(
      service.createStaff({
        email: user.email,
        fullName: 'Kopya',
        role: 'STAFF',
        password: PASSWORD,
      }),
      409,
      ErrorCode.CONFLICT,
    );
  });
});
