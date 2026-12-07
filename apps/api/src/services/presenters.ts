import {
  CURRENCY,
  formatTimeOfDay,
  resolveLocalized,
  type Locale,
  type MenuCategory,
  type MenuCategoryAdmin,
  type MenuItem,
  type MenuItemAdmin,
  type Order,
  type OrderAdmin,
  type PricedOrderLine,
  type Reservation,
  type ReservationAdmin,
  type SessionUser,
  type StaffMember,
} from '@krokos/shared';

import type {
  MenuCategoryRecord,
  MenuCategoryWithItems,
  MenuItemRecord,
  OrderRecord,
  ReservationRecord,
  UserRecord,
} from '../domain/types.js';

/*
 * Domain records → wire DTOs (the shapes defined in @krokos/shared).
 * Public presenters deliberately omit staff-only fields such as guest e-mail,
 * phone and internal notes.
 */

const iso = (date: Date): string => date.toISOString();
const isoOrNull = (date: Date | null): string | null => (date ? date.toISOString() : null);

/* ------------------------------------------------------------------ menu */

export function toPublicMenuItem(item: MenuItemRecord, locale: Locale): MenuItem {
  return {
    id: item.id,
    slug: item.slug,
    categoryId: item.categoryId,
    name: resolveLocalized(item.name, locale),
    description: resolveLocalized(item.description, locale),
    priceMinor: item.priceMinor,
    currency: CURRENCY,
    allergens: [...item.allergens],
    dietaryTags: [...item.dietaryTags],
    isSignature: item.isSignature,
    isAvailable: item.isAvailable,
    imageUrl: item.imageUrl,
    portion: item.portion ? { ...item.portion } : null,
    nutrition: item.nutrition ? { ...item.nutrition } : null,
    ingredients: item.ingredients ? resolveLocalized(item.ingredients, locale) : null,
  };
}

export function toPublicMenuCategory(
  category: MenuCategoryWithItems,
  locale: Locale,
): MenuCategory {
  return {
    id: category.id,
    slug: category.slug,
    name: resolveLocalized(category.name, locale),
    description: category.description ? resolveLocalized(category.description, locale) : null,
    items: category.items.map((item) => toPublicMenuItem(item, locale)),
  };
}

export function toMenuCategoryAdmin(
  category: MenuCategoryRecord & { readonly itemCount: number },
): MenuCategoryAdmin {
  return {
    id: category.id,
    slug: category.slug,
    name: { ...category.name },
    description: category.description ? { ...category.description } : null,
    sortOrder: category.sortOrder,
    isActive: category.isActive,
    itemCount: category.itemCount,
    createdAt: iso(category.createdAt),
    updatedAt: iso(category.updatedAt),
  };
}

export function toMenuItemAdmin(item: MenuItemRecord): MenuItemAdmin {
  return {
    id: item.id,
    categoryId: item.categoryId,
    slug: item.slug,
    name: { ...item.name },
    description: { ...item.description },
    priceMinor: item.priceMinor,
    currency: CURRENCY,
    allergens: [...item.allergens],
    dietaryTags: [...item.dietaryTags],
    isSignature: item.isSignature,
    isAvailable: item.isAvailable,
    sortOrder: item.sortOrder,
    imageUrl: item.imageUrl,
    portion: item.portion ? { ...item.portion } : null,
    nutrition: item.nutrition ? { ...item.nutrition } : null,
    ingredients: item.ingredients ? { ...item.ingredients } : null,
    archivedAt: isoOrNull(item.archivedAt),
    createdAt: iso(item.createdAt),
    updatedAt: iso(item.updatedAt),
  };
}

/* ---------------------------------------------------------- reservations */

export function toPublicReservation(reservation: ReservationRecord): Reservation {
  return {
    id: reservation.id,
    code: reservation.code,
    status: reservation.status,
    date: reservation.date,
    time: formatTimeOfDay(reservation.startMinute),
    partySize: reservation.partySize,
    seatingArea: reservation.seatingArea,
    guestName: reservation.guestName,
    specialRequests: reservation.specialRequests,
    createdAt: iso(reservation.createdAt),
  };
}

export function toReservationAdmin(reservation: ReservationRecord): ReservationAdmin {
  return {
    ...toPublicReservation(reservation),
    guestEmail: reservation.guestEmail,
    guestPhone: reservation.guestPhone,
    seatingPreference: reservation.seatingPreference,
    locale: reservation.locale,
    marketingOptIn: reservation.marketingOptIn,
    internalNote: reservation.internalNote,
    cancellationReason: reservation.cancellationReason,
    updatedAt: iso(reservation.updatedAt),
  };
}

/* ---------------------------------------------------------------- orders */

export function toPricedOrderLines(order: OrderRecord): PricedOrderLine[] {
  return [...order.items]
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      menuItemId: item.menuItemId,
      name: item.nameSnapshot,
      unitPriceMinor: item.unitPriceMinor,
      quantity: item.quantity,
      lineTotalMinor: item.lineTotalMinor,
      note: item.note,
    }));
}

export function toPublicOrder(order: OrderRecord): Order {
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    fulfillmentType: order.fulfillmentType,
    items: toPricedOrderLines(order),
    currency: order.currency,
    subtotalMinor: order.subtotalMinor,
    deliveryFeeMinor: order.deliveryFeeMinor,
    totalMinor: order.totalMinor,
    customerName: order.customerName,
    deliveryAddress: order.deliveryAddress ? { ...order.deliveryAddress } : null,
    notes: order.notes,
    createdAt: iso(order.createdAt),
    updatedAt: iso(order.updatedAt),
  };
}

export function toOrderAdmin(order: OrderRecord): OrderAdmin {
  return {
    ...toPublicOrder(order),
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    locale: order.locale,
    marketingOptIn: order.marketingOptIn,
    cancellationReason: order.cancellationReason,
  };
}

/* ----------------------------------------------------------------- staff */

export function toSessionUser(user: UserRecord): SessionUser {
  return { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
}

export function toStaffMember(user: UserRecord): StaffMember {
  return {
    ...toSessionUser(user),
    isActive: user.isActive,
    lastLoginAt: isoOrNull(user.lastLoginAt),
    createdAt: iso(user.createdAt),
  };
}
