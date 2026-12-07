import { randomUUID } from 'node:crypto';

import { userRoleSchema } from '@krokos/shared';
import { SignJWT, jwtVerify } from 'jose';
import * as z from 'zod';

import type { AccessTokenClaims, AccessTokenIssuer, Clock } from '../domain/types.js';

const ISSUER = 'krokos-api';
const AUDIENCE = 'krokos-staff';
const ALGORITHM = 'HS256';

const claimsSchema = z.object({
  sub: z.uuid(),
  role: userRoleSchema,
});

/**
 * Short-lived HS256 access tokens. Only `sub` and `role` are inside — no
 * personal data — because a JWT payload is readable by anyone who holds it.
 * Issuer, audience, algorithm and expiry are all enforced on verification.
 */
export class JoseAccessTokenIssuer implements AccessTokenIssuer {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly ttlSeconds: number,
    private readonly clock: Clock,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async sign(claims: AccessTokenClaims): Promise<{ token: string; expiresIn: number }> {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    const token = await new SignJWT({ role: claims.role })
      .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + this.ttlSeconds)
      .setJti(randomUUID())
      .sign(this.key);
    return { token, expiresIn: this.ttlSeconds };
  }

  async verify(token: string): Promise<AccessTokenClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: [ALGORITHM],
        currentDate: this.clock.now(),
      });
      const claims = claimsSchema.safeParse(payload);
      return claims.success ? claims.data : null;
    } catch {
      return null;
    }
  }
}
