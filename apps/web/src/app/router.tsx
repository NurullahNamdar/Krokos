import { lazy } from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router';

import { AdminLayout, AdminLoginPage, AdminRoot } from '../admin/AdminShell';
import { SiteLayout } from '../components/layout';
import { CartPage } from '../pages/CartPage';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage, PrivacyPage, RouteErrorPage, VisitPage } from '../pages/InfoPages';
import { OrderTrackPage, ReservationManagePage } from '../pages/LookupPages';
import { MenuPage } from '../pages/MenuPage';
import { ReservationPage } from '../pages/ReservationPage';

// Staff screens are split into their own chunks: guests never download them.
const AdminDashboardPage = lazy(() =>
  import('../admin/OperationsPages').then((module) => ({ default: module.AdminDashboardPage })),
);
const AdminOrdersPage = lazy(() =>
  import('../admin/OperationsPages').then((module) => ({ default: module.AdminOrdersPage })),
);
const AdminReservationsPage = lazy(() =>
  import('../admin/OperationsPages').then((module) => ({ default: module.AdminReservationsPage })),
);
const AdminMenuPage = lazy(() =>
  import('../admin/CatalogPages').then((module) => ({ default: module.AdminMenuPage })),
);
const AdminStaffPage = lazy(() =>
  import('../admin/CatalogPages').then((module) => ({ default: module.AdminStaffPage })),
);

const router = createBrowserRouter([
  {
    element: <SiteLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'menu', element: <MenuPage /> },
      { path: 'reservation', element: <ReservationPage /> },
      { path: 'reservation/manage', element: <ReservationManagePage /> },
      { path: 'cart', element: <CartPage /> },
      { path: 'order/track', element: <OrderTrackPage /> },
      { path: 'visit', element: <VisitPage /> },
      { path: 'privacy', element: <PrivacyPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: 'admin',
    element: <AdminRoot />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: 'login', element: <AdminLoginPage /> },
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <AdminDashboardPage /> },
          { path: 'orders', element: <AdminOrdersPage /> },
          { path: 'reservations', element: <AdminReservationsPage /> },
          { path: 'menu', element: <AdminMenuPage /> },
          { path: 'staff', element: <AdminStaffPage /> },
        ],
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
