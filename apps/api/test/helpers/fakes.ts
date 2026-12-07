import { randomUUID } from 'node:crypto';

import type { OrderListQuery, ReservationListQuery } from '@krokos/shared';

import {
  ForeignKeyError,
  UniqueConstraintError,
  type AccessTokenClaims,
  type AccessTokenIssuer,
  type Clock,
  type Logger,
  type MenuCategoryRecord,
  type MenuItemRecord,
  type MenuRepository,
  type NewOrder,
  type NewRefreshToken,
  type NewReservation,
  type OccupiedSeating,
  type OrderRecord,
  type OrderRepository,
  type OrderStatusPatch,
  type Page,
  type PasswordHasher,
  type RefreshTokenRecord,
  type RefreshTokenRepository,
  type ReservationBookingContext,
  type ReservationPatch,
  type ReservationRecord,
  type ReservationRepository,
  type UserRecord,
  type UserRepository,
} from '../../src/domain/types.js';
import type { RedisCommands } from '../../src/lib/redis-guard.js';

/* ------------------------------------------------------------- utilities */

export class FakeClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return new Date(this.current.getTime());
  }
  set(iso: string): void {
    this.current = new Date(iso);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export interface LogEntry {
  readonly level: 'debug' | 'info' | 'warn' | 'error';
  readonly msg: string | undefined;
  readonly obj: object;
}

export class MemoryLogger implements Logger {
  readonly entries: LogEntry[] = [];
  debug(obj: object, msg?: string): void {
    this.entries.push({ level: 'debug', obj, msg });
  }
  info(obj: object, msg?: string): void {
    this.entries.push({ level: 'info', obj, msg });
  }
  warn(obj: object, msg?: string): void {
    this.entries.push({ level: 'warn', obj, msg });
  }
  error(obj: object, msg?: string): void {
    this.entries.push({ level: 'error', obj, msg });
  }
  count(level: LogEntry['level']): number {
    return this.entries.filter((entry) => entry.level === level).length;
  }
}

/* ----------------------------------------------------------------- redis */

type FailureMode = 'none' | 'error' | 'hang';

/** In-memory Redis with switchable outages, sharing state between "instances". */
export class FakeRedis implements RedisCommands {
  status = 'ready';
  failure: FailureMode = 'none';
  calls = 0;

  constructor(
    private readonly clock: Clock,
    readonly data = new Map<string, { value: string; expiresAt: number | null }>(),
  ) {}

  /** A second client talking to the same server (another API instance). */
  connectAnother(): FakeRedis {
    return new FakeRedis(this.clock, this.data);
  }

  get(key: string): Promise<string | null> {
    return this.exec(() => this.read(key)?.value ?? null);
  }

  setWithTtl(key: string, value: string, ttlMs: number): Promise<void> {
    return this.exec(() => {
      this.data.set(key, { value, expiresAt: this.clock.now().getTime() + ttlMs });
    });
  }

  del(keys: readonly string[]): Promise<number> {
    return this.exec(() => keys.filter((key) => this.data.delete(key)).length);
  }

  decr(key: string): Promise<number> {
    return this.exec(() => {
      const entry = this.read(key);
      const next = Number(entry?.value ?? '0') - 1;
      this.data.set(key, { value: String(next), expiresAt: entry?.expiresAt ?? null });
      return next;
    });
  }

  /** Implements INCREMENT_SCRIPT's semantics: [hits, ttlMs]. */
  evalScript(_script: string, keys: readonly string[], args: readonly string[]): Promise<unknown> {
    return this.exec(() => {
      const key = keys[0] ?? '';
      const windowMs = Number(args[0]);
      const now = this.clock.now().getTime();
      const entry = this.read(key);
      const hits = Number(entry?.value ?? '0') + 1;
      const expiresAt = entry?.expiresAt ?? now + windowMs;
      this.data.set(key, { value: String(hits), expiresAt });
      return [hits, expiresAt - now];
    });
  }

  ping(): Promise<string> {
    return this.exec(() => 'PONG');
  }

  private read(key: string): { value: string; expiresAt: number | null } | undefined {
    const entry = this.data.get(key);
    if (
      entry?.expiresAt !== null &&
      entry !== undefined &&
      entry.expiresAt <= this.clock.now().getTime()
    ) {
      this.data.delete(key);
      return undefined;
    }
    return entry;
  }

  private exec<T>(operation: () => T): Promise<T> {
    this.calls += 1;
    if (this.failure === 'error') {
      return Promise.reject(new Error('ECONNRESET'));
    }
    if (this.failure === 'hang') {
      return new Promise<T>(() => undefined);
    }
    return Promise.resolve(operation());
  }
}

/* ------------------------------------------------------------------ menu */

export class InMemoryMenuRepository implements MenuRepository {
  readonly categories = new Map<string, MenuCategoryRecord>();
  readonly items = new Map<string, MenuItemRecord>();
  publishedMenuCalls = 0;

  addCategory(overrides: Partial<MenuCategoryRecord> = {}): MenuCategoryRecord {
    const now = new Date('2026-12-01T00:00:00Z');
    const category: MenuCategoryRecord = {
      id: randomUUID(),
      slug: `category-${this.categories.size + 1}`,
      name: { tr: 'Mezeler', en: 'Meze', el: 'Μεζέδες' },
      description: null,
      sortOrder: this.categories.size,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
    this.categories.set(category.id, category);
    return category;
  }

  addItem(categoryId: string, overrides: Partial<MenuItemRecord> = {}): MenuItemRecord {
    const now = new Date('2026-12-01T00:00:00Z');
    const item: MenuItemRecord = {
      id: randomUUID(),
      categoryId,
      slug: `item-${this.items.size + 1}`,
      name: { tr: 'Fava', en: 'Fava', el: 'Φάβα' },
      description: { tr: 'Açıklama', en: 'Description', el: 'Περιγραφή' },
      priceMinor: 38_000,
      allergens: [],
      dietaryTags: [],
      isSignature: false,
      isAvailable: true,
      sortOrder: this.items.size,
      imageUrl: null,
      portion: null,
      nutrition: null,
      ingredients: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
    this.items.set(item.id, item);
    return item;
  }

  listPublishedMenu() {
    this.publishedMenuCalls += 1;
    const categories = [...this.categories.values()]
      .filter((category) => category.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((category) => ({
        ...category,
        items: [...this.items.values()]
          .filter((item) => item.categoryId === category.id && item.archivedAt === null)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      }));
    return Promise.resolve(categories);
  }

  listCategories() {
    return Promise.resolve(
      [...this.categories.values()].map((category) => ({
        ...category,
        itemCount: [...this.items.values()].filter((item) => item.categoryId === category.id)
          .length,
      })),
    );
  }

  createCategory(input: Parameters<MenuRepository['createCategory']>[0]) {
    this.assertSlugFree(input.slug, this.categories);
    return Promise.resolve(this.addCategory(input));
  }

  updateCategory(id: string, patch: Parameters<MenuRepository['updateCategory']>[1]) {
    const current = this.categories.get(id);
    if (!current) {
      return Promise.resolve(null);
    }
    if (patch.slug !== undefined && patch.slug !== current.slug) {
      this.assertSlugFree(patch.slug, this.categories);
    }
    const next = { ...current, ...patch, updatedAt: new Date() };
    this.categories.set(id, next);
    return Promise.resolve(next);
  }

  listItems(filter: { categoryId?: string | undefined; includeArchived: boolean }) {
    return Promise.resolve(
      [...this.items.values()].filter(
        (item) =>
          (filter.categoryId === undefined || item.categoryId === filter.categoryId) &&
          (filter.includeArchived || item.archivedAt === null),
      ),
    );
  }

  findOrderableItems(ids: readonly string[]) {
    return Promise.resolve(
      ids
        .map((id) => this.items.get(id))
        .filter((item): item is MenuItemRecord => item !== undefined && item.archivedAt === null)
        .map((item) => ({
          ...item,
          categoryIsActive: this.categories.get(item.categoryId)?.isActive ?? false,
        })),
    );
  }

  createItem(input: Parameters<MenuRepository['createItem']>[0]) {
    if (!this.categories.has(input.categoryId)) {
      return Promise.reject(new ForeignKeyError('categoryId'));
    }
    this.assertSlugFree(input.slug, this.items);
    return Promise.resolve(this.addItem(input.categoryId, input));
  }

  updateItem(id: string, patch: Parameters<MenuRepository['updateItem']>[1]) {
    const current = this.items.get(id);
    if (!current) {
      return Promise.resolve(null);
    }
    if (patch.categoryId !== undefined && !this.categories.has(patch.categoryId)) {
      return Promise.reject(new ForeignKeyError('categoryId'));
    }
    if (patch.slug !== undefined && patch.slug !== current.slug) {
      this.assertSlugFree(patch.slug, this.items);
    }
    const next = { ...current, ...patch, updatedAt: new Date() };
    this.items.set(id, next);
    return Promise.resolve(next);
  }

  private assertSlugFree(slug: string, records: Map<string, { slug: string }>): void {
    if ([...records.values()].some((record) => record.slug === slug)) {
      throw new UniqueConstraintError(['slug']);
    }
  }
}

/* ---------------------------------------------------------- reservations */

export class InMemoryReservationRepository implements ReservationRepository {
  readonly rows = new Map<string, ReservationRecord>();
  /** Codes to hand back as "already taken" once, to exercise collision retries. */
  readonly takenCodes = new Set<string>();
  private lock: Promise<unknown> = Promise.resolve();

  withDateLock<T>(date: string, work: (ctx: ReservationBookingContext) => Promise<T>): Promise<T> {
    const context: ReservationBookingContext = {
      listActiveSeatings: (d) => this.listActiveSeatings(d),
      create: (data) => this.insert(data),
    };
    // Serialise like a PostgreSQL advisory lock would (all dates share one lock here).
    void date;
    const run = this.lock.then(() => work(context));
    this.lock = run.catch(() => undefined);
    return run;
  }

  listActiveSeatings(date: string): Promise<OccupiedSeating[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter(
          (row) => row.date === date && ['PENDING', 'CONFIRMED', 'SEATED'].includes(row.status),
        )
        .map(({ startMinute, partySize, seatingArea }) => ({
          startMinute,
          partySize,
          seatingArea,
        })),
    );
  }

  findById(id: string) {
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  findByCode(code: string) {
    return Promise.resolve([...this.rows.values()].find((row) => row.code === code) ?? null);
  }

  list(query: ReservationListQuery): Promise<Page<ReservationRecord>> {
    const all = [...this.rows.values()].filter(
      (row) => query.status === undefined || row.status === query.status,
    );
    const start = (query.page - 1) * query.pageSize;
    return Promise.resolve({ items: all.slice(start, start + query.pageSize), total: all.length });
  }

  update(id: string, expectedStatus: ReservationRecord['status'], patch: ReservationPatch) {
    const current = this.rows.get(id);
    if (!current || current.status !== expectedStatus) {
      return Promise.resolve(null);
    }
    const next: ReservationRecord = { ...current, ...patch, updatedAt: new Date() };
    this.rows.set(id, next);
    return Promise.resolve(next);
  }

  private insert(data: NewReservation): Promise<ReservationRecord> {
    if (
      this.takenCodes.delete(data.code) ||
      [...this.rows.values()].some((r) => r.code === data.code)
    ) {
      return Promise.reject(new UniqueConstraintError(['code']));
    }
    const now = new Date();
    const row: ReservationRecord = {
      ...data,
      id: randomUUID(),
      internalNote: null,
      cancellationReason: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(row.id, row);
    return Promise.resolve(row);
  }
}

/* ---------------------------------------------------------------- orders */

export class InMemoryOrderRepository implements OrderRepository {
  readonly rows = new Map<string, OrderRecord>();
  /** Simulates another request inserting the same idempotency key first. */
  raceWinner: OrderRecord | null = null;

  create(data: NewOrder): Promise<OrderRecord> {
    if (this.raceWinner) {
      this.rows.set(this.raceWinner.id, this.raceWinner);
      this.raceWinner = null;
      return Promise.reject(new UniqueConstraintError(['idempotencyKey']));
    }
    const rows = [...this.rows.values()];
    if (data.idempotencyKey && rows.some((row) => row.idempotencyKey === data.idempotencyKey)) {
      return Promise.reject(new UniqueConstraintError(['idempotencyKey']));
    }
    if (rows.some((row) => row.code === data.code)) {
      return Promise.reject(new UniqueConstraintError(['code']));
    }
    const now = new Date();
    const row: OrderRecord = {
      ...data,
      id: randomUUID(),
      status: 'PENDING',
      cancellationReason: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(row.id, row);
    return Promise.resolve(row);
  }

  findById(id: string) {
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  findByCode(code: string) {
    return Promise.resolve([...this.rows.values()].find((row) => row.code === code) ?? null);
  }

  findByIdempotencyKey(key: string) {
    return Promise.resolve(
      [...this.rows.values()].find((row) => row.idempotencyKey === key) ?? null,
    );
  }

  list(query: OrderListQuery): Promise<Page<OrderRecord>> {
    const all = [...this.rows.values()];
    const start = (query.page - 1) * query.pageSize;
    return Promise.resolve({ items: all.slice(start, start + query.pageSize), total: all.length });
  }

  updateStatus(id: string, expectedStatus: OrderRecord['status'], patch: OrderStatusPatch) {
    const current = this.rows.get(id);
    if (!current || current.status !== expectedStatus) {
      return Promise.resolve(null);
    }
    const next: OrderRecord = { ...current, ...patch, updatedAt: new Date() };
    this.rows.set(id, next);
    return Promise.resolve(next);
  }
}

/* ------------------------------------------------------------ staff/auth */

export class InMemoryUserRepository implements UserRepository {
  readonly rows = new Map<string, UserRecord>();

  add(overrides: Partial<UserRecord> = {}): UserRecord {
    const now = new Date('2026-12-01T00:00:00Z');
    const user: UserRecord = {
      id: randomUUID(),
      email: 'chef@krokos.com.tr',
      fullName: 'Eleni Karras',
      passwordHash: 'hashed:safran-ve-zeytin-2026',
      role: 'ADMIN',
      isActive: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
    this.rows.set(user.id, user);
    return user;
  }

  findByEmail(email: string) {
    return Promise.resolve([...this.rows.values()].find((user) => user.email === email) ?? null);
  }

  findById(id: string) {
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  list() {
    return Promise.resolve([...this.rows.values()]);
  }

  create(data: Parameters<UserRepository['create']>[0]) {
    if ([...this.rows.values()].some((user) => user.email === data.email)) {
      return Promise.reject(new UniqueConstraintError(['email']));
    }
    return Promise.resolve(this.add(data));
  }

  recordLogin(id: string, at: Date) {
    const user = this.rows.get(id);
    if (user) {
      this.rows.set(id, { ...user, lastLoginAt: at });
    }
    return Promise.resolve();
  }

  updatePasswordHash(id: string, passwordHash: string) {
    const user = this.rows.get(id);
    if (user) {
      this.rows.set(id, { ...user, passwordHash });
    }
    return Promise.resolve();
  }
}

export class InMemoryRefreshTokenRepository implements RefreshTokenRepository {
  readonly rows = new Map<string, RefreshTokenRecord>();

  create(data: NewRefreshToken) {
    const row: RefreshTokenRecord = {
      ...data,
      id: randomUUID(),
      revokedAt: null,
      replacedById: null,
      createdAt: new Date(),
    };
    this.rows.set(row.id, row);
    return Promise.resolve(row);
  }

  findByHash(tokenHash: string) {
    return Promise.resolve(
      [...this.rows.values()].find((row) => row.tokenHash === tokenHash) ?? null,
    );
  }

  async rotate(currentId: string, next: NewRefreshToken, at: Date) {
    const current = this.rows.get(currentId);
    if (!current || current.revokedAt) {
      return null;
    }
    const created = await this.create(next);
    this.rows.set(currentId, { ...current, revokedAt: at, replacedById: created.id });
    return created;
  }

  revokeFamily(familyId: string, at: Date) {
    let count = 0;
    for (const row of this.rows.values()) {
      if (row.familyId === familyId && !row.revokedAt) {
        this.rows.set(row.id, { ...row, revokedAt: at });
        count += 1;
      }
    }
    return Promise.resolve(count);
  }

  revokeAllForUser(userId: string, at: Date) {
    let count = 0;
    for (const row of this.rows.values()) {
      if (row.userId === userId && !row.revokedAt) {
        this.rows.set(row.id, { ...row, revokedAt: at });
        count += 1;
      }
    }
    return Promise.resolve(count);
  }

  activeCount(): number {
    return [...this.rows.values()].filter((row) => !row.revokedAt).length;
  }
}

/** Deterministic, obviously-fake hashing: the real Argon2id adapter is covered by integration tests. */
export const fakePasswordHasher: PasswordHasher = {
  hash: (plain) => Promise.resolve(`hashed:${plain}`),
  verify: (hash, plain) => Promise.resolve(hash === `hashed:${plain}`),
};

export const fakeAccessTokens: AccessTokenIssuer = {
  sign: (claims) =>
    Promise.resolve({ token: `access:${claims.sub}:${claims.role}`, expiresIn: 900 }),
  verify: (token): Promise<AccessTokenClaims | null> => {
    const [kind, sub, role] = token.split(':');
    if (kind !== 'access' || !sub || (role !== 'ADMIN' && role !== 'STAFF')) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ sub, role });
  },
};
