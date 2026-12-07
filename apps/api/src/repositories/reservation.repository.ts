import type { Prisma, PrismaClient, Reservation as ReservationRow } from '@prisma/client';

import {
  ACTIVE_RESERVATION_STATUSES,
  RESTAURANT_TIME_ZONE,
  addDays,
  zonedDateTimeToInstant,
  type ReservationListQuery,
  type ReservationStatus,
} from '@krokos/shared';

import type {
  NewReservation,
  OccupiedSeating,
  Page,
  ReservationBookingContext,
  ReservationPatch,
  ReservationRecord,
  ReservationRepository,
} from '../domain/types.js';
import { translatePrismaErrors } from './prisma-errors.js';

type Db = PrismaClient | Prisma.TransactionClient;

/** "2026-12-24" ↔ the DATE column (Prisma uses UTC midnight for DATE values). */
const toDbDate = (isoDate: string): Date => new Date(`${isoDate}T00:00:00.000Z`);
const fromDbDate = (date: Date): string => date.toISOString().slice(0, 10);

export function toReservationRecord(row: ReservationRow): ReservationRecord {
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    date: fromDbDate(row.date),
    startMinute: row.startMinute,
    partySize: row.partySize,
    seatingPreference: row.seatingPreference,
    seatingArea: row.seatingArea,
    guestName: row.guestName,
    guestEmail: row.guestEmail,
    guestPhone: row.guestPhone,
    specialRequests: row.specialRequests,
    locale: row.locale,
    marketingOptIn: row.marketingOptIn,
    privacyNoticeAcceptedAt: row.privacyNoticeAcceptedAt,
    internalNote: row.internalNote,
    cancellationReason: row.cancellationReason,
    cancelledAt: row.cancelledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function listActiveSeatings(db: Db, date: string): Promise<OccupiedSeating[]> {
  return db.reservation.findMany({
    where: { date: toDbDate(date), status: { in: [...ACTIVE_RESERVATION_STATUSES] } },
    select: { startMinute: true, partySize: true, seatingArea: true },
  });
}

async function insertReservation(db: Db, data: NewReservation): Promise<ReservationRecord> {
  const row = await translatePrismaErrors(() =>
    db.reservation.create({
      data: { ...data, date: toDbDate(data.date) },
    }),
  );
  return toReservationRecord(row);
}

export class PrismaReservationRepository implements ReservationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  withDateLock<T>(date: string, work: (ctx: ReservationBookingContext) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        // Transaction-scoped advisory lock keyed by the booking date: bookings
        // for the same evening are serialised, other dates are unaffected.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`krokos:reservations:${date}`}))`;
        return work({
          listActiveSeatings: (day) => listActiveSeatings(tx, day),
          create: (data) => insertReservation(tx, data),
        });
      },
      { maxWait: 5_000, timeout: 10_000 },
    );
  }

  listActiveSeatings(date: string): Promise<OccupiedSeating[]> {
    return listActiveSeatings(this.prisma, date);
  }

  async findById(id: string): Promise<ReservationRecord | null> {
    const row = await this.prisma.reservation.findUnique({ where: { id } });
    return row ? toReservationRecord(row) : null;
  }

  async findByCode(code: string): Promise<ReservationRecord | null> {
    const row = await this.prisma.reservation.findUnique({ where: { code } });
    return row ? toReservationRecord(row) : null;
  }

  async list(query: ReservationListQuery): Promise<Page<ReservationRecord>> {
    const search = query.search?.trim();
    const where: Prisma.ReservationWhereInput = {
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.from !== undefined || query.to !== undefined
        ? {
            date: {
              ...(query.from !== undefined ? { gte: toDbDate(query.from) } : {}),
              ...(query.to !== undefined ? { lte: toDbDate(query.to) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { code: { equals: search.toUpperCase() } },
              { guestName: { contains: search, mode: 'insensitive' } },
              { guestEmail: { contains: search.toLowerCase() } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        orderBy: [{ date: 'asc' }, { startMinute: 'asc' }, { createdAt: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.reservation.count({ where }),
    ]);
    return { items: rows.map(toReservationRecord), total };
  }

  async update(
    id: string,
    expectedStatus: ReservationStatus,
    patch: ReservationPatch,
  ): Promise<ReservationRecord | null> {
    const { count } = await this.prisma.reservation.updateMany({
      where: { id, status: expectedStatus },
      data: patch,
    });
    if (count === 0) {
      return null;
    }
    return this.findById(id);
  }
}

/** Instant range covering restaurant-local days `from`…`to` inclusive (for timestamp filters). */
export function localDayRange(
  from: string | undefined,
  to: string | undefined,
): { gte?: Date; lt?: Date } {
  return {
    ...(from !== undefined ? { gte: zonedDateTimeToInstant(from, 0, RESTAURANT_TIME_ZONE) } : {}),
    ...(to !== undefined
      ? { lt: zonedDateTimeToInstant(addDays(to, 1), 0, RESTAURANT_TIME_ZONE) }
      : {}),
  };
}
