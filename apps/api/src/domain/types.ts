import type {
  Allergen,
  DietaryTag,
  FulfillmentType,
  Locale,
  LocalizedText,
  MenuCategoryCreate,
  MenuCategoryUpdate,
  MenuItemCreate,
  MenuItemUpdate,
  Nutrition,
  OrderListQuery,
  OrderStatus,
  Portion,
  ReservationListQuery,
  ReservationStatus,
  SeatingArea,
  UserRole,
} from '@krokos/shared';

/*
 * Domain records and repository contracts.
 *
 * Services depend only on these interfaces, never on Prisma or Express. The
 * Prisma repositories implement them, and the unit tests swap in in-memory
 * fakes — which is what lets the business rules be tested without a database.
 */

/* ------------------------------------------------------------- utilities */

export interface Clock {
  now(): Date;
}

/** The subset of a Pino logger the services use. */
export interface Logger {
  debug(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
}

export interface Page<T> {
  readonly items: T[];
  readonly total: number;
}

/** Thrown by repositories when a unique index rejects a write. */
export class UniqueConstraintError extends Error {
  constructor(readonly fields: readonly string[]) {
    super(`Unique constraint violated on: ${fields.join(', ')}`);
    this.name = 'UniqueConstraintError';
  }
}

/** Thrown by repositories when a foreign key does not resolve. */
export class ForeignKeyError extends Error {
  constructor(readonly field: string) {
    super(`Foreign key constraint violated on: ${field}`);
    this.name = 'ForeignKeyError';
  }
}

/* ------------------------------------------------------------------ menu */

export interface MenuCategoryRecord {
  readonly id: string;
  readonly slug: string;
  readonly name: LocalizedText;
  readonly description: LocalizedText | null;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface MenuItemRecord {
  readonly id: string;
  readonly categoryId: string;
  readonly slug: string;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  readonly priceMinor: number;
  readonly allergens: readonly Allergen[];
  readonly dietaryTags: readonly DietaryTag[];
  readonly isSignature: boolean;
  readonly isAvailable: boolean;
  readonly sortOrder: number;
  readonly imageUrl: string | null;
  readonly portion: Portion | null;
  readonly nutrition: Nutrition | null;
  readonly ingredients: LocalizedText | null;
  readonly archivedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface MenuCategoryWithItems extends MenuCategoryRecord {
  readonly items: readonly MenuItemRecord[];
}

export interface OrderableMenuItem extends MenuItemRecord {
  readonly categoryIsActive: boolean;
}

export interface MenuRepository {
  /** Active categories with their non-archived dishes, both in display order. */
  listPublishedMenu(): Promise<MenuCategoryWithItems[]>;
  listCategories(): Promise<(MenuCategoryRecord & { readonly itemCount: number })[]>;
  createCategory(input: MenuCategoryCreate): Promise<MenuCategoryRecord>;
  /** `null` when no category has this id. */
  updateCategory(id: string, patch: MenuCategoryUpdate): Promise<MenuCategoryRecord | null>;
  listItems(filter: {
    readonly categoryId?: string | undefined;
    readonly includeArchived: boolean;
  }): Promise<MenuItemRecord[]>;
  /** Looks up dishes for pricing; archived dishes are not returned. */
  findOrderableItems(ids: readonly string[]): Promise<OrderableMenuItem[]>;
  createItem(input: MenuItemCreate): Promise<MenuItemRecord>;
  updateItem(
    id: string,
    patch: MenuItemUpdate & { readonly archivedAt?: Date | null },
  ): Promise<MenuItemRecord | null>;
}

/* ---------------------------------------------------------- reservations */

export interface ReservationRecord {
  readonly id: string;
  readonly code: string;
  readonly status: ReservationStatus;
  /** "YYYY-MM-DD", restaurant-local. */
  readonly date: string;
  readonly startMinute: number;
  readonly partySize: number;
  readonly seatingPreference: SeatingArea | null;
  readonly seatingArea: SeatingArea | null;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly guestPhone: string;
  readonly specialRequests: string | null;
  readonly locale: Locale;
  readonly marketingOptIn: boolean;
  readonly privacyNoticeAcceptedAt: Date;
  readonly internalNote: string | null;
  readonly cancellationReason: string | null;
  readonly cancelledAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type NewReservation = Omit<
  ReservationRecord,
  'id' | 'createdAt' | 'updatedAt' | 'internalNote' | 'cancellationReason' | 'cancelledAt'
>;

/** Seat occupancy needed for capacity checks. */
export interface OccupiedSeating {
  readonly startMinute: number;
  readonly partySize: number;
  readonly seatingArea: SeatingArea | null;
}

/** Operations available inside the per-date booking lock. */
export interface ReservationBookingContext {
  listActiveSeatings(date: string): Promise<OccupiedSeating[]>;
  create(data: NewReservation): Promise<ReservationRecord>;
}

export interface ReservationPatch {
  readonly status?: ReservationStatus;
  readonly seatingArea?: SeatingArea | null;
  readonly internalNote?: string | null;
  readonly cancellationReason?: string | null;
  readonly cancelledAt?: Date | null;
}

export interface ReservationRepository {
  /**
   * Runs `work` in a transaction that holds an exclusive lock for `date`, so two
   * guests can never both take the last table of an evening.
   */
  withDateLock<T>(date: string, work: (ctx: ReservationBookingContext) => Promise<T>): Promise<T>;
  listActiveSeatings(date: string): Promise<OccupiedSeating[]>;
  findById(id: string): Promise<ReservationRecord | null>;
  findByCode(code: string): Promise<ReservationRecord | null>;
  list(query: ReservationListQuery): Promise<Page<ReservationRecord>>;
  /**
   * Applies `patch` only if the row is still in `expectedStatus` (optimistic
   * concurrency). Returns `null` when another request changed it first.
   */
  update(
    id: string,
    expectedStatus: ReservationStatus,
    patch: ReservationPatch,
  ): Promise<ReservationRecord | null>;
}

/* ---------------------------------------------------------------- orders */

export interface DeliveryAddressRecord {
  readonly line1: string;
  readonly line2: string | null;
  readonly district: string;
  readonly city: string;
  readonly postalCode: string | null;
  readonly directions: string | null;
}

export interface OrderItemRecord {
  readonly menuItemId: string;
  readonly position: number;
  readonly nameSnapshot: string;
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly lineTotalMinor: number;
  readonly note: string | null;
}

export interface OrderRecord {
  readonly id: string;
  readonly code: string;
  readonly status: OrderStatus;
  readonly fulfillmentType: FulfillmentType;
  readonly customerName: string;
  readonly customerEmail: string;
  readonly customerPhone: string;
  readonly deliveryAddress: DeliveryAddressRecord | null;
  readonly notes: string | null;
  readonly locale: Locale;
  readonly marketingOptIn: boolean;
  readonly privacyNoticeAcceptedAt: Date;
  readonly currency: 'TRY';
  readonly subtotalMinor: number;
  readonly deliveryFeeMinor: number;
  readonly totalMinor: number;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
  readonly cancellationReason: string | null;
  readonly cancelledAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly items: readonly OrderItemRecord[];
}

export type NewOrder = Omit<
  OrderRecord,
  'id' | 'status' | 'createdAt' | 'updatedAt' | 'cancellationReason' | 'cancelledAt'
>;

export interface OrderStatusPatch {
  readonly status: OrderStatus;
  readonly cancellationReason?: string | null;
  readonly cancelledAt?: Date | null;
}

export interface OrderRepository {
  /** Inserts the order and its lines atomically. */
  create(data: NewOrder): Promise<OrderRecord>;
  findById(id: string): Promise<OrderRecord | null>;
  findByCode(code: string): Promise<OrderRecord | null>;
  findByIdempotencyKey(key: string): Promise<OrderRecord | null>;
  list(query: OrderListQuery): Promise<Page<OrderRecord>>;
  /** Optimistic: `null` when the order is no longer in `expectedStatus`. */
  updateStatus(
    id: string,
    expectedStatus: OrderStatus,
    patch: OrderStatusPatch,
  ): Promise<OrderRecord | null>;
}

/* ------------------------------------------------------------ staff/auth */

export interface UserRecord {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly passwordHash: string;
  readonly role: UserRole;
  readonly isActive: boolean;
  readonly lastLoginAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  list(): Promise<UserRecord[]>;
  create(data: {
    readonly email: string;
    readonly fullName: string;
    readonly passwordHash: string;
    readonly role: UserRole;
  }): Promise<UserRecord>;
  recordLogin(id: string, at: Date): Promise<void>;
  updatePasswordHash(id: string, passwordHash: string): Promise<void>;
}

export interface RefreshTokenRecord {
  readonly id: string;
  readonly userId: string;
  readonly familyId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly replacedById: string | null;
  readonly createdAt: Date;
}

export interface NewRefreshToken {
  readonly userId: string;
  readonly familyId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
}

export interface RefreshTokenRepository {
  create(data: NewRefreshToken): Promise<RefreshTokenRecord>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  /**
   * Atomically revokes `currentId` and inserts its successor. Returns `null` if
   * `currentId` was already revoked (a concurrent refresh won the race).
   */
  rotate(currentId: string, next: NewRefreshToken, at: Date): Promise<RefreshTokenRecord | null>;
  revokeFamily(familyId: string, at: Date): Promise<number>;
  revokeAllForUser(userId: string, at: Date): Promise<number>;
}

/* ---------------------------------------------------------- auth helpers */

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<boolean>;
}

export interface AccessTokenClaims {
  readonly sub: string;
  readonly role: UserRole;
}

export interface AccessTokenIssuer {
  /** Signs a token; `expiresIn` is in seconds. */
  sign(claims: AccessTokenClaims): Promise<{ token: string; expiresIn: number }>;
  /** Resolves to the claims, or `null` for any invalid/expired token. */
  verify(token: string): Promise<AccessTokenClaims | null>;
}
