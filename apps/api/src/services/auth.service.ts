import type {
  AccessTokenResponse,
  SessionUser,
  StaffCreateInput,
  StaffMember,
} from '@krokos/shared';

import {
  UniqueConstraintError,
  type AccessTokenIssuer,
  type Clock,
  type Logger,
  type PasswordHasher,
  type RefreshTokenRepository,
  type UserRecord,
  type UserRepository,
} from '../domain/types.js';
import { Errors } from '../lib/errors.js';
import { toSessionUser, toStaffMember } from './presenters.js';

export interface AuthServiceConfig {
  readonly refreshTokenTtlMs: number;
  /**
   * A just-rotated token presented again within this window is treated as a
   * benign race (two tabs refreshing at once), not as theft.
   */
  readonly reuseGraceMs: number;
}

export interface OpaqueTokens {
  generate(): string;
  hash(token: string): string;
}

export interface AuthServiceDeps {
  readonly users: UserRepository;
  readonly refreshTokens: RefreshTokenRepository;
  readonly passwords: PasswordHasher;
  readonly accessTokens: AccessTokenIssuer;
  readonly opaqueTokens: OpaqueTokens;
  readonly newId: () => string;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly config: AuthServiceConfig;
}

/** Result of a login or refresh: the JSON body plus the cookie the controller sets. */
export interface IssuedSession {
  readonly body: AccessTokenResponse;
  readonly refreshToken: string;
  readonly refreshTokenExpiresAt: Date;
}

const INVALID_CREDENTIALS = 'Invalid e-mail or password.';
const SESSION_EXPIRED = 'Your session has expired. Please sign in again.';

export class AuthService {
  private dummyHash: Promise<string> | undefined;

  constructor(private readonly deps: AuthServiceDeps) {}

  async login(email: string, password: string): Promise<IssuedSession> {
    const user = await this.deps.users.findByEmail(email);
    if (!user) {
      // Spend the same time as a real verification so response timing does
      // not reveal which e-mail addresses have accounts.
      await this.deps.passwords.verify(await this.getDummyHash(), password);
      throw Errors.unauthenticated(INVALID_CREDENTIALS);
    }

    const passwordMatches = await this.deps.passwords.verify(user.passwordHash, password);
    if (!passwordMatches || !user.isActive) {
      this.deps.logger.warn({ userId: user.id, active: user.isActive }, 'Failed staff login');
      throw Errors.unauthenticated(INVALID_CREDENTIALS);
    }

    const now = this.deps.clock.now();
    await this.deps.users.recordLogin(user.id, now);
    this.deps.logger.info({ userId: user.id, role: user.role }, 'Staff signed in');
    return this.startFamily(user, now);
  }

  /**
   * Exchanges a refresh token for a new access token and a new refresh token
   * (rotation). Presenting an already-rotated token revokes every token of
   * that login, which locks out whoever stole it.
   */
  async refresh(rawToken: string | undefined): Promise<IssuedSession> {
    if (!rawToken) {
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }
    const now = this.deps.clock.now();
    const record = await this.deps.refreshTokens.findByHash(this.deps.opaqueTokens.hash(rawToken));
    if (!record) {
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }

    if (record.revokedAt) {
      const sinceRevocation = now.getTime() - record.revokedAt.getTime();
      if (sinceRevocation > this.deps.config.reuseGraceMs) {
        await this.deps.refreshTokens.revokeFamily(record.familyId, now);
        this.deps.logger.warn(
          { userId: record.userId, familyId: record.familyId },
          'Refresh token reuse detected — all sessions of this login revoked',
        );
      }
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }

    if (record.expiresAt.getTime() <= now.getTime()) {
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }

    const user = await this.deps.users.findById(record.userId);
    if (!user || !user.isActive) {
      await this.deps.refreshTokens.revokeFamily(record.familyId, now);
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }

    const refreshToken = this.deps.opaqueTokens.generate();
    const refreshTokenExpiresAt = new Date(now.getTime() + this.deps.config.refreshTokenTtlMs);
    const rotated = await this.deps.refreshTokens.rotate(
      record.id,
      {
        userId: user.id,
        familyId: record.familyId,
        tokenHash: this.deps.opaqueTokens.hash(refreshToken),
        expiresAt: refreshTokenExpiresAt,
      },
      now,
    );
    if (!rotated) {
      // A concurrent refresh with the same token won; this one must not mint a second family member.
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }

    return { body: await this.accessTokenBody(user), refreshToken, refreshTokenExpiresAt };
  }

  /** Ends the login the token belongs to. Unknown or missing tokens are a no-op. */
  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) {
      return;
    }
    const record = await this.deps.refreshTokens.findByHash(this.deps.opaqueTokens.hash(rawToken));
    if (record) {
      await this.deps.refreshTokens.revokeFamily(record.familyId, this.deps.clock.now());
    }
  }

  async getSessionUser(userId: string): Promise<SessionUser> {
    const user = await this.deps.users.findById(userId);
    if (!user || !user.isActive) {
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }
    return toSessionUser(user);
  }

  /** Changing the password signs the user out everywhere. */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.deps.users.findById(userId);
    if (!user || !user.isActive) {
      throw Errors.unauthenticated(SESSION_EXPIRED);
    }
    if (!(await this.deps.passwords.verify(user.passwordHash, currentPassword))) {
      throw Errors.unauthenticated('The current password is incorrect.');
    }
    await this.deps.users.updatePasswordHash(user.id, await this.deps.passwords.hash(newPassword));
    await this.deps.refreshTokens.revokeAllForUser(user.id, this.deps.clock.now());
    this.deps.logger.info({ userId: user.id }, 'Password changed; all sessions revoked');
  }

  async createStaff(input: StaffCreateInput): Promise<StaffMember> {
    try {
      const user = await this.deps.users.create({
        email: input.email,
        fullName: input.fullName,
        role: input.role,
        passwordHash: await this.deps.passwords.hash(input.password),
      });
      return toStaffMember(user);
    } catch (error) {
      if (error instanceof UniqueConstraintError && error.fields.includes('email')) {
        throw Errors.conflict('A staff member with this e-mail already exists.', {
          field: 'email',
        });
      }
      throw error;
    }
  }

  async listStaff(): Promise<StaffMember[]> {
    return (await this.deps.users.list()).map(toStaffMember);
  }

  private async startFamily(user: UserRecord, now: Date): Promise<IssuedSession> {
    const refreshToken = this.deps.opaqueTokens.generate();
    const refreshTokenExpiresAt = new Date(now.getTime() + this.deps.config.refreshTokenTtlMs);
    await this.deps.refreshTokens.create({
      userId: user.id,
      familyId: this.deps.newId(),
      tokenHash: this.deps.opaqueTokens.hash(refreshToken),
      expiresAt: refreshTokenExpiresAt,
    });
    return { body: await this.accessTokenBody(user), refreshToken, refreshTokenExpiresAt };
  }

  private async accessTokenBody(user: UserRecord): Promise<AccessTokenResponse> {
    const { token, expiresIn } = await this.deps.accessTokens.sign({
      sub: user.id,
      role: user.role,
    });
    return { accessToken: token, tokenType: 'Bearer', expiresIn, user: toSessionUser(user) };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.deps.passwords.hash(this.deps.opaqueTokens.generate());
    return this.dummyHash;
  }
}
