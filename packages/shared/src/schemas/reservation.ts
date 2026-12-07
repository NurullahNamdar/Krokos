import * as z from 'zod';

import { RESERVATION_RULES } from '../constants.js';
import {
  ReservationStatus,
  localeSchema,
  reservationStatusSchema,
  seatingAreaSchema,
} from '../enums.js';
import {
  consentShape,
  emailSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  multiLineTextSchema,
  paginationQuerySchema,
  TIME_OF_DAY_REGEX,
  timeOfDaySchema,
} from '../primitives.js';
import { reservationCodeSchema } from '../public-codes.js';
import { parseTimeOfDay } from '../time.js';
import { ValidationMessage as M } from '../validation-messages.js';
import { contactDetailsSchema } from './contact.js';

/* ============================================================ Primitives */

export const partySizeSchema = z
  .int({ error: M.INVALID_PARTY_SIZE })
  .min(RESERVATION_RULES.minPartySize, { error: M.INVALID_PARTY_SIZE })
  .max(RESERVATION_RULES.maxPartySize, { error: M.INVALID_PARTY_SIZE });

/**
 * "HH:MM" on the booking grid (every `slotIntervalMinutes`). Opening hours are checked by the API.
 * Zod keeps running refinements after a failed regex check, so the refinement
 * must tolerate malformed input instead of letting `parseTimeOfDay` throw.
 */
export const reservationTimeSchema = timeOfDaySchema.refine(
  (time) =>
    !TIME_OF_DAY_REGEX.test(time) ||
    parseTimeOfDay(time) % RESERVATION_RULES.slotIntervalMinutes === 0,
  { error: M.INVALID_TIME_SLOT },
);

/* ================================================================ Public */

/** GET /reservations/availability?date=2026-12-24&partySize=4 */
export const availabilityQuerySchema = z.object({
  date: isoDateSchema,
  partySize: z.coerce.number().pipe(partySizeSchema),
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export const availabilitySlotSchema = z.object({
  time: z.string(),
  available: z.boolean(),
  /** Areas that can still seat the party at this time. */
  seatingAreas: z.array(seatingAreaSchema),
});
export type AvailabilitySlot = z.infer<typeof availabilitySlotSchema>;

export const availabilitySchema = z.object({
  date: z.string(),
  partySize: z.int(),
  slots: z.array(availabilitySlotSchema),
});
export type Availability = z.infer<typeof availabilitySchema>;

/** POST /reservations */
export const reservationCreateSchema = z.strictObject({
  date: isoDateSchema,
  time: reservationTimeSchema,
  partySize: partySizeSchema,
  seatingPreference: seatingAreaSchema.optional(),
  guest: contactDetailsSchema,
  specialRequests: multiLineTextSchema({ max: 500 }).optional(),
  locale: localeSchema,
  ...consentShape,
});
export type ReservationCreateInput = z.input<typeof reservationCreateSchema>;
export type ReservationCreate = z.output<typeof reservationCreateSchema>;

/** Code + e-mail authorise a guest to view or cancel their own booking. */
export const reservationLookupSchema = z.strictObject({
  code: reservationCodeSchema,
  email: emailSchema,
});
export type ReservationLookup = z.output<typeof reservationLookupSchema>;

export const reservationGuestCancelSchema = z.strictObject({
  code: reservationCodeSchema,
  email: emailSchema,
  reason: multiLineTextSchema({ max: 300 }).optional(),
});
export type ReservationGuestCancel = z.output<typeof reservationGuestCancelSchema>;

/** What a guest sees about their booking. */
export const reservationSchema = z.object({
  id: idSchema,
  code: z.string(),
  status: reservationStatusSchema,
  date: z.string(),
  time: z.string(),
  partySize: z.int(),
  seatingArea: seatingAreaSchema.nullable(),
  guestName: z.string(),
  specialRequests: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});
export type Reservation = z.infer<typeof reservationSchema>;

/* ================================================================= Admin */

export const reservationAdminSchema = reservationSchema.extend({
  guestEmail: z.string(),
  guestPhone: z.string(),
  seatingPreference: seatingAreaSchema.nullable(),
  locale: localeSchema,
  marketingOptIn: z.boolean(),
  internalNote: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  updatedAt: isoDateTimeSchema,
});
export type ReservationAdmin = z.infer<typeof reservationAdminSchema>;

export const reservationListQuerySchema = paginationQuerySchema
  .extend({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    status: reservationStatusSchema.optional(),
    search: z.string().trim().max(80).optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    error: M.INVALID_DATE_RANGE,
    path: ['to'],
  });
export type ReservationListQuery = z.output<typeof reservationListQuerySchema>;

/** PATCH /admin/reservations/:id — status moves are validated against the state machine by the API. */
export const reservationAdminUpdateSchema = z
  .strictObject({
    status: reservationStatusSchema,
    seatingArea: seatingAreaSchema.nullable(),
    internalNote: multiLineTextSchema({ max: 500 }).nullable(),
    cancellationReason: multiLineTextSchema({ max: 300 }),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { error: M.NO_CHANGES })
  .refine(
    (patch) =>
      patch.status !== ReservationStatus.CANCELLED || patch.cancellationReason !== undefined,
    { error: M.CANCELLATION_REASON_REQUIRED, path: ['cancellationReason'] },
  );
export type ReservationAdminUpdate = z.output<typeof reservationAdminUpdateSchema>;
