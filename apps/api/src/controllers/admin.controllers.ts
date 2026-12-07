import {
  idParamsSchema,
  menuCategoryCreateSchema,
  menuCategoryUpdateSchema,
  menuItemAvailabilitySchema,
  menuItemCreateSchema,
  menuItemListQuerySchema,
  menuItemUpdateSchema,
  orderListQuerySchema,
  orderStatusUpdateSchema,
  reservationAdminUpdateSchema,
  reservationListQuerySchema,
  staffCreateSchema,
} from '@krokos/shared';
import type { RequestHandler } from 'express';

import { sendData, sendPage } from '../lib/http.js';
import { parseBody, parseParams, parseQuery } from '../middlewares/validate.js';
import type { AuthService } from '../services/auth.service.js';
import type { MenuService } from '../services/menu.service.js';
import type { OrderService } from '../services/order.service.js';
import type { ReservationService } from '../services/reservation.service.js';

export function createAdminMenuController(menu: MenuService) {
  const listCategories: RequestHandler = async (_req, res) => {
    sendData(res, 200, await menu.listCategories());
  };
  const createCategory: RequestHandler = async (req, res) => {
    sendData(res, 201, await menu.createCategory(parseBody(menuCategoryCreateSchema, req)));
  };
  const updateCategory: RequestHandler = async (req, res) => {
    const { id } = parseParams(idParamsSchema, req);
    sendData(res, 200, await menu.updateCategory(id, parseBody(menuCategoryUpdateSchema, req)));
  };
  const listItems: RequestHandler = async (req, res) => {
    sendData(res, 200, await menu.listItems(parseQuery(menuItemListQuerySchema, req)));
  };
  const createItem: RequestHandler = async (req, res) => {
    sendData(res, 201, await menu.createItem(parseBody(menuItemCreateSchema, req)));
  };
  const updateItem: RequestHandler = async (req, res) => {
    const { id } = parseParams(idParamsSchema, req);
    sendData(res, 200, await menu.updateItem(id, parseBody(menuItemUpdateSchema, req)));
  };
  const setAvailability: RequestHandler = async (req, res) => {
    const { id } = parseParams(idParamsSchema, req);
    const { isAvailable } = parseBody(menuItemAvailabilitySchema, req);
    sendData(res, 200, await menu.setAvailability(id, isAvailable));
  };
  const archiveItem: RequestHandler = async (req, res) => {
    const { id } = parseParams(idParamsSchema, req);
    sendData(res, 200, await menu.archiveItem(id));
  };
  return {
    listCategories,
    createCategory,
    updateCategory,
    listItems,
    createItem,
    updateItem,
    setAvailability,
    archiveItem,
  };
}

export function createAdminReservationController(reservations: ReservationService) {
  const list: RequestHandler = async (req, res) => {
    sendPage(res, await reservations.list(parseQuery(reservationListQuerySchema, req)));
  };
  const get: RequestHandler = async (req, res) => {
    sendData(res, 200, await reservations.get(parseParams(idParamsSchema, req).id));
  };
  const update: RequestHandler = async (req, res) => {
    const { id } = parseParams(idParamsSchema, req);
    sendData(res, 200, await reservations.update(id, parseBody(reservationAdminUpdateSchema, req)));
  };
  return { list, get, update };
}

export function createAdminOrderController(orders: OrderService) {
  const list: RequestHandler = async (req, res) => {
    sendPage(res, await orders.list(parseQuery(orderListQuerySchema, req)));
  };
  const get: RequestHandler = async (req, res) => {
    sendData(res, 200, await orders.get(parseParams(idParamsSchema, req).id));
  };
  const updateStatus: RequestHandler = async (req, res) => {
    const { id } = parseParams(idParamsSchema, req);
    sendData(res, 200, await orders.updateStatus(id, parseBody(orderStatusUpdateSchema, req)));
  };
  return { list, get, updateStatus };
}

export function createAdminStaffController(auth: AuthService) {
  const list: RequestHandler = async (_req, res) => {
    sendData(res, 200, await auth.listStaff());
  };
  const create: RequestHandler = async (req, res) => {
    sendData(res, 201, await auth.createStaff(parseBody(staffCreateSchema, req)));
  };
  return { list, create };
}
