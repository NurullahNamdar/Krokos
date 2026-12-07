import {
  HttpHeader,
  accessTokenResponseSchema,
  availabilitySchema,
  menuCategoryAdminSchema,
  menuItemAdminSchema,
  menuSchema,
  orderAdminSchema,
  orderQuoteSchema,
  orderSchema,
  reservationAdminSchema,
  reservationSchema,
  sessionUserSchema,
  staffMemberSchema,
  type Locale,
  type LoginInput,
  type MenuCategoryCreateInput,
  type MenuCategoryUpdate,
  type MenuItemCreateInput,
  type MenuItemUpdate,
  type OrderCreateInput,
  type OrderListQuery,
  type OrderLookup,
  type OrderQuoteRequest,
  type OrderStatusUpdate,
  type ReservationAdminUpdate,
  type ReservationCreateInput,
  type ReservationGuestCancel,
  type ReservationListQuery,
  type ReservationLookup,
  type StaffCreateInput,
} from '@krokos/shared';
import * as z from 'zod';

import { apiCommand, apiPage, apiRequest } from './api-client';

/** One function per endpoint; request/response shapes come from @krokos/shared. */

export const publicApi = {
  menu: (locale: Locale, signal?: AbortSignal) =>
    apiRequest('/menu', menuSchema, { query: { locale }, ...(signal ? { signal } : {}) }),

  availability: (date: string, partySize: number) =>
    apiRequest('/reservations/availability', availabilitySchema, { query: { date, partySize } }),
  createReservation: (input: ReservationCreateInput) =>
    apiRequest('/reservations', reservationSchema, { method: 'POST', body: input }),
  lookupReservation: (input: ReservationLookup) =>
    apiRequest('/reservations/lookup', reservationSchema, { method: 'POST', body: input }),
  cancelReservation: (input: ReservationGuestCancel) =>
    apiRequest('/reservations/cancel', reservationSchema, { method: 'POST', body: input }),

  quote: (input: OrderQuoteRequest, locale: Locale) =>
    apiRequest('/orders/quote', orderQuoteSchema, {
      method: 'POST',
      body: input,
      query: { locale },
    }),
  placeOrder: (input: OrderCreateInput, idempotencyKey: string) =>
    apiRequest('/orders', orderSchema, {
      method: 'POST',
      body: input,
      headers: { [HttpHeader.IDEMPOTENCY_KEY]: idempotencyKey },
    }),
  lookupOrder: (input: OrderLookup) =>
    apiRequest('/orders/lookup', orderSchema, { method: 'POST', body: input }),
};

export const authApi = {
  login: (input: LoginInput) =>
    apiRequest('/auth/login', accessTokenResponseSchema, { method: 'POST', body: input }),
  refresh: () => apiRequest('/auth/refresh', accessTokenResponseSchema, { method: 'POST' }),
  logout: () => apiCommand('/auth/logout', { method: 'POST' }),
  me: () => apiRequest('/auth/me', sessionUserSchema, { auth: true }),
};

const admin = { auth: true } as const;

export const adminApi = {
  categories: () => apiRequest('/admin/menu/categories', z.array(menuCategoryAdminSchema), admin),
  createCategory: (input: MenuCategoryCreateInput) =>
    apiRequest('/admin/menu/categories', menuCategoryAdminSchema, {
      ...admin,
      method: 'POST',
      body: input,
    }),
  updateCategory: (id: string, patch: MenuCategoryUpdate) =>
    apiRequest(`/admin/menu/categories/${id}`, menuCategoryAdminSchema, {
      ...admin,
      method: 'PATCH',
      body: patch,
    }),

  items: (includeArchived: boolean) =>
    apiRequest('/admin/menu/items', z.array(menuItemAdminSchema), {
      ...admin,
      query: { includeArchived: includeArchived ? 'true' : 'false' },
    }),
  createItem: (input: MenuItemCreateInput) =>
    apiRequest('/admin/menu/items', menuItemAdminSchema, { ...admin, method: 'POST', body: input }),
  updateItem: (id: string, patch: MenuItemUpdate) =>
    apiRequest(`/admin/menu/items/${id}`, menuItemAdminSchema, {
      ...admin,
      method: 'PATCH',
      body: patch,
    }),
  setAvailability: (id: string, isAvailable: boolean) =>
    apiRequest(`/admin/menu/items/${id}/availability`, menuItemAdminSchema, {
      ...admin,
      method: 'PATCH',
      body: { isAvailable },
    }),
  archiveItem: (id: string) =>
    apiRequest(`/admin/menu/items/${id}`, menuItemAdminSchema, { ...admin, method: 'DELETE' }),

  reservations: (query: Partial<ReservationListQuery>) =>
    apiPage('/admin/reservations', reservationAdminSchema, { ...admin, query: { ...query } }),
  updateReservation: (id: string, patch: ReservationAdminUpdate) =>
    apiRequest(`/admin/reservations/${id}`, reservationAdminSchema, {
      ...admin,
      method: 'PATCH',
      body: patch,
    }),

  orders: (query: Partial<OrderListQuery>) =>
    apiPage('/admin/orders', orderAdminSchema, { ...admin, query: { ...query } }),
  updateOrderStatus: (id: string, update: OrderStatusUpdate) =>
    apiRequest(`/admin/orders/${id}/status`, orderAdminSchema, {
      ...admin,
      method: 'PATCH',
      body: update,
    }),

  staff: () => apiRequest('/admin/staff', z.array(staffMemberSchema), admin),
  createStaff: (input: StaffCreateInput) =>
    apiRequest('/admin/staff', staffMemberSchema, { ...admin, method: 'POST', body: input }),
};
