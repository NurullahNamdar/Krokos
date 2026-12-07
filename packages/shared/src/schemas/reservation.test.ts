import { describe, expect, it } from 'vitest';

import { RESERVATION_RULES } from '../constants.js';
import { issueCodes, issueMessages } from '../test-utils.js';
import { ValidationMessage } from '../validation-messages.js';
import {
  availabilityQuerySchema,
  reservationAdminUpdateSchema,
  reservationCreateSchema,
  reservationLookupSchema,
} from './reservation.js';

const booking = {
  date: '2026-12-24',
  time: '20:30',
  partySize: 4,
  seatingPreference: 'TERRACE',
  guest: { fullName: 'Nurullah Namdar', email: 'nurullah@example.com', phone: '05321234567' },
  specialRequests: 'Yıldönümü — mümkünse deniz manzaralı masa.',
  locale: 'tr',
  acceptPrivacyNotice: true,
  marketingOptIn: true,
} as const;

describe('reservationCreateSchema', () => {
  it('parses a complete booking', () => {
    const parsed = reservationCreateSchema.parse(booking);
    expect(parsed.guest.phone).toBe('+905321234567');
    expect(parsed.marketingOptIn).toBe(true);
  });

  it('makes seating preference and requests optional', () => {
    const { seatingPreference: _s, specialRequests: _r, ...minimal } = booking;
    expect(reservationCreateSchema.safeParse(minimal).success).toBe(true);
  });

  it.each(['20:10', '20:05', '25:00', '8:30'])('rejects off-grid or malformed time %s', (time) => {
    expect(reservationCreateSchema.safeParse({ ...booking, time }).success).toBe(false);
  });

  it('flags off-grid times with the slot message', () => {
    const result = reservationCreateSchema.safeParse({ ...booking, time: '20:10' });
    expect(issueMessages(result)['time']).toEqual([ValidationMessage.INVALID_TIME_SLOT]);
  });

  it.each([0, RESERVATION_RULES.maxPartySize + 1, 2.5])('rejects party size %d', (partySize) => {
    const result = reservationCreateSchema.safeParse({ ...booking, partySize });
    expect(issueMessages(result)['partySize']).toEqual([ValidationMessage.INVALID_PARTY_SIZE]);
  });

  it('rejects unknown seating areas and unknown keys', () => {
    expect(
      reservationCreateSchema.safeParse({ ...booking, seatingPreference: 'ROOF' }).success,
    ).toBe(false);
    expect(
      issueCodes(reservationCreateSchema.safeParse({ ...booking, status: 'CONFIRMED' })),
    ).toContain('unrecognized_keys');
  });

  it('requires the privacy notice', () => {
    const { acceptPrivacyNotice: _a, ...withoutConsent } = booking;
    const result = reservationCreateSchema.safeParse(withoutConsent);
    expect(issueMessages(result)['acceptPrivacyNotice']).toEqual([
      ValidationMessage.PRIVACY_NOTICE_REQUIRED,
    ]);
  });
});

describe('availabilityQuerySchema', () => {
  it('coerces the party size from the query string', () => {
    expect(availabilityQuerySchema.parse({ date: '2026-12-24', partySize: '4' })).toEqual({
      date: '2026-12-24',
      partySize: 4,
    });
  });

  it('rejects non-numeric party sizes', () => {
    expect(
      availabilityQuerySchema.safeParse({ date: '2026-12-24', partySize: 'four' }).success,
    ).toBe(false);
  });
});

describe('reservationLookupSchema', () => {
  it('normalises code and e-mail', () => {
    expect(
      reservationLookupSchema.parse({ code: 'kr-7k3m9q', email: 'Nurullah@Example.com ' }),
    ).toEqual({ code: 'KR-7K3M9Q', email: 'nurullah@example.com' });
  });
});

describe('reservationAdminUpdateSchema', () => {
  it('rejects an empty patch', () => {
    expect(issueMessages(reservationAdminUpdateSchema.safeParse({}))['']).toEqual([
      ValidationMessage.NO_CHANGES,
    ]);
  });

  it('requires a reason when cancelling', () => {
    const result = reservationAdminUpdateSchema.safeParse({ status: 'CANCELLED' });
    expect(issueMessages(result)['cancellationReason']).toEqual([
      ValidationMessage.CANCELLATION_REASON_REQUIRED,
    ]);
  });

  it('allows clearing the assigned area and note', () => {
    expect(reservationAdminUpdateSchema.parse({ seatingArea: null, internalNote: null })).toEqual({
      seatingArea: null,
      internalNote: null,
    });
  });
});
