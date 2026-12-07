import { describe, expect, it } from 'vitest';

import { ORDER_RULES } from './constants.js';
import { FulfillmentType } from './enums.js';
import {
  MAX_MONEY_MINOR,
  formatMoney,
  moneyMinorSchema,
  multiplyMoney,
  sumMoney,
} from './money.js';
import { calculateOrderTotals } from './pricing.js';

/** Intl uses NBSP / narrow NBSP between amount and currency; compare on plain spaces. */
const plain = (value: string) => value.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats kuruş per locale', () => {
    expect(plain(formatMoney(125_050, 'tr'))).toBe('₺1.250,50');
    expect(plain(formatMoney(125_050, 'en'))).toBe('TRY 1,250.50');
    expect(plain(formatMoney(125_050, 'el'))).toBe('1.250,50 TRY');
  });

  it('always shows two decimals', () => {
    expect(plain(formatMoney(4_900, 'tr'))).toBe('₺49,00');
  });

  it('refuses non-integer amounts', () => {
    expect(() => formatMoney(10.5, 'tr')).toThrow(RangeError);
  });
});

describe('integer arithmetic', () => {
  it('multiplies and sums exactly', () => {
    expect(multiplyMoney(32_000, 3)).toBe(96_000);
    expect(sumMoney([96_000, 18_550, 7_500])).toBe(122_050);
    expect(sumMoney([])).toBe(0);
  });

  it('throws instead of losing precision', () => {
    expect(() => multiplyMoney(Number.MAX_SAFE_INTEGER, 2)).toThrow(RangeError);
    expect(() => sumMoney([0.1, 0.2])).toThrow(RangeError);
  });
});

describe('moneyMinorSchema', () => {
  it('accepts only non-negative integers up to the cap', () => {
    expect(moneyMinorSchema.safeParse(0).success).toBe(true);
    expect(moneyMinorSchema.safeParse(MAX_MONEY_MINOR).success).toBe(true);
    expect(moneyMinorSchema.safeParse(MAX_MONEY_MINOR + 1).success).toBe(false);
    expect(moneyMinorSchema.safeParse(-1).success).toBe(false);
    expect(moneyMinorSchema.safeParse(12.5).success).toBe(false);
    expect(moneyMinorSchema.safeParse('1000').success).toBe(false);
  });
});

describe('calculateOrderTotals', () => {
  const basket = [
    { unitPriceMinor: 32_000, quantity: 2 }, // 2 × kleftiko
    { unitPriceMinor: 18_500, quantity: 1 }, // 1 × fava
  ];

  it('charges no delivery fee for pickup', () => {
    expect(calculateOrderTotals(basket, FulfillmentType.PICKUP)).toEqual({
      subtotalMinor: 82_500,
      deliveryFeeMinor: 0,
      totalMinor: 82_500,
      minimumOrderShortfallMinor: 0,
    });
  });

  it('adds the delivery fee below the free-delivery threshold', () => {
    expect(calculateOrderTotals(basket, FulfillmentType.DELIVERY)).toEqual({
      subtotalMinor: 82_500,
      deliveryFeeMinor: ORDER_RULES.deliveryFeeMinor,
      totalMinor: 82_500 + ORDER_RULES.deliveryFeeMinor,
      minimumOrderShortfallMinor: 0,
    });
  });

  it('waives the delivery fee exactly at the threshold', () => {
    const lines = [{ unitPriceMinor: ORDER_RULES.freeDeliveryThresholdMinor, quantity: 1 }];
    expect(calculateOrderTotals(lines, FulfillmentType.DELIVERY).deliveryFeeMinor).toBe(0);
  });

  it('reports the shortfall against the delivery minimum', () => {
    const lines = [{ unitPriceMinor: 50_000, quantity: 1 }];
    const totals = calculateOrderTotals(lines, FulfillmentType.DELIVERY);
    expect(totals.minimumOrderShortfallMinor).toBe(ORDER_RULES.minDeliveryOrderMinor - 50_000);
  });

  it('honours injected rules', () => {
    const totals = calculateOrderTotals(basket, FulfillmentType.DELIVERY, {
      deliveryFeeMinor: 1_000,
      freeDeliveryThresholdMinor: 1_000_000,
      minDeliveryOrderMinor: 100_000,
      minPickupOrderMinor: 0,
    });
    expect(totals).toEqual({
      subtotalMinor: 82_500,
      deliveryFeeMinor: 1_000,
      totalMinor: 83_500,
      minimumOrderShortfallMinor: 17_500,
    });
  });
});
