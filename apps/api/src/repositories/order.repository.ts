import type {
  Order as OrderRow,
  OrderItem as OrderItemRow,
  Prisma,
  PrismaClient,
} from '@prisma/client';

import type { OrderListQuery, OrderStatus } from '@krokos/shared';

import type {
  NewOrder,
  OrderRecord,
  OrderRepository,
  OrderStatusPatch,
  Page,
} from '../domain/types.js';
import { translatePrismaErrors } from './prisma-errors.js';
import { localDayRange } from './reservation.repository.js';

const withItems = { items: { orderBy: { position: 'asc' } } } satisfies Prisma.OrderInclude;

export function toOrderRecord(row: OrderRow & { items: OrderItemRow[] }): OrderRecord {
  const { deliveryLine1, deliveryDistrict, deliveryCity } = row;
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    fulfillmentType: row.fulfillmentType,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    customerPhone: row.customerPhone,
    deliveryAddress:
      deliveryLine1 !== null && deliveryDistrict !== null && deliveryCity !== null
        ? {
            line1: deliveryLine1,
            line2: row.deliveryLine2,
            district: deliveryDistrict,
            city: deliveryCity,
            postalCode: row.deliveryPostalCode,
            directions: row.deliveryDirections,
          }
        : null,
    notes: row.notes,
    locale: row.locale,
    marketingOptIn: row.marketingOptIn,
    privacyNoticeAcceptedAt: row.privacyNoticeAcceptedAt,
    // The column is CHAR(3) with a single allowed value today.
    currency: 'TRY',
    subtotalMinor: row.subtotalMinor,
    deliveryFeeMinor: row.deliveryFeeMinor,
    totalMinor: row.totalMinor,
    idempotencyKey: row.idempotencyKey,
    requestHash: row.requestHash,
    cancellationReason: row.cancellationReason,
    cancelledAt: row.cancelledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    items: row.items.map((item) => ({
      menuItemId: item.menuItemId,
      position: item.position,
      nameSnapshot: item.nameSnapshot,
      unitPriceMinor: item.unitPriceMinor,
      quantity: item.quantity,
      lineTotalMinor: item.lineTotalMinor,
      note: item.note,
    })),
  };
}

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: NewOrder): Promise<OrderRecord> {
    const address = data.deliveryAddress;
    const row = await translatePrismaErrors(() =>
      this.prisma.order.create({
        data: {
          code: data.code,
          fulfillmentType: data.fulfillmentType,
          customerName: data.customerName,
          customerEmail: data.customerEmail,
          customerPhone: data.customerPhone,
          deliveryLine1: address?.line1 ?? null,
          deliveryLine2: address?.line2 ?? null,
          deliveryDistrict: address?.district ?? null,
          deliveryCity: address?.city ?? null,
          deliveryPostalCode: address?.postalCode ?? null,
          deliveryDirections: address?.directions ?? null,
          notes: data.notes,
          locale: data.locale,
          marketingOptIn: data.marketingOptIn,
          privacyNoticeAcceptedAt: data.privacyNoticeAcceptedAt,
          currency: data.currency,
          subtotalMinor: data.subtotalMinor,
          deliveryFeeMinor: data.deliveryFeeMinor,
          totalMinor: data.totalMinor,
          idempotencyKey: data.idempotencyKey,
          requestHash: data.requestHash,
          items: { create: data.items.map((item) => ({ ...item })) },
        },
        include: withItems,
      }),
    );
    return toOrderRecord(row);
  }

  async findById(id: string): Promise<OrderRecord | null> {
    const row = await this.prisma.order.findUnique({ where: { id }, include: withItems });
    return row ? toOrderRecord(row) : null;
  }

  async findByCode(code: string): Promise<OrderRecord | null> {
    const row = await this.prisma.order.findUnique({ where: { code }, include: withItems });
    return row ? toOrderRecord(row) : null;
  }

  async findByIdempotencyKey(key: string): Promise<OrderRecord | null> {
    const row = await this.prisma.order.findUnique({
      where: { idempotencyKey: key },
      include: withItems,
    });
    return row ? toOrderRecord(row) : null;
  }

  async list(query: OrderListQuery): Promise<Page<OrderRecord>> {
    const search = query.search?.trim();
    const createdAt = localDayRange(query.from, query.to);
    const where: Prisma.OrderWhereInput = {
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.fulfillmentType !== undefined ? { fulfillmentType: query.fulfillmentType } : {}),
      ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
      ...(search
        ? {
            OR: [
              { code: { equals: search.toUpperCase() } },
              { customerName: { contains: search, mode: 'insensitive' } },
              { customerEmail: { contains: search.toLowerCase() } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: withItems,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items: rows.map(toOrderRecord), total };
  }

  async updateStatus(
    id: string,
    expectedStatus: OrderStatus,
    patch: OrderStatusPatch,
  ): Promise<OrderRecord | null> {
    const { count } = await this.prisma.order.updateMany({
      where: { id, status: expectedStatus },
      data: patch,
    });
    return count === 0 ? null : this.findById(id);
  }
}
