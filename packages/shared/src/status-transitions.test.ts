import { describe, expect, it } from 'vitest';

import { FulfillmentType, OrderStatus, ReservationStatus } from './enums.js';
import {
  ACTIVE_RESERVATION_STATUSES,
  RESERVATION_STATUS_TRANSITIONS,
  canTransitionOrder,
  canTransitionReservation,
  getNextOrderStatuses,
  isReservationCancellableByGuest,
  isTerminalOrderStatus,
  isTerminalReservationStatus,
} from './status-transitions.js';

describe('reservation state machine', () => {
  it('follows the happy path', () => {
    expect(canTransitionReservation('PENDING', 'CONFIRMED')).toBe(true);
    expect(canTransitionReservation('CONFIRMED', 'SEATED')).toBe(true);
    expect(canTransitionReservation('SEATED', 'COMPLETED')).toBe(true);
  });

  it('blocks skipping steps and leaving terminal states', () => {
    expect(canTransitionReservation('PENDING', 'SEATED')).toBe(false);
    expect(canTransitionReservation('PENDING', 'NO_SHOW')).toBe(false);
    expect(canTransitionReservation('CANCELLED', 'CONFIRMED')).toBe(false);
    expect(canTransitionReservation('COMPLETED', 'CANCELLED')).toBe(false);
  });

  it('defines every status', () => {
    expect(Object.keys(RESERVATION_STATUS_TRANSITIONS).sort()).toEqual(
      Object.values(ReservationStatus).sort(),
    );
  });

  it('classifies terminal, active and guest-cancellable statuses', () => {
    expect(isTerminalReservationStatus('NO_SHOW')).toBe(true);
    expect(isTerminalReservationStatus('SEATED')).toBe(false);
    expect(ACTIVE_RESERVATION_STATUSES).toEqual(['PENDING', 'CONFIRMED', 'SEATED']);
    expect(isReservationCancellableByGuest('CONFIRMED')).toBe(true);
    expect(isReservationCancellableByGuest('SEATED')).toBe(false);
  });
});

describe('order state machine', () => {
  it('routes pickup orders straight from READY to COMPLETED', () => {
    expect(canTransitionOrder('READY', 'COMPLETED', FulfillmentType.PICKUP)).toBe(true);
    expect(canTransitionOrder('READY', 'OUT_FOR_DELIVERY', FulfillmentType.PICKUP)).toBe(false);
  });

  it('routes delivery orders through OUT_FOR_DELIVERY', () => {
    expect(canTransitionOrder('READY', 'COMPLETED', FulfillmentType.DELIVERY)).toBe(false);
    expect(canTransitionOrder('READY', 'OUT_FOR_DELIVERY', FulfillmentType.DELIVERY)).toBe(true);
    expect(canTransitionOrder('OUT_FOR_DELIVERY', 'COMPLETED', FulfillmentType.DELIVERY)).toBe(
      true,
    );
  });

  it('cannot cancel once the courier has left', () => {
    expect(canTransitionOrder('OUT_FOR_DELIVERY', 'CANCELLED', FulfillmentType.DELIVERY)).toBe(
      false,
    );
  });

  it('lists the next statuses for the admin UI', () => {
    expect(getNextOrderStatuses('PENDING', FulfillmentType.PICKUP)).toEqual([
      OrderStatus.CONFIRMED,
      OrderStatus.CANCELLED,
    ]);
    expect(getNextOrderStatuses('COMPLETED', FulfillmentType.DELIVERY)).toEqual([]);
  });

  it('classifies terminal statuses', () => {
    expect(isTerminalOrderStatus('COMPLETED')).toBe(true);
    expect(isTerminalOrderStatus('CANCELLED')).toBe(true);
    expect(isTerminalOrderStatus('READY')).toBe(false);
  });
});
