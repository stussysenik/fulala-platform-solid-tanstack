// ============================================================================
// Analytics — popular items, order stats, revenue summary.
// ============================================================================

import { For, Show, Suspense } from 'solid-js'
import { createQuery } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: AnalyticsPage,
}

interface PopularItem {
  menuItemId: string
  name: string
  unitsSold: number
  revenue: number
}

interface AnalyticsResponse {
  popular: PopularItem[]
  stats: { totalOrders: number; totalEvents: number; avgChainLength: number }
}

function AnalyticsPage() {
  const t = localeStore.t

  const analyticsQuery = createQuery(() => ({
    queryKey: ['analytics'],
    queryFn: () => api.get<AnalyticsResponse>('/api/analytics'),
  }))

  return (
    <div>
      <h1 class="font-[var(--font-display)] text-2xl font-bold mb-6">{t('admin.analytics')}</h1>

      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <Show when={analyticsQuery.data}>
          <div class="grid md:grid-cols-3 gap-4 mb-8">
            <div class="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)]">
              <p class="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Total Orders</p>
              <p class="text-2xl font-bold mt-1">{analyticsQuery.data!.stats.totalOrders}</p>
            </div>
            <div class="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)]">
              <p class="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Ledger Events</p>
              <p class="text-2xl font-bold mt-1">{analyticsQuery.data!.stats.totalEvents}</p>
            </div>
            <div class="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)]">
              <p class="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Avg Chain Length</p>
              <p class="text-2xl font-bold mt-1">{analyticsQuery.data!.stats.avgChainLength.toFixed(1)}</p>
            </div>
          </div>

          <div class="rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            <div class="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-bg-soft)]">
              <h2 class="font-semibold text-sm">Popular Items</h2>
            </div>
            <div class="divide-y divide-[var(--color-border)]">
              <For each={analyticsQuery.data!.popular}>
                {(item: PopularItem, i: () => number) => (
                  <div class="px-4 py-3 flex items-center gap-4">
                    <span class="w-6 text-sm font-bold text-[var(--color-text-muted)]">{i() + 1}</span>
                    <span class="flex-1 text-sm font-medium">{item.name}</span>
                    <span class="text-sm text-[var(--color-text-muted)]">{item.unitsSold} sold</span>
                    <span class="text-sm font-semibold w-20 text-right">{item.revenue} Kč</span>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>
      </Suspense>
    </div>
  )
}
