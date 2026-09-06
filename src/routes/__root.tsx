// ============================================================================
// Root layout — wraps every route. Provides the nav bar, locale switcher,
// and the cart drawer trigger. Uses TanStack Router's Outlet to render
// the active child route.
// ============================================================================

import { createRootRoute, Link, Outlet, useRouterState } from '@tanstack/solid-router'
import { createMemo, Show } from 'solid-js'
import { authStore } from '~/stores/auth.ts'
import { localeStore } from '~/stores/locale.ts'
import { LOCALES } from '~/types.ts'

export const rootRoute = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  const routerState = useRouterState()
  const isAdminRoute = createMemo(() => routerState().location.pathname.startsWith('/admin'))
  const t = localeStore.t

  return (
    <div class="min-h-screen flex flex-col">
      {/* Skip link for keyboard users */}
      <a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:rounded">
        Skip to content
      </a>

      <header class="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-[var(--color-border)]">
        <nav class="max-w-6xl mx-auto px-4 h-14 flex items-center gap-6">
          <Link to="/" class="font-[var(--font-display)] font-bold text-lg tracking-tight">
            FULALA
          </Link>

          <Show when={!isAdminRoute()}>
            <div class="flex items-center gap-4 text-sm">
              <Link to="/menu" class="hover:text-[var(--color-fulala-red)] transition-colors">
                {t('nav.menu')}
              </Link>
              <Link to="/reservations" class="hover:text-[var(--color-fulala-red)] transition-colors">
                {t('nav.reservations')}
              </Link>
            </div>
          </Show>

          <div class="flex-1" />

          {/* Locale switcher */}
          <div class="flex items-center gap-1 text-xs">
            {(LOCALES as readonly string[]).map(loc => (
              <button
                class={`px-2 py-1 rounded ${localeStore.locale() === loc ? 'bg-[var(--color-fulala-red)] text-white' : 'hover:bg-gray-100'}`}
                onClick={() => localeStore.setLocale(loc as any)}
              >
                {loc.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Auth */}
          <Show when={!isAdminRoute() && !authStore.user()}>
            <Link to="/auth/login" class="text-sm hover:text-[var(--color-fulala-red)]">
              {t('nav.login')}
            </Link>
          </Show>

          <Show when={authStore.user()}>
            <div class="flex items-center gap-3 text-sm">
              <Show when={authStore.hasRole('waiter')}>
                <Link to="/admin" class="hover:text-[var(--color-fulala-red)]">
                  {t('nav.admin')}
                </Link>
              </Show>
              <span class="text-[var(--color-text-muted)]">{authStore.user()?.name}</span>
              <button
                class="text-[var(--color-text-muted)] hover:text-[var(--color-fulala-red)]"
                onClick={() => void authStore.logout()}
              >
                {t('nav.logout')}
              </button>
            </div>
          </Show>
        </nav>
      </header>

      <main id="main-content" class="flex-1">
        <Outlet />
      </main>

      <footer class="border-t border-[var(--color-border)] py-8 text-center text-sm text-[var(--color-text-muted)]">
        <p>FULALA — Old School New Soul</p>
      </footer>
    </div>
  )
}
