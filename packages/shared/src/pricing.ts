import { ORDER_RULES, type OrderRules } from './constants.js';
import { FulfillmentType } from './enums.js';
import { multiplyMoney, sumMoney } from './money.js';

export interface PricedLineInput {
  /** Unit price in minor units, read from the database — never from the client. */
  readonly unitPriceMinor: number;
  readonly quantity: number;
}

export interface OrderTotals {
  readonly subtotalMinor: number;
  readonly deliveryFeeMinor: number;
  readonly totalMinor: number;
  /** How much more the guest must add to reach the minimum order (0 when met). */
  readonly minimumOrderShortfallMinor: number;
}

type PricingRules = Pick<
  OrderRules,
  | 'deliveryFeeMinor'
  | 'freeDeliveryThresholdMinor'
  | 'minDeliveryOrderMinor'
  | 'minPickupOrderMinor'
>;

/**
 * The single pricing function. The API calls it with prices loaded from the
 * database to produce the amounts it stores and returns; the web app may call it
 * only to preview a basket, and always replaces the preview with the API's quote.
 */
export function calculateOrderTotals(
  lines: readonly PricedLineInput[],
  fulfillmentType: FulfillmentType,
  rules: PricingRules = ORDER_RULES,
): OrderTotals {
  const subtotalMinor = sumMoney(
    lines.map((line) => multiplyMoney(line.unitPriceMinor, line.quantity)),
  );

  let deliveryFeeMinor: number;
  let minimumOrderMinor: number;
  switch (fulfillmentType) {
    case FulfillmentType.DELIVERY:
      deliveryFeeMinor =
        subtotalMinor >= rules.freeDeliveryThresholdMinor ? 0 : rules.deliveryFeeMinor;
      minimumOrderMinor = rules.minDeliveryOrderMinor;
      break;
    case FulfillmentType.PICKUP:
      deliveryFeeMinor = 0;
      minimumOrderMinor = rules.minPickupOrderMinor;
      break;
  }

  return {
    subtotalMinor,
    deliveryFeeMinor,
    totalMinor: sumMoney([subtotalMinor, deliveryFeeMinor]),
    minimumOrderShortfallMinor: Math.max(0, minimumOrderMinor - subtotalMinor),
  };
}
