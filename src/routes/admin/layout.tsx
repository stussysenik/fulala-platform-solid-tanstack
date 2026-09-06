// ============================================================================
// Admin layout — sidebar navigation for all admin routes. Guards access by
// requiring at least waiter role.
// ============================================================================

import { Link, Outlet } from '@tanstack/solid-router'
import { createSignal, Show } from 'solid-js'
import { authStore } from '~/stores/auth.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: AdminLayout,
  beforeLoad: () => {
    if (!authStore.hasRole('waiter')) {
      throw { redirect: '/auth/login' }
    }
  },
}

interface NavItem {
  to: string
  label: string
  icon: string
}

function AdminLayout() {
  const t = localeStore.t
  const [sidebarOpen, setSidebarOpen] = createSignal(false)

  const navItems: NavItem[] = [
    { to: '/admin', label: t('admin.board'), icon: '📋' },
    { to: '/admin/orders', label: t('admin.orders'), icon: '📦' },
    { to: '/admin/menu', label: t('admin.menu'), icon: '🍜' },
    { to: '/admin/reservations', label: t('admin.reservations'), icon: '📅' },
    { to: '/admin/tables', label: t('admin.tables'), icon: '🪑' },
    { to: '/admin/gallery', label: t('admin.gallery'), icon: '🖼' },
    { to: '/admin/analytics', label: t('admin.analytics'), icon: '📊' },
    { to: '/admin/events', label: t('admin.events'), icon: '🎉' },
    { to: '/admin/settings', label: t('admin.settings'), icon: '⚙️' },
  ]

  return (
    <div class="flex min-h-[calc(100vh-3.5rem)]">
      {/* Sidebar */}
      <aside
        class={`fixed inset-y-0 left-0 z-40 w-56 bg-white border-r border-[var(--color-border)] pt-4 transform transition-transform lg:translate-x-0 lg:static lg:pt-6 ${sidebarOpen() ? 'translate-x-0' : '-translate-x-full'}`}
        style="top: 3.5rem; padding-top: 1.5rem;"
      >
        <nav class="px-3 space-y-1">
          {navItems.map(item => (
            <Link
              to={item.to}
              activeProps={{ class: 'bg-[var(--color-fulala-red)]/10 text-[var(--color-fulala-red)] font-medium' }}
              class="flex items-center gap-3 px-3 py-2 rounded-[var(--radius-sm)] text-sm text-[var(--color-text)] hover:bg-gray-50 transition-colors"
              onClick={() => setSidebarOpen(false)}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div class="absolute bottom-0 left-0 right-0 p-3 border-t border-[var(--color-border)]">
          <Link
            to="/"
            class="flex items-center gap-2 px-3 py-2 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            ← Exit admin
          </Link>
        </div>
      </aside>

      {/* Mobile toggle */}
      <button
        class="fixed bottom-4 left-4 z-50 lg:hidden w-12 h-12 rounded-full bg-[var(--color-fulala-red)] text-white shadow-lg flex items-center justify-center"
        onClick={() => setSidebarOpen(!sidebarOpen())}
      >
        {sidebarOpen() ? '✕' : '☰'}
      </button>

      {/* Backdrop */}
      <Show when={sidebarOpen()}>
        <div
          class="fixed inset-0 z-30 bg-black/20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      </Show>

      {/* Main content */}
      <div class="flex-1 p-4 lg:p-8 overflow-x-auto">
        <Outlet />
      </div>
    </div>
  )
}
