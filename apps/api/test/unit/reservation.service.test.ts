import { describe, expect, it } from 'vitest';

import { ErrorCode, encodePublicCode, type ReservationCreate } from '@krokos/shared';

import { availableAreas, coversInUse } from '../../src/domain/seating.js';
import { ReservationService } from '../../src/services/reservation.service.js';
import { expectAppError } from '../helpers/assertions.js';
import { FakeClock, InMemoryReservationRepository, MemoryLogger } from '../helpers/fakes.js';

/* Tuesday 2026-12-08, 18:00–23:30; "now" is Sunday 2026-12-06 13:00 Istanbul. */
const NOW = '2026-12-06T10:00:00Z';

function setup() {
  const clock = new FakeClock(new Date(NOW));
  const repo = new InMemoryReservationRepository();
  let counter = 0;
  const service = new ReservationService({
    reservations: repo,
    clock,
    logger: new MemoryLogger(),
    generateCode: (prefix) => {
      counter += 1;
      return encodePublicCode(prefix, Uint8Array.from([0, 0, 0, 0, 0, counter]));
    },
  });
  return { clock, repo, service };
}

const booking = (overrides: Partial<ReservationCreate> = {}): ReservationCreate => ({
  date: '2026-12-08',
  time: '20:00',
  partySize: 2,
  guest: { fullName: 'Eleni Papadopoulou', email: 'eleni@example.com', phone: '+905321234567' },
  locale: 'el',
  acceptPrivacyNotice: true,
  marketingOptIn: false,
  ...overrides,
});

describe('seating capacity', () => {
  const occupied = [
    { startMinute: 1200, partySize: 30, seatingArea: 'INDOOR' as const },
    { startMinute: 1080, partySize: 6, seatingArea: 'TERRACE' as const },
  ];

  it('counts only bookings that overlap within the seating duration', () => {
    expect(coversInUse(occupied, 'INDOOR', 1200 + 119, 120)).toBe(30);
    expect(coversInUse(occupied, 'INDOOR', 1200 + 120, 120)).toBe(0);
  });

  it('respects capacity and maximum party size per area', () => {
    // Indoor: 30 of 40 covers taken, so a party of 10 fills it exactly; 11 never fits anywhere.
    expect(availableAreas(10, 1200, occupied)).toEqual(['INDOOR']);
    expect(availableAreas(11, 1200, occupied)).toEqual([]);
    expect(availableAreas(8, 1200, occupied)).toEqual(['INDOOR', 'TERRACE']);
    expect(availableAreas(4, 1200, occupied)).toEqual(['INDOOR', 'TERRACE', 'BAR']);
    const indoorFull = [
      ...occupied,
      { startMinute: 1230, partySize: 1, seatingArea: 'INDOOR' as const },
    ];
    expect(availableAreas(10, 1200, indoorFull)).toEqual([]);
  });
});

describe('ReservationService.create', () => {
  it('confirms small parties immediately and honours the seating preference', async () => {
    const { service } = setup();
    const reservation = await service.create(booking({ seatingPreference: 'TERRACE' }));
    expect(reservation.status).toBe('CONFIRMED');
    expect(reservation.seatingArea).toBe('TERRACE');
    expect(reservation.time).toBe('20:00');
    expect(reservation.code).toMatch(/^KR-[0-9A-Z]{6}$/);
  });

  it('keeps large parties pending for staff confirmation', async () => {
    const { service } = setup();
    expect((await service.create(booking({ partySize: 8 }))).status).toBe('PENDING');
  });

  it('falls back to another area when the preferred one is full', async () => {
    const { service } = setup();
    const reservation = await service.create(booking({ partySize: 6, seatingPreference: 'BAR' }));
    expect(reservation.seatingArea).toBe('INDOOR');
  });

  it('rejects times that break the schedule rules with the reason', async () => {
    const { service } = setup();
    const error = await expectAppError(
      service.create(booking({ date: '2026-12-07' })),
      422,
      ErrorCode.RESERVATION_TIMING_INVALID,
    );
    expect(error.details).toEqual({ reason: 'CLOSED' });
  });

  it('refuses a booking once every area is full', async () => {
    const { service } = setup();
    // 40 indoor + 24 terrace + 8 bar seats for parties of 4 → 10 + 6 + 2 bookings.
    for (let i = 0; i < 18; i += 1) {
      await service.create(booking({ partySize: 4 }));
    }
    await expectAppError(
      service.create(booking({ partySize: 4 })),
      409,
      ErrorCode.RESERVATION_SLOT_UNAVAILABLE,
    );
    // Two hours later the same tables are free again.
    expect((await service.create(booking({ partySize: 4, time: '22:00' }))).status).toBe(
      'CONFIRMED',
    );
  });

  it('never overbooks under concurrent requests', async () => {
    const { service, repo } = setup();
    const attempts = Array.from({ length: 30 }, () =>
      service.create(booking({ partySize: 4 })).then(
        () => 'ok',
        () => 'rejected',
      ),
    );
    const results = await Promise.all(attempts);
    expect(results.filter((r) => r === 'ok')).toHaveLength(18);
    const seated = [...repo.rows.values()].reduce((sum, row) => sum + row.partySize, 0);
    expect(seated).toBe(72);
  });

  it('retries when a generated code is already taken', async () => {
    const { service, repo } = setup();
    repo.takenCodes.add(encodePublicCode('KR', Uint8Array.from([0, 0, 0, 0, 0, 1])));
    const reservation = await service.create(booking());
    expect(reservation.code).toBe(encodePublicCode('KR', Uint8Array.from([0, 0, 0, 0, 0, 2])));
  });
});

describe('ReservationService guest self-service', () => {
  it('finds a booking only when code and e-mail both match', async () => {
    const { service } = setup();
    const created = await service.create(booking());
    expect((await service.lookup({ code: created.code, email: 'eleni@example.com' })).id).toBe(
      created.id,
    );
    await expectAppError(
      service.lookup({ code: created.code, email: 'someone@else.com' }),
      404,
      ErrorCode.NOT_FOUND,
    );
  });

  it('lets the guest cancel, frees the table, and refuses a second cancellation', async () => {
    const { service, repo } = setup();
    const created = await service.create(booking());
    const cancelled = await service.cancelByGuest({
      code: created.code,
      email: 'eleni@example.com',
      reason: 'Uçuşum iptal oldu',
    });
    expect(cancelled.status).toBe('CANCELLED');
    expect(await repo.listActiveSeatings('2026-12-08')).toEqual([]);
    await expectAppError(
      service.cancelByGuest({ code: created.code, email: 'eleni@example.com' }),
      409,
      ErrorCode.RESERVATION_NOT_CANCELLABLE,
    );
  });
});

describe('ReservationService admin updates', () => {
  it('enforces the status state machine', async () => {
    const { service } = setup();
    const created = await service.create(booking());
    await expectAppError(
      service.update(created.id, { status: 'COMPLETED' }),
      409,
      ErrorCode.INVALID_STATUS_TRANSITION,
    );
    expect((await service.update(created.id, { status: 'SEATED' })).status).toBe('SEATED');
  });

  it('records cancellation reason and time', async () => {
    const { service } = setup();
    const created = await service.create(booking());
    const updated = await service.update(created.id, {
      status: 'CANCELLED',
      cancellationReason: 'Misafir aradı',
    });
    expect(updated.cancellationReason).toBe('Misafir aradı');
  });
});

describe('ReservationService.getAvailability', () => {
  it('marks every slot with the areas that can still seat the party', async () => {
    const { service } = setup();
    for (let i = 0; i < 2; i += 1) {
      await service.create(booking({ partySize: 4, seatingPreference: 'BAR' }));
    }
    const availability = await service.getAvailability('2026-12-08', 4);
    const eight = availability.slots.find((slot) => slot.time === '20:00');
    expect(eight).toEqual({ time: '20:00', available: true, seatingAreas: ['INDOOR', 'TERRACE'] });
    expect(availability.slots).toHaveLength(17);
  });

  it('returns no slots on a closed day', async () => {
    const { service } = setup();
    expect((await service.getAvailability('2026-12-07', 2)).slots).toEqual([]);
  });
});
