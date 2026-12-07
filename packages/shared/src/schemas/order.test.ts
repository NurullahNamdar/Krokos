import { describe, expect, it } from 'vitest';

import { ORDER_RULES } from '../constants.js';
import { issueCodes, issueMessages } from '../test-utils.js';
import { ValidationMessage } from '../validation-messages.js';
import {
  orderCreateSchema,
  orderQuoteRequestSchema,
  orderStatusUpdateSchema,
  orderListQuerySchema,
} from './order.js';

const KLEFTIKO = '0b8f4d5e-3c1a-4f2b-9e7d-6a5c4b3a2f10';
const FAVA = '1c9e5f6a-4d2b-4a3c-8f8e-7b6d5c4b3a21';

const customer = {
  fullName: 'Eleni Papadopoulou',
  email: 'Eleni@Example.com',
  phone: '0532 123 45 67',
};

const pickup = {
  fulfillmentType: 'PICKUP',
  items: [
    { menuItemId: KLEFTIKO, quantity: 2 },
    { menuItemId: FAVA, quantity: 1, note: 'Ekstra kapari' },
  ],
  customer,
  locale: 'el',
  acceptPrivacyNotice: true,
} as const;

const address = {
  line1: 'Kordon Boyu Cad. No: 12',
  district: 'Konak',
  city: 'İzmir',
  postalCode: '35210',
};

describe('orderCreateSchema', () => {
  it('parses a pickup order and normalises contact details', () => {
    const order = orderCreateSchema.parse(pickup);
    expect(order.fulfillmentType).toBe('PICKUP');
    expect(order.customer.email).toBe('eleni@example.com');
    expect(order.customer.phone).toBe('+905321234567');
    expect(order.marketingOptIn).toBe(false);
  });

  it.each(['price', 'unitPriceMinor', 'total', 'discount', 'status'])(
    'rejects a client-supplied %s on the order',
    (key) => {
      const result = orderCreateSchema.safeParse({ ...pickup, [key]: 0 });
      expect(issueCodes(result)).toContain('unrecognized_keys');
    },
  );

  it('rejects a client-supplied price on a line', () => {
    const result = orderCreateSchema.safeParse({
      ...pickup,
      items: [{ menuItemId: KLEFTIKO, quantity: 1, unitPriceMinor: 1 }],
    });
    expect(result.success).toBe(false);
    expect(issueCodes(result)).toContain('unrecognized_keys');
  });

  it('requires a delivery address for delivery', () => {
    const result = orderCreateSchema.safeParse({ ...pickup, fulfillmentType: 'DELIVERY' });
    expect(Object.keys(issueMessages(result))).toContain('deliveryAddress');
  });

  it('accepts delivery with an address', () => {
    const order = orderCreateSchema.parse({
      ...pickup,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: address,
    });
    expect(order.fulfillmentType === 'DELIVERY' && order.deliveryAddress.city).toBe('İzmir');
  });

  it('rejects an address on a pickup order', () => {
    const result = orderCreateSchema.safeParse({ ...pickup, deliveryAddress: address });
    expect(issueCodes(result)).toContain('unrecognized_keys');
  });

  it('rejects an unknown fulfillment type', () => {
    expect(orderCreateSchema.safeParse({ ...pickup, fulfillmentType: 'DINE_IN' }).success).toBe(
      false,
    );
  });

  it('requires the privacy notice to be accepted', () => {
    const result = orderCreateSchema.safeParse({ ...pickup, acceptPrivacyNotice: false });
    expect(issueMessages(result)['acceptPrivacyNotice']).toEqual([
      ValidationMessage.PRIVACY_NOTICE_REQUIRED,
    ]);
  });

  it('rejects an empty basket', () => {
    const result = orderCreateSchema.safeParse({ ...pickup, items: [] });
    expect(issueMessages(result)['items']).toEqual([ValidationMessage.EMPTY_ORDER]);
  });

  it('rejects identical duplicate lines but allows the same dish with different notes', () => {
    const duplicate = orderCreateSchema.safeParse({
      ...pickup,
      items: [
        { menuItemId: KLEFTIKO, quantity: 1 },
        { menuItemId: KLEFTIKO, quantity: 2 },
      ],
    });
    expect(issueMessages(duplicate)['items']).toEqual([ValidationMessage.DUPLICATE_ORDER_LINE]);

    const distinct = orderCreateSchema.safeParse({
      ...pickup,
      items: [
        { menuItemId: KLEFTIKO, quantity: 1 },
        { menuItemId: KLEFTIKO, quantity: 1, note: 'Soğansız' },
      ],
    });
    expect(distinct.success).toBe(true);
  });

  it.each([0, -1, 1.5, ORDER_RULES.maxQuantityPerLine + 1])('rejects quantity %d', (quantity) => {
    const result = orderCreateSchema.safeParse({
      ...pickup,
      items: [{ menuItemId: KLEFTIKO, quantity }],
    });
    expect(issueMessages(result)['items.0.quantity']).toEqual([ValidationMessage.INVALID_QUANTITY]);
  });

  it('rejects non-UUID menu item ids', () => {
    const result = orderCreateSchema.safeParse({
      ...pickup,
      items: [{ menuItemId: "1' OR '1'='1", quantity: 1 }],
    });
    expect(issueMessages(result)['items.0.menuItemId']).toEqual([ValidationMessage.INVALID_ID]);
  });

  it('caps the number of lines', () => {
    const items = Array.from({ length: ORDER_RULES.maxLineItems + 1 }, (_, index) => ({
      menuItemId: KLEFTIKO,
      quantity: 1,
      note: `#${index}`,
    }));
    const result = orderCreateSchema.safeParse({ ...pickup, items });
    expect(issueMessages(result)['items']).toContain(ValidationMessage.TOO_MANY_ITEMS);
  });

  it('validates the postal code format', () => {
    const result = orderCreateSchema.safeParse({
      ...pickup,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: { ...address, postalCode: '3521' },
    });
    expect(issueMessages(result)['deliveryAddress.postalCode']).toEqual([
      ValidationMessage.INVALID_POSTAL_CODE,
    ]);
  });
});

describe('orderQuoteRequestSchema', () => {
  it('accepts only fulfillment type and lines', () => {
    expect(
      orderQuoteRequestSchema.safeParse({ fulfillmentType: 'DELIVERY', items: pickup.items })
        .success,
    ).toBe(true);
    expect(
      orderQuoteRequestSchema.safeParse({
        fulfillmentType: 'DELIVERY',
        items: pickup.items,
        deliveryFeeMinor: 0,
      }).success,
    ).toBe(false);
  });
});

describe('orderStatusUpdateSchema', () => {
  it('requires a reason when cancelling', () => {
    const result = orderStatusUpdateSchema.safeParse({ status: 'CANCELLED' });
    expect(issueMessages(result)['cancellationReason']).toEqual([
      ValidationMessage.CANCELLATION_REASON_REQUIRED,
    ]);
    expect(
      orderStatusUpdateSchema.safeParse({
        status: 'CANCELLED',
        cancellationReason: 'Malzeme bitti',
      }).success,
    ).toBe(true);
  });

  it('accepts other statuses without a reason', () => {
    expect(orderStatusUpdateSchema.safeParse({ status: 'PREPARING' }).success).toBe(true);
  });
});

describe('orderListQuerySchema', () => {
  it('rejects an inverted date range', () => {
    const result = orderListQuerySchema.safeParse({ from: '2026-12-10', to: '2026-12-01' });
    expect(issueMessages(result)['to']).toEqual([ValidationMessage.INVALID_DATE_RANGE]);
  });
});
