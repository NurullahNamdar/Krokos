import {
  HttpHeader,
  availabilityQuerySchema,
  idempotencyKeySchema,
  localeSchema,
  menuQuerySchema,
  negotiateLocale,
  orderCreateSchema,
  orderLookupSchema,
  orderQuoteRequestSchema,
  reservationCreateSchema,
  reservationGuestCancelSchema,
  reservationLookupSchema,
  type Locale,
} from '@krokos/shared';
import type { Request, RequestHandler } from 'express';
import * as z from 'zod';

import { sendData } from '../lib/http.js';
import { parseBody, parseHeader, parseQuery } from '../middlewares/validate.js';
import type { HealthService } from '../services/health.service.js';
import type { MenuService } from '../services/menu.service.js';
import type { OrderService } from '../services/order.service.js';
import type { ReservationService } from '../services/reservation.service.js';

const localeQuerySchema = z.object({ locale: localeSchema.optional() });

/** `?locale=` wins, then `Accept-Language`, then Turkish. */
function requestLocale(req: Request, explicit: Locale | undefined): Locale {
  return explicit ?? negotiateLocale(req.get('accept-language'));
}

export function createHealthController(health: HealthService) {
  const check: RequestHandler = async (_req, res) => {
    const report = await health.check();
    sendData(res, report.httpStatus, report.body);
  };
  return { check };
}

export function createMenuController(menu: MenuService) {
  const getMenu: RequestHandler = async (req, res) => {
    const query = parseQuery(menuQuerySchema, req);
    const locale = requestLocale(req, query.locale);
    const { menu: body, source } = await menu.getPublicMenu(locale);
    res.set({
      // Shared caches may keep the public menu briefly; edits invalidate Redis immediately.
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      'Content-Language': locale,
      Vary: 'Accept-Language',
      'X-Cache': source === 'cache' ? 'HIT' : 'MISS',
    });
    sendData(res, 200, body);
  };
  return { getMenu };
}

export function createReservationController(reservations: ReservationService) {
  const availability: RequestHandler = async (req, res) => {
    const query = parseQuery(availabilityQuerySchema, req);
    sendData(res, 200, await reservations.getAvailability(query.date, query.partySize));
  };

  const create: RequestHandler = async (req, res) => {
    const input = parseBody(reservationCreateSchema, req);
    sendData(res, 201, await reservations.create(input));
  };

  const lookup: RequestHandler = async (req, res) => {
    sendData(res, 200, await reservations.lookup(parseBody(reservationLookupSchema, req)));
  };

  const cancel: RequestHandler = async (req, res) => {
    sendData(
      res,
      200,
      await reservations.cancelByGuest(parseBody(reservationGuestCancelSchema, req)),
    );
  };

  return { availability, create, lookup, cancel };
}

export function createOrderController(orders: OrderService) {
  const quote: RequestHandler = async (req, res) => {
    const input = parseBody(orderQuoteRequestSchema, req);
    const { locale } = parseQuery(localeQuerySchema, req);
    sendData(res, 200, await orders.quote(input, requestLocale(req, locale)));
  };

  const place: RequestHandler = async (req, res) => {
    const idempotencyKey = parseHeader(idempotencyKeySchema, req, HttpHeader.IDEMPOTENCY_KEY);
    const input = parseBody(orderCreateSchema, req);
    const { order, replayed } = await orders.place(input, idempotencyKey);
    if (replayed) {
      res.setHeader('Idempotent-Replayed', 'true');
    }
    sendData(res, replayed ? 200 : 201, order);
  };

  const lookup: RequestHandler = async (req, res) => {
    sendData(res, 200, await orders.lookup(parseBody(orderLookupSchema, req)));
  };

  return { quote, place, lookup };
}
