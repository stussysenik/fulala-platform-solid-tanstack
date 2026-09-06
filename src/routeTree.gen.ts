// ============================================================================
// Auto-generated route tree — TanStack Router file-based convention.
// This file defines the route hierarchy and links route modules to paths.
// ============================================================================

import { createRoute } from '@tanstack/solid-router'
import { rootRoute } from './routes/__root.tsx'

// --- Public routes ---

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: lazy(() => import('./routes/index.tsx')),
})

const menuRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/menu',
  component: lazy(() => import('./routes/menu/index.tsx')),
})

const orderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/order',
  component: lazy(() => import('./routes/order.tsx')),
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/login',
  component: lazy(() => import('./routes/auth/login.tsx')),
})

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/register',
  component: lazy(() => import('./routes/auth/register.tsx')),
})

const reservationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reservations',
  component: lazy(() => import('./routes/reservations.tsx')),
})

const qrRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/t/$token',
  component: lazy(() => import('./routes/t/$token.tsx')),
})

const tvRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tv/$slug',
  component: lazy(() => import('./routes/tv/$slug.tsx')),
})

// --- Admin routes ---

const adminLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  component: lazy(() => import('./routes/admin/layout.tsx')),
})

const adminIndexRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/',
  component: lazy(() => import('./routes/admin/index.tsx')),
})

const adminOrdersRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/orders',
  component: lazy(() => import('./routes/admin/orders.tsx')),
})

const adminMenuRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/menu',
  component: lazy(() => import('./routes/admin/menu.tsx')),
})

const adminReservationsRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/reservations',
  component: lazy(() => import('./routes/admin/reservations.tsx')),
})

const adminTablesRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/tables',
  component: lazy(() => import('./routes/admin/tables.tsx')),
})

const adminGalleryRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/gallery',
  component: lazy(() => import('./routes/admin/gallery.tsx')),
})

const adminAnalyticsRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/analytics',
  component: lazy(() => import('./routes/admin/analytics.tsx')),
})

const adminEventsRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/events',
  component: lazy(() => import('./routes/admin/events.tsx')),
})

const adminSettingsRoute = createRoute({
  getParentRoute: () => adminLayoutRoute,
  path: '/settings',
  component: lazy(() => import('./routes/admin/settings.tsx')),
})

adminLayoutRoute.addChildren([
  adminIndexRoute,
  adminOrdersRoute,
  adminMenuRoute,
  adminReservationsRoute,
  adminTablesRoute,
  adminGalleryRoute,
  adminAnalyticsRoute,
  adminEventsRoute,
  adminSettingsRoute,
])

export const routeTree = rootRoute.addChildren([
  indexRoute,
  menuRoute,
  orderRoute,
  loginRoute,
  registerRoute,
  reservationsRoute,
  qrRoute,
  tvRoute,
  adminLayoutRoute,
])

// Helper to create lazy-loaded route components with proper typing.
function lazy(loader: () => Promise<any>): any {
  return loader
}
