import { describe, expect, it } from 'vitest';

import { ORDER_RULES } from './constants.js';
import { FulfillmentType } from './enums.js';
import { calculateOrderTotals } from './pricing.js';

const kleftiko = { unitPriceMinor: 125_000, quantity: 2 };
const fava = { unitPriceMinor: 38_000, quantity: 1 };

describe('calculateOrderTotals', () => {
  it('adds line totals in integer kuruş with no delivery fee for pickup', () => {
    expect(calculateOrderTotals([kleftiko, fava], FulfillmentType.PICKUP)).toEqual({
      subtotalMinor: 288_000,
      deliveryFeeMinor: 0,
      totalMinor: 288_000,
      minimumOrderShortfallMinor: 0,
    });
  });

  it('charges the delivery fee below the free-delivery threshold', () => {
    const totals = calculateOrderTotals(
      [{ unitPriceMinor: 70_000, quantity: 1 }],
      FulfillmentType.DELIVERY,
    );
    expect(totals).toEqual({
      subtotalMinor: 70_000,
      deliveryFeeMinor: ORDER_RULES.deliveryFeeMinor,
      totalMinor: 70_000 + ORDER_RULES.deliveryFeeMinor,
      minimumOrderShortfallMinor: 0,
    });
  });

  it('delivers free from exactly the threshold', () => {
    const atThreshold = [{ unitPriceMinor: ORDER_RULES.freeDeliveryThresholdMinor, quantity: 1 }];
    const below = [{ unitPriceMinor: ORDER_RULES.freeDeliveryThresholdMinor - 1, quantity: 1 }];
    expect(calculateOrderTotals(atThreshold, FulfillmentType.DELIVERY).deliveryFeeMinor).toBe(0);
    expect(calculateOrderTotals(below, FulfillmentType.DELIVERY).deliveryFeeMinor).toBe(
      ORDER_RULES.deliveryFeeMinor,
    );
  });

  it('reports the shortfall to the delivery minimum instead of rounding it away', () => {
    const totals = calculateOrderTotals(
      [{ unitPriceMinor: 38_050, quantity: 1 }],
      FulfillmentType.DELIVERY,
    );
    expect(totals.minimumOrderShortfallMinor).toBe(ORDER_RULES.minDeliveryOrderMinor - 38_050);
  });

  it('uses the rules it is given (e.g. a campaign without delivery fee)', () => {
    const rules = { ...ORDER_RULES, deliveryFeeMinor: 0, minDeliveryOrderMinor: 0 };
    expect(calculateOrderTotals([fava], FulfillmentType.DELIVERY, rules)).toMatchObject({
      deliveryFeeMinor: 0,
      totalMinor: 38_000,
      minimumOrderShortfallMinor: 0,
    });
  });

  it('never produces fractions: kuruş stay integers for any basket', () => {
    for (let unit = 1; unit < 5_000; unit += 137) {
      for (const quantity of [1, 3, 7, 20]) {
        const { subtotalMinor, totalMinor } = calculateOrderTotals(
          [{ unitPriceMinor: unit, quantity }, fava],
          FulfillmentType.DELIVERY,
        );
        expect(Number.isInteger(subtotalMinor) && Number.isInteger(totalMinor)).toBe(true);
        expect(subtotalMinor).toBe(unit * quantity + 38_000);
      }
    }
  });

  it('refuses amounts that are not safe money values', () => {
    expect(() =>
      calculateOrderTotals([{ unitPriceMinor: 0.5, quantity: 1 }], FulfillmentType.PICKUP),
    ).toThrow();
    expect(() =>
      calculateOrderTotals([{ unitPriceMinor: 100, quantity: -1 }], FulfillmentType.PICKUP),
    ).toThrow();
    expect(() =>
      calculateOrderTotals([{ unitPriceMinor: 90_000_000, quantity: 20 }], FulfillmentType.PICKUP),
    ).toThrow();
  });

  it('returns zero totals for an empty basket with the full minimum as shortfall', () => {
    expect(calculateOrderTotals([], FulfillmentType.DELIVERY)).toEqual({
      subtotalMinor: 0,
      deliveryFeeMinor: ORDER_RULES.deliveryFeeMinor,
      totalMinor: ORDER_RULES.deliveryFeeMinor,
      minimumOrderShortfallMinor: ORDER_RULES.minDeliveryOrderMinor,
    });
  });
});
