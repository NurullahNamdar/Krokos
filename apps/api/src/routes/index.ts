import { UserRole } from '@krokos/shared';
import { Router } from 'express';

import type { AppContainer } from '../container.js';
import {
  createAdminMenuController,
  createAdminOrderController,
  createAdminReservationController,
  createAdminStaffController,
} from '../controllers/admin.controllers.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { createDocsController } from '../controllers/docs.controller.js';
import {
  createHealthController,
  createMenuController,
  createOrderController,
  createReservationController,
} from '../controllers/public.controllers.js';
import { authenticate, requireRole, requireTrustedOrigin } from '../middlewares/auth.js';
import type { RateLimiters } from '../middlewares/rate-limit.js';
import { docsContentSecurityPolicy } from '../middlewares/security.js';
import { buildOpenApiDocument } from '../openapi/document.js';

const { ADMIN, STAFF } = UserRole;

/** Routes under /api/v1. */
export function createApiRouter(container: AppContainer, limiters: RateLimiters): Router {
  const { services, config } = container;
  const router = Router();

  // ------------------------------------------------------------------ public
  const health = createHealthController(services.health);
  const menu = createMenuController(services.menu);
  const reservations = createReservationController(services.reservations);
  const orders = createOrderController(services.orders);

  router.get('/health', health.check);
  router.get('/menu', menu.getMenu);

  router.get('/reservations/availability', reservations.availability);
  router.post('/reservations', limiters.reservationCreate, reservations.create);
  router.post('/reservations/lookup', limiters.lookup, reservations.lookup);
  router.post('/reservations/cancel', limiters.lookup, reservations.cancel);

  router.post('/orders/quote', orders.quote);
  router.post('/orders', limiters.orderCreate, orders.place);
  router.post('/orders/lookup', limiters.lookup, orders.lookup);

  // -------------------------------------------------------------------- auth
  const auth = createAuthController(services.auth, { secure: config.COOKIE_SECURE });
  const requireAuth = authenticate(container.accessTokens);
  const sameSiteOnly = requireTrustedOrigin(config.CORS_ORIGINS);

  router.post('/auth/login', limiters.login, auth.login);
  router.post('/auth/refresh', limiters.refresh, sameSiteOnly, auth.refresh);
  router.post('/auth/logout', sameSiteOnly, auth.logout);
  router.get('/auth/me', requireAuth, auth.me);
  router.post('/auth/change-password', limiters.login, requireAuth, auth.changePassword);

  // ------------------------------------------------------------------- admin
  const admin = Router();
  const adminMenu = createAdminMenuController(services.menu);
  const adminReservations = createAdminReservationController(services.reservations);
  const adminOrders = createAdminOrderController(services.orders);
  const adminStaff = createAdminStaffController(services.auth);
  const staffOrAdmin = requireRole(STAFF, ADMIN);
  const adminOnly = requireRole(ADMIN);

  admin.use(requireAuth, staffOrAdmin);

  admin.get('/menu/categories', adminMenu.listCategories);
  admin.post('/menu/categories', adminOnly, adminMenu.createCategory);
  admin.patch('/menu/categories/:id', adminOnly, adminMenu.updateCategory);
  admin.get('/menu/items', adminMenu.listItems);
  admin.post('/menu/items', adminOnly, adminMenu.createItem);
  admin.patch('/menu/items/:id', adminOnly, adminMenu.updateItem);
  admin.patch('/menu/items/:id/availability', adminMenu.setAvailability);
  admin.delete('/menu/items/:id', adminOnly, adminMenu.archiveItem);

  admin.get('/reservations', adminReservations.list);
  admin.get('/reservations/:id', adminReservations.get);
  admin.patch('/reservations/:id', adminReservations.update);

  admin.get('/orders', adminOrders.list);
  admin.get('/orders/:id', adminOrders.get);
  admin.patch('/orders/:id/status', adminOrders.updateStatus);

  admin.get('/staff', adminOnly, adminStaff.list);
  admin.post('/staff', adminOnly, adminStaff.create);

  router.use('/admin', admin);
  return router;
}

/** Routes under /api/docs. */
export function createDocsRouter(container: AppContainer): Router {
  const docs = createDocsController(
    buildOpenApiDocument({ version: container.config.APP_VERSION }),
  );
  const router = Router();
  router.use(docsContentSecurityPolicy());
  router.get('/', docs.page);
  router.get('/init.js', docs.init);
  router.get('/openapi.json', docs.spec);
  router.get('/assets/:file', docs.asset);
  return router;
}
