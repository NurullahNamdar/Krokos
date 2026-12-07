import {
  CURRENCY,
  ErrorCode,
  FulfillmentType,
  ORDER_RULES,
  OrderStatus,
  PublicCodePrefix,
  buildPaginationMeta,
  calculateOrderTotals,
  canTransitionOrder,
  isAcceptingOrders,
  multiplyMoney,
  resolveLocalized,
  type Locale,
  type Order,
  type OrderAdmin,
  type OrderCreate,
  type OrderLineInput,
  type OrderListQuery,
  type OrderLookup,
  type OrderQuote,
  type OrderQuoteRequest,
  type OrderRules,
  type OrderStatusUpdate,
  type PaginationMeta,
  type PricedOrderLine,
} from '@krokos/shared';

import {
  UniqueConstraintError,
  type Clock,
  type Logger,
  type MenuRepository,
  type NewOrder,
  type OrderRecord,
  type OrderRepository,
} from '../domain/types.js';
import { AppError, Errors } from '../lib/errors.js';
import { toOrderAdmin, toPublicOrder } from './presenters.js';

const MAX_CODE_ATTEMPTS = 5;

export interface OrderServiceDeps {
  readonly orders: OrderRepository;
  readonly menu: MenuRepository;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly generateCode: (prefix: PublicCodePrefix) => string;
  /** Stable fingerprint of a request body, for idempotency checks. */
  readonly fingerprint: (value: unknown) => string;
  readonly rules?: OrderRules;
}

interface PricedBasket {
  readonly lines: PricedOrderLine[];
  readonly unavailableMenuItemIds: string[];
}

export class OrderService {
  private readonly rules: OrderRules;

  constructor(private readonly deps: OrderServiceDeps) {
    this.rules = deps.rules ?? ORDER_RULES;
  }

  /** Authoritative price for a basket. The web app displays this, never its own arithmetic. */
  async quote(request: OrderQuoteRequest, locale: Locale): Promise<OrderQuote> {
    const basket = await this.priceBasket(request.items, locale);
    const totals = calculateOrderTotals(basket.lines, request.fulfillmentType, this.rules);
    return {
      fulfillmentType: request.fulfillmentType,
      items: basket.lines,
      currency: CURRENCY,
      subtotalMinor: totals.subtotalMinor,
      deliveryFeeMinor: totals.deliveryFeeMinor,
      totalMinor: totals.totalMinor,
      minimumOrderShortfallMinor: totals.minimumOrderShortfallMinor,
      unavailableMenuItemIds: basket.unavailableMenuItemIds,
      acceptingOrders: isAcceptingOrders(this.deps.clock.now(), this.rules),
    };
  }

  /**
   * Places an order exactly once per idempotency key. Retrying the same request
   * (network blip, double click) returns the original order; reusing the key
   * for a different basket is rejected.
   */
  async place(
    input: OrderCreate,
    idempotencyKey: string,
  ): Promise<{ order: Order; replayed: boolean }> {
    const requestHash = this.deps.fingerprint(input);

    const previous = await this.deps.orders.findByIdempotencyKey(idempotencyKey);
    if (previous) {
      return {
        order: toPublicOrder(this.assertSameRequest(previous, requestHash)),
        replayed: true,
      };
    }

    const now = this.deps.clock.now();
    if (!isAcceptingOrders(now, this.rules)) {
      throw new AppError(
        409,
        ErrorCode.ORDERING_CLOSED,
        'The kitchen is not taking online orders right now.',
      );
    }

    const basket = await this.priceBasket(input.items, input.locale);
    if (basket.unavailableMenuItemIds.length > 0) {
      throw new AppError(
        409,
        ErrorCode.MENU_ITEM_UNAVAILABLE,
        'Some dishes are no longer available.',
        {
          details: { unavailableMenuItemIds: basket.unavailableMenuItemIds },
        },
      );
    }

    const totals = calculateOrderTotals(basket.lines, input.fulfillmentType, this.rules);
    if (totals.minimumOrderShortfallMinor > 0) {
      throw new AppError(
        422,
        ErrorCode.MINIMUM_ORDER_NOT_MET,
        'The order is below the minimum amount.',
        {
          details: { minimumOrderShortfallMinor: totals.minimumOrderShortfallMinor },
        },
      );
    }

    const draft: Omit<NewOrder, 'code'> = {
      fulfillmentType: input.fulfillmentType,
      customerName: input.customer.fullName,
      customerEmail: input.customer.email,
      customerPhone: input.customer.phone,
      deliveryAddress:
        input.fulfillmentType === FulfillmentType.DELIVERY
          ? {
              line1: input.deliveryAddress.line1,
              line2: input.deliveryAddress.line2 ?? null,
              district: input.deliveryAddress.district,
              city: input.deliveryAddress.city,
              postalCode: input.deliveryAddress.postalCode ?? null,
              directions: input.deliveryAddress.directions ?? null,
            }
          : null,
      notes: input.notes ?? null,
      locale: input.locale,
      marketingOptIn: input.marketingOptIn,
      privacyNoticeAcceptedAt: now,
      currency: CURRENCY,
      subtotalMinor: totals.subtotalMinor,
      deliveryFeeMinor: totals.deliveryFeeMinor,
      totalMinor: totals.totalMinor,
      idempotencyKey,
      requestHash,
      items: basket.lines.map((line, position) => ({
        menuItemId: line.menuItemId,
        position,
        nameSnapshot: line.name,
        unitPriceMinor: line.unitPriceMinor,
        quantity: line.quantity,
        lineTotalMinor: line.lineTotalMinor,
        note: line.note,
      })),
    };

    for (let attempt = 1; ; attempt += 1) {
      try {
        const order = await this.deps.orders.create({
          ...draft,
          code: this.deps.generateCode(PublicCodePrefix.ORDER),
        });
        this.deps.logger.info(
          {
            orderId: order.id,
            fulfillmentType: order.fulfillmentType,
            totalMinor: order.totalMinor,
          },
          'Order placed',
        );
        return { order: toPublicOrder(order), replayed: false };
      } catch (error) {
        if (!(error instanceof UniqueConstraintError)) {
          throw error;
        }
        if (error.fields.includes('idempotencyKey')) {
          // A concurrent request with the same key won the race.
          const winner = await this.deps.orders.findByIdempotencyKey(idempotencyKey);
          if (!winner) {
            throw error;
          }
          return {
            order: toPublicOrder(this.assertSameRequest(winner, requestHash)),
            replayed: true,
          };
        }
        if (error.fields.includes('code') && attempt < MAX_CODE_ATTEMPTS) {
          continue;
        }
        throw error;
      }
    }
  }

  async lookup(input: OrderLookup): Promise<Order> {
    const order = await this.deps.orders.findByCode(input.code);
    if (!order || order.customerEmail !== input.email) {
      throw Errors.notFound('Order');
    }
    return toPublicOrder(order);
  }

  /* ----------------------------------------------------------- admin */

  async list(query: OrderListQuery): Promise<{ items: OrderAdmin[]; meta: PaginationMeta }> {
    const page = await this.deps.orders.list(query);
    return {
      items: page.items.map(toOrderAdmin),
      meta: buildPaginationMeta(query.page, query.pageSize, page.total),
    };
  }

  async get(id: string): Promise<OrderAdmin> {
    const order = await this.deps.orders.findById(id);
    if (!order) {
      throw Errors.notFound('Order');
    }
    return toOrderAdmin(order);
  }

  async updateStatus(id: string, input: OrderStatusUpdate): Promise<OrderAdmin> {
    const current = await this.deps.orders.findById(id);
    if (!current) {
      throw Errors.notFound('Order');
    }
    if (!canTransitionOrder(current.status, input.status, current.fulfillmentType)) {
      throw Errors.invalidTransition(current.status, input.status);
    }
    const cancelling = input.status === OrderStatus.CANCELLED;
    const updated = await this.deps.orders.updateStatus(id, current.status, {
      status: input.status,
      ...(cancelling
        ? {
            cancellationReason: input.cancellationReason ?? null,
            cancelledAt: this.deps.clock.now(),
          }
        : {}),
    });
    if (!updated) {
      throw Errors.conflict('The order was changed by someone else. Please reload.');
    }
    this.deps.logger.info(
      { orderId: id, from: current.status, to: input.status },
      'Order status changed',
    );
    return toOrderAdmin(updated);
  }

  /* --------------------------------------------------------- helpers */

  private assertSameRequest(order: OrderRecord, requestHash: string): OrderRecord {
    if (order.requestHash !== requestHash) {
      throw new AppError(
        409,
        ErrorCode.IDEMPOTENCY_KEY_REUSED,
        'This Idempotency-Key was already used for a different order.',
      );
    }
    return order;
  }

  /** Prices each line from the database. Client-side prices do not exist in this flow. */
  private async priceBasket(
    lines: readonly OrderLineInput[],
    locale: Locale,
  ): Promise<PricedBasket> {
    const ids = [...new Set(lines.map((line) => line.menuItemId))];
    const found = new Map(
      (await this.deps.menu.findOrderableItems(ids)).map((item) => [item.id, item] as const),
    );

    const priced: PricedOrderLine[] = [];
    const unavailable = new Set<string>();
    for (const line of lines) {
      const item = found.get(line.menuItemId);
      if (!item || !item.isAvailable || !item.categoryIsActive) {
        unavailable.add(line.menuItemId);
        continue;
      }
      priced.push({
        menuItemId: item.id,
        name: resolveLocalized(item.name, locale),
        unitPriceMinor: item.priceMinor,
        quantity: line.quantity,
        lineTotalMinor: multiplyMoney(item.priceMinor, line.quantity),
        note: line.note ?? null,
      });
    }
    return { lines: priced, unavailableMenuItemIds: [...unavailable] };
  }
}
