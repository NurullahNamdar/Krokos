import * as z from 'zod';

import { ORDER_RULES } from '../constants.js';
import {
  FulfillmentType,
  OrderStatus,
  fulfillmentTypeSchema,
  localeSchema,
  orderStatusSchema,
} from '../enums.js';
import { currencySchema, moneyMinorSchema } from '../money.js';
import {
  consentShape,
  emailSchema,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  multiLineTextSchema,
  paginationQuerySchema,
  singleLineTextSchema,
} from '../primitives.js';
import { orderCodeSchema } from '../public-codes.js';
import { ValidationMessage as M } from '../validation-messages.js';
import { contactDetailsSchema } from './contact.js';

/*
 * SECURITY CONTRACT
 * Order input carries only *what* the guest wants (menu item ids, quantities,
 * notes). Every object is strict, so a client that sends `price`, `total`,
 * `discount`, `status` or any other unexpected key gets a 400 instead of having
 * it silently ignored. Prices and totals are computed by the API from the
 * database via `calculateOrderTotals`.
 */

/* ================================================================ Input */

export const orderLineInputSchema = z.strictObject({
  menuItemId: idSchema,
  quantity: z
    .int({ error: M.INVALID_QUANTITY })
    .min(1, { error: M.INVALID_QUANTITY })
    .max(ORDER_RULES.maxQuantityPerLine, { error: M.INVALID_QUANTITY }),
  note: singleLineTextSchema({ max: ORDER_RULES.lineNoteMaxLength }).optional(),
});
export type OrderLineInput = z.output<typeof orderLineInputSchema>;

/** Key under which two basket lines count as "the same line". */
export function orderLineKey(line: {
  readonly menuItemId: string;
  readonly note?: string | undefined;
}) {
  return `${line.menuItemId}\u0000${line.note ?? ''}`;
}

/**
 * The same dish may appear twice only with different notes
 * ("1× kleftiko", "1× kleftiko — no onion"); identical lines must be merged.
 */
export const orderLinesSchema = z
  .array(orderLineInputSchema)
  .min(1, { error: M.EMPTY_ORDER })
  .max(ORDER_RULES.maxLineItems, { error: M.TOO_MANY_ITEMS })
  .refine((lines) => new Set(lines.map(orderLineKey)).size === lines.length, {
    error: M.DUPLICATE_ORDER_LINE,
  });

/** Turkish postcodes are five digits. */
export const TR_POSTAL_CODE_REGEX = /^\d{5}$/;

export const deliveryAddressSchema = z.strictObject({
  line1: singleLineTextSchema({ min: 5, max: 120 }),
  line2: singleLineTextSchema({ max: 120 }).optional(),
  district: singleLineTextSchema({ min: 2, max: 60 }),
  city: singleLineTextSchema({ min: 2, max: 60 }),
  postalCode: z
    .string()
    .trim()
    .regex(TR_POSTAL_CODE_REGEX, { error: M.INVALID_POSTAL_CODE })
    .optional(),
  directions: multiLineTextSchema({ max: 200 }).optional(),
});
export type DeliveryAddressInput = z.input<typeof deliveryAddressSchema>;
export type DeliveryAddress = z.output<typeof deliveryAddressSchema>;

const orderCommonShape = {
  items: orderLinesSchema,
  customer: contactDetailsSchema,
  notes: multiLineTextSchema({ max: ORDER_RULES.orderNoteMaxLength }).optional(),
  locale: localeSchema,
  ...consentShape,
};

/**
 * POST /orders — discriminated on `fulfillmentType`, so a delivery address is
 * required for DELIVERY and rejected (strict object) for PICKUP.
 * Send a UUID in the `Idempotency-Key` header to make retries safe.
 */
export const orderCreateSchema = z.discriminatedUnion('fulfillmentType', [
  z.strictObject({
    fulfillmentType: z.literal(FulfillmentType.PICKUP),
    ...orderCommonShape,
  }),
  z.strictObject({
    fulfillmentType: z.literal(FulfillmentType.DELIVERY),
    ...orderCommonShape,
    deliveryAddress: deliveryAddressSchema,
  }),
]);
export type OrderCreateInput = z.input<typeof orderCreateSchema>;
export type OrderCreate = z.output<typeof orderCreateSchema>;

/** POST /orders/quote — server-side pricing for the basket before checkout. */
export const orderQuoteRequestSchema = z.strictObject({
  fulfillmentType: fulfillmentTypeSchema,
  items: orderLinesSchema,
});
export type OrderQuoteRequest = z.output<typeof orderQuoteRequestSchema>;

/** Value of the `Idempotency-Key` request header. */
export const idempotencyKeySchema = z.uuid();

export const orderLookupSchema = z.strictObject({
  code: orderCodeSchema,
  email: emailSchema,
});
export type OrderLookup = z.output<typeof orderLookupSchema>;

/* =============================================================== Output */

export const pricedOrderLineSchema = z.object({
  menuItemId: idSchema,
  /** Dish name in the order's locale, frozen at the time of ordering. */
  name: z.string(),
  unitPriceMinor: moneyMinorSchema,
  quantity: z.int().min(1),
  lineTotalMinor: moneyMinorSchema,
  note: z.string().nullable(),
});
export type PricedOrderLine = z.infer<typeof pricedOrderLineSchema>;

const totalsShape = {
  currency: currencySchema,
  subtotalMinor: moneyMinorSchema,
  deliveryFeeMinor: moneyMinorSchema,
  totalMinor: moneyMinorSchema,
};

export const orderQuoteSchema = z.object({
  fulfillmentType: fulfillmentTypeSchema,
  items: z.array(pricedOrderLineSchema),
  ...totalsShape,
  minimumOrderShortfallMinor: moneyMinorSchema,
  /** Requested dishes that are no longer available; the basket must drop them. */
  unavailableMenuItemIds: z.array(idSchema),
  acceptingOrders: z.boolean(),
});
export type OrderQuote = z.infer<typeof orderQuoteSchema>;

export const deliveryAddressResponseSchema = z.object({
  line1: z.string(),
  line2: z.string().nullable(),
  district: z.string(),
  city: z.string(),
  postalCode: z.string().nullable(),
  directions: z.string().nullable(),
});
export type DeliveryAddressResponse = z.infer<typeof deliveryAddressResponseSchema>;

/** What a guest sees about their order. */
export const orderSchema = z.object({
  id: idSchema,
  code: z.string(),
  status: orderStatusSchema,
  fulfillmentType: fulfillmentTypeSchema,
  items: z.array(pricedOrderLineSchema),
  ...totalsShape,
  customerName: z.string(),
  deliveryAddress: deliveryAddressResponseSchema.nullable(),
  notes: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type Order = z.infer<typeof orderSchema>;

/* ================================================================ Admin */

export const orderAdminSchema = orderSchema.extend({
  customerEmail: z.string(),
  customerPhone: z.string(),
  locale: localeSchema,
  marketingOptIn: z.boolean(),
  cancellationReason: z.string().nullable(),
});
export type OrderAdmin = z.infer<typeof orderAdminSchema>;

export const orderListQuerySchema = paginationQuerySchema
  .extend({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    status: orderStatusSchema.optional(),
    fulfillmentType: fulfillmentTypeSchema.optional(),
    search: z.string().trim().max(80).optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    error: M.INVALID_DATE_RANGE,
    path: ['to'],
  });
export type OrderListQuery = z.output<typeof orderListQuerySchema>;

/** PATCH /admin/orders/:id/status — the API checks the move against the state machine. */
export const orderStatusUpdateSchema = z
  .strictObject({
    status: orderStatusSchema,
    cancellationReason: multiLineTextSchema({ max: 300 }).optional(),
  })
  .refine(
    (update) => update.status !== OrderStatus.CANCELLED || update.cancellationReason !== undefined,
    { error: M.CANCELLATION_REASON_REQUIRED, path: ['cancellationReason'] },
  );
export type OrderStatusUpdate = z.output<typeof orderStatusUpdateSchema>;
