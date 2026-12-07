import * as z from 'zod';

import { CURRENCY } from './constants.js';
import type { Locale } from './enums.js';
import { LOCALE_TAGS } from './i18n.js';
import { ValidationMessage as M } from './validation-messages.js';

/**
 * Money is always an integer number of minor units (kuruş: 1 ₺ = 100 kuruş).
 * Floating-point never touches an amount that is stored or charged; division
 * by 100 happens only inside {@link formatMoney}, for display.
 */

/** 1.000.000,00 ₺ — far above any real order, low enough to stay a safe integer after multiplication. */
export const MAX_MONEY_MINOR = 100_000_000;

export const moneyMinorSchema = z
  .int({ error: M.INVALID_PRICE })
  .min(0, { error: M.INVALID_PRICE })
  .max(MAX_MONEY_MINOR, { error: M.INVALID_PRICE });

export const currencySchema = z.literal(CURRENCY);

/**
 * Guards for the arithmetic below. They repeat the API's input validation on
 * purpose: the pricing function is the last line of defence, so a negative
 * quantity or an absurd amount can never lower or overflow a total even if a
 * caller forgot to validate.
 */
function assertAmount(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_MONEY_MINOR) {
    throw new RangeError(
      `${label} must be an integer between 0 and ${String(MAX_MONEY_MINOR)}, received ${String(value)}`,
    );
  }
}

function assertQuantity(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`quantity must be a non-negative integer, received ${String(value)}`);
  }
}

export function multiplyMoney(unitMinor: number, quantity: number): number {
  assertAmount(unitMinor, 'unitMinor');
  assertQuantity(quantity);
  const result = unitMinor * quantity;
  assertAmount(result, 'product');
  return result;
}

export function sumMoney(amountsMinor: readonly number[]): number {
  let total = 0;
  for (const amount of amountsMinor) {
    assertAmount(amount, 'amount');
    total += amount;
    assertAmount(total, 'total');
  }
  return total;
}

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer, received ${String(value)}`);
  }
}

const formatterCache = new Map<Locale, Intl.NumberFormat>();

/** Formats minor units for display, e.g. 125050 → "₺1.250,50" (tr) / "TRY 1,250.50" (en). */
export function formatMoney(amountMinor: number, locale: Locale): string {
  assertSafeInteger(amountMinor, 'amountMinor');
  let formatter = formatterCache.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE_TAGS[locale], {
      style: 'currency',
      currency: CURRENCY,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatterCache.set(locale, formatter);
  }
  return formatter.format(amountMinor / 100);
}
