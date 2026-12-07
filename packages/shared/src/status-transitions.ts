import type { FulfillmentType } from './enums.js';
import { OrderStatus, ReservationStatus } from './enums.js';

/**
 * Status changes are a finite-state machine. The API rejects any update that is
 * not listed here; the admin panel uses the same tables to show only the
 * buttons that make sense for the current status.
 */

export const RESERVATION_STATUS_TRANSITIONS: Readonly<
  Record<ReservationStatus, readonly ReservationStatus[]>
> = Object.freeze({
  PENDING: [ReservationStatus.CONFIRMED, ReservationStatus.CANCELLED],
  CONFIRMED: [ReservationStatus.SEATED, ReservationStatus.CANCELLED, ReservationStatus.NO_SHOW],
  SEATED: [ReservationStatus.COMPLETED],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
});

export function getNextReservationStatuses(from: ReservationStatus): readonly ReservationStatus[] {
  return RESERVATION_STATUS_TRANSITIONS[from];
}

export function canTransitionReservation(from: ReservationStatus, to: ReservationStatus): boolean {
  return RESERVATION_STATUS_TRANSITIONS[from].includes(to);
}

export function isTerminalReservationStatus(status: ReservationStatus): boolean {
  return RESERVATION_STATUS_TRANSITIONS[status].length === 0;
}

/** Statuses during which a reservation occupies capacity. */
export const ACTIVE_RESERVATION_STATUSES: readonly ReservationStatus[] = Object.freeze([
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
  ReservationStatus.SEATED,
]);

/** Guests may cancel their own booking only before it is honoured. */
export function isReservationCancellableByGuest(status: ReservationStatus): boolean {
  return status === ReservationStatus.PENDING || status === ReservationStatus.CONFIRMED;
}

const ORDER_STATUS_TRANSITIONS: Readonly<
  Record<FulfillmentType, Readonly<Record<OrderStatus, readonly OrderStatus[]>>>
> = Object.freeze({
  PICKUP: {
    PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
    CONFIRMED: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
    PREPARING: [OrderStatus.READY, OrderStatus.CANCELLED],
    READY: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
    OUT_FOR_DELIVERY: [],
    COMPLETED: [],
    CANCELLED: [],
  },
  DELIVERY: {
    PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
    CONFIRMED: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
    PREPARING: [OrderStatus.READY, OrderStatus.CANCELLED],
    READY: [OrderStatus.OUT_FOR_DELIVERY, OrderStatus.CANCELLED],
    OUT_FOR_DELIVERY: [OrderStatus.COMPLETED],
    COMPLETED: [],
    CANCELLED: [],
  },
});

export function getNextOrderStatuses(
  from: OrderStatus,
  fulfillmentType: FulfillmentType,
): readonly OrderStatus[] {
  return ORDER_STATUS_TRANSITIONS[fulfillmentType][from];
}

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
  fulfillmentType: FulfillmentType,
): boolean {
  return ORDER_STATUS_TRANSITIONS[fulfillmentType][from].includes(to);
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === OrderStatus.COMPLETED || status === OrderStatus.CANCELLED;
}
