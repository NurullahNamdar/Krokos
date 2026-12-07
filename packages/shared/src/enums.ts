import * as z from 'zod';

/**
 * Enum pattern used throughout KROKOS:
 *   - a frozen `as const` object (runtime values, erasable — no TS `enum` emit),
 *   - a same-named string-literal union type,
 *   - a Zod schema built from the object.
 *
 * Values are UPPER_SNAKE so they line up 1:1 with the Prisma enums in the API,
 * which means Prisma's generated types are assignable to these without mapping.
 */

/* ------------------------------------------------------------------ Locale */

/** Supported UI and content languages. Values double as i18next language codes. */
export const Locale = {
  TR: 'tr',
  EN: 'en',
  EL: 'el',
} as const;
export type Locale = (typeof Locale)[keyof typeof Locale];
export const localeSchema = z.enum(Locale);
export const LOCALES: readonly Locale[] = Object.freeze(Object.values(Locale));
export const DEFAULT_LOCALE: Locale = Locale.TR;

/* ------------------------------------------------------------- OrderStatus */

export const OrderStatus = {
  /** Received, waiting for staff to accept. */
  PENDING: 'PENDING',
  /** Accepted by staff. */
  CONFIRMED: 'CONFIRMED',
  /** Kitchen is working on it. */
  PREPARING: 'PREPARING',
  /** Packed and ready (counter pickup, or waiting for the courier). */
  READY: 'READY',
  /** Courier is on the way (delivery orders only). */
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  /** Handed over to the guest. Terminal. */
  COMPLETED: 'COMPLETED',
  /** Cancelled by staff or guest. Terminal. */
  CANCELLED: 'CANCELLED',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];
export const orderStatusSchema = z.enum(OrderStatus);

/* ------------------------------------------------------- ReservationStatus */

export const ReservationStatus = {
  /** Requested by the guest, not yet confirmed by the restaurant. */
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  /** Guest has arrived and is at the table. */
  SEATED: 'SEATED',
  /** Visit finished. Terminal. */
  COMPLETED: 'COMPLETED',
  /** Cancelled by guest or restaurant. Terminal. */
  CANCELLED: 'CANCELLED',
  /** Confirmed guest did not show up. Terminal. */
  NO_SHOW: 'NO_SHOW',
} as const;
export type ReservationStatus = (typeof ReservationStatus)[keyof typeof ReservationStatus];
export const reservationStatusSchema = z.enum(ReservationStatus);

/* --------------------------------------------------------- FulfillmentType */

export const FulfillmentType = {
  /** Guest collects the order at the restaurant (gel-al). */
  PICKUP: 'PICKUP',
  /** Restaurant courier delivers to the guest's address. */
  DELIVERY: 'DELIVERY',
} as const;
export type FulfillmentType = (typeof FulfillmentType)[keyof typeof FulfillmentType];
export const fulfillmentTypeSchema = z.enum(FulfillmentType);

/* ------------------------------------------------------------- SeatingArea */

export const SeatingArea = {
  /** Main dining room. */
  INDOOR: 'INDOOR',
  /** Open-air terrace (seasonal / weather dependent). */
  TERRACE: 'TERRACE',
  /** Counter seats facing the open kitchen and bar. */
  BAR: 'BAR',
} as const;
export type SeatingArea = (typeof SeatingArea)[keyof typeof SeatingArea];
export const seatingAreaSchema = z.enum(SeatingArea);

/* ---------------------------------------------------------------- UserRole */

export const UserRole = {
  /** Full access, including menu and staff management. */
  ADMIN: 'ADMIN',
  /** Day-to-day operations: reservations and orders. */
  STAFF: 'STAFF',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];
export const userRoleSchema = z.enum(UserRole);

/* ---------------------------------------------------------------- Allergen */

/**
 * The 14 allergens that must be declared under EU Regulation 1169/2011 and the
 * Turkish Food Codex labelling regulation (Türk Gıda Kodeksi Etiketleme Yönetmeliği).
 */
export const Allergen = {
  GLUTEN: 'GLUTEN',
  CRUSTACEANS: 'CRUSTACEANS',
  EGGS: 'EGGS',
  FISH: 'FISH',
  PEANUTS: 'PEANUTS',
  SOYBEANS: 'SOYBEANS',
  MILK: 'MILK',
  TREE_NUTS: 'TREE_NUTS',
  CELERY: 'CELERY',
  MUSTARD: 'MUSTARD',
  SESAME: 'SESAME',
  SULPHITES: 'SULPHITES',
  LUPIN: 'LUPIN',
  MOLLUSCS: 'MOLLUSCS',
} as const;
export type Allergen = (typeof Allergen)[keyof typeof Allergen];
export const allergenSchema = z.enum(Allergen);

/* -------------------------------------------------------------- DietaryTag */

export const DietaryTag = {
  VEGETARIAN: 'VEGETARIAN',
  VEGAN: 'VEGAN',
  GLUTEN_FREE: 'GLUTEN_FREE',
  SPICY: 'SPICY',
} as const;
export type DietaryTag = (typeof DietaryTag)[keyof typeof DietaryTag];
export const dietaryTagSchema = z.enum(DietaryTag);

/* ------------------------------------------------------------- PortionUnit */

/** Unit a portion is measured in: grams for food, millilitres for drinks. */
export const PortionUnit = {
  G: 'G',
  ML: 'ML',
} as const;
export type PortionUnit = (typeof PortionUnit)[keyof typeof PortionUnit];
export const portionUnitSchema = z.enum(PortionUnit);
