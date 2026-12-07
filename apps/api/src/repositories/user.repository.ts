import type {
  PrismaClient,
  RefreshToken as RefreshTokenRow,
  User as UserRow,
} from '@prisma/client';

import type {
  NewRefreshToken,
  RefreshTokenRecord,
  RefreshTokenRepository,
  UserRecord,
  UserRepository,
} from '../domain/types.js';
import { translatePrismaErrors } from './prisma-errors.js';

export function toUserRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    passwordHash: row.passwordHash,
    role: row.role,
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toRefreshTokenRecord(row: RefreshTokenRow): RefreshTokenRecord {
  return {
    id: row.id,
    userId: row.userId,
    familyId: row.familyId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    replacedById: row.replacedById,
    createdAt: row.createdAt,
  };
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    return row ? toUserRecord(row) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? toUserRecord(row) : null;
  }

  async list(): Promise<UserRecord[]> {
    const rows = await this.prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
    return rows.map(toUserRecord);
  }

  async create(data: Parameters<UserRepository['create']>[0]): Promise<UserRecord> {
    const row = await translatePrismaErrors(() =>
      this.prisma.user.create({ data: { ...data, email: data.email.toLowerCase() } }),
    );
    return toUserRecord(row);
  }

  async recordLogin(id: string, at: Date): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { lastLoginAt: at } });
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }
}

export class PrismaRefreshTokenRepository implements RefreshTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: NewRefreshToken): Promise<RefreshTokenRecord> {
    return toRefreshTokenRecord(await this.prisma.refreshToken.create({ data }));
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    return row ? toRefreshTokenRecord(row) : null;
  }

  rotate(currentId: string, next: NewRefreshToken, at: Date): Promise<RefreshTokenRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      // Conditional revoke: only one of several concurrent refreshes can win.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: currentId, revokedAt: null },
        data: { revokedAt: at },
      });
      if (count === 0) {
        return null;
      }
      const created = await tx.refreshToken.create({ data: next });
      await tx.refreshToken.update({
        where: { id: currentId },
        data: { replacedById: created.id },
      });
      return toRefreshTokenRecord(created);
    });
  }

  async revokeFamily(familyId: string, at: Date): Promise<number> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
    return count;
  }

  async revokeAllForUser(userId: string, at: Date): Promise<number> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
    return count;
  }
}
