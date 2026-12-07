import { describe, expect, it } from 'vitest';

import { ErrorCode, ORDER_RULES, encodePublicCode, type OrderCreate } from '@krokos/shared';

import { fingerprint } from '../../src/lib/crypto.js';
import { OrderService } from '../../src/services/order.service.js';
import { expectAppError } from '../helpers/assertions.js';
import {
  FakeClock,
  InMemoryMenuRepository,
  InMemoryOrderRepository,
  MemoryLogger,
} from '../helpers/fakes.js';

/* Tuesday 2026-12-08 19:00 Istanbul — the kitchen is open. */
const OPEN = '2026-12-08T16:00:00Z';

function setup() {
  const clock = new FakeClock(new Date(OPEN));
  const menu = new InMemoryMenuRepository();
  const orders = new InMemoryOrderRepository();
  const category = menu.addCategory();
  const kleftiko = menu.addItem(category.id, {
    name: { tr: 'Kuzu Kleftiko', en: 'Lamb Kleftiko', el: 'Αρνί κλέφτικο' },
    priceMinor: 125_000,
  });
  const fava = menu.addItem(category.id, { priceMinor: 38_000 });
  let counter = 0;
  const service = new OrderService({
    orders,
    menu,
    clock,
    logger: new MemoryLogger(),
    fingerprint,
    generateCode: (prefix) => {
      counter += 1;
      return encodePublicCode(prefix, Uint8Array.from([9, 9, 9, 9, 9, counter]));
    },
  });
  return { clock, menu, orders, service, kleftiko, fava, category };
}

const KEY = '6f1d2a3b-4c5d-4e6f-8a7b-9c0d1e2f3a4b';

const pickup = (items: OrderCreate['items']): OrderCreate => ({
  fulfillmentType: 'PICKUP',
  items,
  customer: { fullName: 'Ali Veli', email: 'ali@example.com', phone: '+905321234567' },
  locale: 'el',
  acceptPrivacyNotice: true,
  marketingOptIn: false,
});

describe('OrderService.quote', () => {
  it('prices every line from the database', async () => {
    const { service, kleftiko, fava } = setup();
    const quote = await service.quote(
      {
        fulfillmentType: 'DELIVERY',
        items: [
          { menuItemId: kleftiko.id, quantity: 2 },
          { menuItemId: fava.id, quantity: 1, note: 'Ekstra kapari' },
        ],
      },
      'el',
    );
    expect(quote.items[0]).toEqual({
      menuItemId: kleftiko.id,
      name: 'Αρνί κλέφτικο',
      unitPriceMinor: 125_000,
      quantity: 2,
      lineTotalMinor: 250_000,
      note: null,
    });
    expect(quote.subtotalMinor).toBe(288_000);
    expect(quote.deliveryFeeMinor).toBe(0); // above the free-delivery threshold
    expect(quote.totalMinor).toBe(288_000);
    expect(quote.acceptingOrders).toBe(true);
  });

  it('reports unavailable dishes instead of pricing them', async () => {
    const { service, menu, kleftiko, fava } = setup();
    await menu.updateItem(fava.id, { isAvailable: false });
    const quote = await service.quote(
      {
        fulfillmentType: 'PICKUP',
        items: [
          { menuItemId: kleftiko.id, quantity: 1 },
          { menuItemId: fava.id, quantity: 1 },
          { menuItemId: '00000000-0000-4000-8000-000000000000', quantity: 1 },
        ],
      },
      'tr',
    );
    expect(quote.items).toHaveLength(1);
    expect(quote.unavailableMenuItemIds).toEqual([fava.id, '00000000-0000-4000-8000-000000000000']);
  });
});

describe('OrderService.place', () => {
  it('stores server-computed amounts', async () => {
    const { service, orders, kleftiko } = setup();
    const { order, replayed } = await service.place(
      pickup([{ menuItemId: kleftiko.id, quantity: 1 }]),
      KEY,
    );
    expect(replayed).toBe(false);
    expect(order.totalMinor).toBe(125_000);
    expect(order.status).toBe('PENDING');
    const stored = [...orders.rows.values()][0];
    expect(stored?.items[0]?.nameSnapshot).toBe('Αρνί κλέφτικο');
    expect(stored?.requestHash).toHaveLength(64);
  });

  it('returns the original order when the same request is retried', async () => {
    const { service, orders, kleftiko } = setup();
    const request = pickup([{ menuItemId: kleftiko.id, quantity: 1 }]);
    const first = await service.place(request, KEY);
    const second = await service.place({ ...request }, KEY);
    expect(second).toEqual({ order: first.order, replayed: true });
    expect(orders.rows.size).toBe(1);
  });

  it('rejects reusing a key for a different basket', async () => {
    const { service, kleftiko } = setup();
    await service.place(pickup([{ menuItemId: kleftiko.id, quantity: 1 }]), KEY);
    await expectAppError(
      service.place(pickup([{ menuItemId: kleftiko.id, quantity: 2 }]), KEY),
      409,
      ErrorCode.IDEMPOTENCY_KEY_REUSED,
    );
  });

  it('resolves a concurrent duplicate to the winning order', async () => {
    const { service, orders, kleftiko } = setup();
    const request = pickup([{ menuItemId: kleftiko.id, quantity: 1 }]);
    const { order } = await service.place(request, KEY);
    const winner = [...orders.rows.values()][0];
    orders.rows.clear();
    orders.raceWinner = winner ?? null;
    expect(await service.place(request, KEY)).toEqual({ order, replayed: true });
  });

  it('refuses orders outside kitchen hours', async () => {
    const { service, clock, kleftiko } = setup();
    clock.set('2026-12-07T16:00:00Z'); // Monday — closed
    await expectAppError(
      service.place(pickup([{ menuItemId: kleftiko.id, quantity: 1 }]), KEY),
      409,
      ErrorCode.ORDERING_CLOSED,
    );
  });

  it('refuses sold-out dishes', async () => {
    const { service, menu, kleftiko } = setup();
    await menu.updateItem(kleftiko.id, { isAvailable: false });
    const error = await expectAppError(
      service.place(pickup([{ menuItemId: kleftiko.id, quantity: 1 }]), KEY),
      409,
      ErrorCode.MENU_ITEM_UNAVAILABLE,
    );
    expect(error.details).toEqual({ unavailableMenuItemIds: [kleftiko.id] });
  });

  it('enforces the delivery minimum', async () => {
    const { service, fava } = setup();
    const error = await expectAppError(
      service.place(
        {
          ...pickup([{ menuItemId: fava.id, quantity: 1 }]),
          fulfillmentType: 'DELIVERY',
          deliveryAddress: { line1: 'Kordon Boyu 12', district: 'Konak', city: 'İzmir' },
        },
        KEY,
      ),
      422,
      ErrorCode.MINIMUM_ORDER_NOT_MET,
    );
    expect(error.details).toEqual({
      minimumOrderShortfallMinor: ORDER_RULES.minDeliveryOrderMinor - 38_000,
    });
  });

  it('lets the guest track the order only with the matching e-mail', async () => {
    const { service, kleftiko } = setup();
    const { order } = await service.place(pickup([{ menuItemId: kleftiko.id, quantity: 1 }]), KEY);
    expect((await service.lookup({ code: order.code, email: 'ali@example.com' })).id).toBe(
      order.id,
    );
    await expectAppError(
      service.lookup({ code: order.code, email: 'x@example.com' }),
      404,
      ErrorCode.NOT_FOUND,
    );
  });
});

describe('OrderService.updateStatus', () => {
  it('follows the pickup workflow and blocks delivery-only steps', async () => {
    const { service, kleftiko } = setup();
    const { order } = await service.place(pickup([{ menuItemId: kleftiko.id, quantity: 1 }]), KEY);
    for (const status of ['CONFIRMED', 'PREPARING', 'READY'] as const) {
      expect((await service.updateStatus(order.id, { status })).status).toBe(status);
    }
    await expectAppError(
      service.updateStatus(order.id, { status: 'OUT_FOR_DELIVERY' }),
      409,
      ErrorCode.INVALID_STATUS_TRANSITION,
    );
    expect((await service.updateStatus(order.id, { status: 'COMPLETED' })).status).toBe(
      'COMPLETED',
    );
  });

  it('stores the cancellation reason', async () => {
    const { service, kleftiko } = setup();
    const { order } = await service.place(pickup([{ menuItemId: kleftiko.id, quantity: 1 }]), KEY);
    const cancelled = await service.updateStatus(order.id, {
      status: 'CANCELLED',
      cancellationReason: 'Kuzu bitti',
    });
    expect(cancelled.cancellationReason).toBe('Kuzu bitti');
  });
});
