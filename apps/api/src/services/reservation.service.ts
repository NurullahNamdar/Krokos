import {
  ErrorCode,
  PublicCodePrefix,
  RESERVATION_RULES,
  ReservationStatus,
  buildPaginationMeta,
  canTransitionReservation,
  getReservationSlots,
  isReservationCancellableByGuest,
  parseTimeOfDay,
  validateReservationTiming,
  type Availability,
  type PaginationMeta,
  type Reservation,
  type ReservationAdmin,
  type ReservationAdminUpdate,
  type ReservationCreate,
  type ReservationGuestCancel,
  type ReservationListQuery,
  type ReservationLookup,
  type ReservationRules,
} from '@krokos/shared';

import {
  DEFAULT_CAPACITY,
  availableAreas,
  chooseSeatingArea,
  type CapacityOptions,
} from '../domain/seating.js';
import {
  UniqueConstraintError,
  type Clock,
  type Logger,
  type ReservationPatch,
  type ReservationRecord,
  type ReservationRepository,
} from '../domain/types.js';
import { AppError, Errors } from '../lib/errors.js';
import { toPublicReservation, toReservationAdmin } from './presenters.js';

const MAX_CODE_ATTEMPTS = 5;

export interface ReservationServiceDeps {
  readonly reservations: ReservationRepository;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly generateCode: (prefix: PublicCodePrefix) => string;
  readonly rules?: ReservationRules;
  readonly capacity?: CapacityOptions;
}

export class ReservationService {
  private readonly rules: ReservationRules;
  private readonly capacity: CapacityOptions;

  constructor(private readonly deps: ReservationServiceDeps) {
    this.rules = deps.rules ?? RESERVATION_RULES;
    this.capacity = deps.capacity ?? {
      ...DEFAULT_CAPACITY,
      seatingDurationMinutes: this.rules.seatingDurationMinutes,
    };
  }

  /** Every seating of the day with whether the party still fits, and where. */
  async getAvailability(date: string, partySize: number): Promise<Availability> {
    const now = this.deps.clock.now();
    const slots = getReservationSlots(date, this.rules);
    const occupied = slots.length > 0 ? await this.deps.reservations.listActiveSeatings(date) : [];

    return {
      date,
      partySize,
      slots: slots.map((time) => {
        const timingProblem = validateReservationTiming({ date, time }, now, this.rules);
        const areas =
          timingProblem === null
            ? availableAreas(partySize, parseTimeOfDay(time), occupied, this.capacity)
            : [];
        return { time, available: areas.length > 0, seatingAreas: areas };
      }),
    };
  }

  async create(input: ReservationCreate): Promise<Reservation> {
    const now = this.deps.clock.now();
    const timingProblem = validateReservationTiming(input, now, this.rules);
    if (timingProblem !== null) {
      throw new AppError(422, ErrorCode.RESERVATION_TIMING_INVALID, 'This time cannot be booked.', {
        details: { reason: timingProblem },
      });
    }

    const startMinute = parseTimeOfDay(input.time);
    const status =
      input.partySize <= this.rules.autoConfirmMaxPartySize
        ? ReservationStatus.CONFIRMED
        : ReservationStatus.PENDING;

    for (let attempt = 1; ; attempt += 1) {
      try {
        // The capacity check and the insert happen under one per-date lock, so
        // two concurrent bookings cannot both take the last seats.
        const created = await this.deps.reservations.withDateLock(input.date, async (booking) => {
          const occupied = await booking.listActiveSeatings(input.date);
          const area = chooseSeatingArea(
            input.partySize,
            startMinute,
            input.seatingPreference ?? null,
            occupied,
            this.capacity,
          );
          if (area === null) {
            throw new AppError(
              409,
              ErrorCode.RESERVATION_SLOT_UNAVAILABLE,
              'There is no table for this party at the requested time.',
            );
          }
          return booking.create({
            code: this.deps.generateCode(PublicCodePrefix.RESERVATION),
            status,
            date: input.date,
            startMinute,
            partySize: input.partySize,
            seatingPreference: input.seatingPreference ?? null,
            seatingArea: area,
            guestName: input.guest.fullName,
            guestEmail: input.guest.email,
            guestPhone: input.guest.phone,
            specialRequests: input.specialRequests ?? null,
            locale: input.locale,
            marketingOptIn: input.marketingOptIn,
            privacyNoticeAcceptedAt: now,
          });
        });
        this.deps.logger.info(
          { reservationId: created.id, date: created.date, partySize: created.partySize, status },
          'Reservation created',
        );
        return toPublicReservation(created);
      } catch (error) {
        const codeCollision =
          error instanceof UniqueConstraintError && error.fields.includes('code');
        if (codeCollision && attempt < MAX_CODE_ATTEMPTS) {
          continue;
        }
        throw error;
      }
    }
  }

  /** Code + e-mail must both match; any mismatch is indistinguishable from "not found". */
  async lookup(input: ReservationLookup): Promise<Reservation> {
    return toPublicReservation(await this.findOwned(input.code, input.email));
  }

  async cancelByGuest(input: ReservationGuestCancel): Promise<Reservation> {
    const reservation = await this.findOwned(input.code, input.email);
    if (!isReservationCancellableByGuest(reservation.status)) {
      throw new AppError(
        409,
        ErrorCode.RESERVATION_NOT_CANCELLABLE,
        'This reservation can no longer be cancelled online.',
        { details: { status: reservation.status } },
      );
    }
    const updated = await this.deps.reservations.update(reservation.id, reservation.status, {
      status: ReservationStatus.CANCELLED,
      cancellationReason: input.reason ?? null,
      cancelledAt: this.deps.clock.now(),
    });
    if (!updated) {
      throw Errors.conflict('The reservation was changed by someone else. Please try again.');
    }
    return toPublicReservation(updated);
  }

  /* ----------------------------------------------------------- admin */

  async list(
    query: ReservationListQuery,
  ): Promise<{ items: ReservationAdmin[]; meta: PaginationMeta }> {
    const page = await this.deps.reservations.list(query);
    return {
      items: page.items.map(toReservationAdmin),
      meta: buildPaginationMeta(query.page, query.pageSize, page.total),
    };
  }

  async get(id: string): Promise<ReservationAdmin> {
    const reservation = await this.deps.reservations.findById(id);
    if (!reservation) {
      throw Errors.notFound('Reservation');
    }
    return toReservationAdmin(reservation);
  }

  async update(id: string, input: ReservationAdminUpdate): Promise<ReservationAdmin> {
    const current = await this.deps.reservations.findById(id);
    if (!current) {
      throw Errors.notFound('Reservation');
    }

    const nextStatus =
      input.status !== undefined && input.status !== current.status ? input.status : undefined;
    if (nextStatus !== undefined && !canTransitionReservation(current.status, nextStatus)) {
      throw Errors.invalidTransition(current.status, nextStatus);
    }

    const patch: ReservationPatch = {
      ...(nextStatus !== undefined ? { status: nextStatus } : {}),
      ...(input.seatingArea !== undefined ? { seatingArea: input.seatingArea } : {}),
      ...(input.internalNote !== undefined ? { internalNote: input.internalNote } : {}),
      ...(nextStatus === ReservationStatus.CANCELLED
        ? {
            cancelledAt: this.deps.clock.now(),
            cancellationReason: input.cancellationReason ?? null,
          }
        : {}),
    };

    const updated = await this.deps.reservations.update(id, current.status, patch);
    if (!updated) {
      throw Errors.conflict('The reservation was changed by someone else. Please reload.');
    }
    return toReservationAdmin(updated);
  }

  private async findOwned(code: string, email: string): Promise<ReservationRecord> {
    const reservation = await this.deps.reservations.findByCode(code);
    if (!reservation || reservation.guestEmail !== email) {
      throw Errors.notFound('Reservation');
    }
    return reservation;
  }
}
