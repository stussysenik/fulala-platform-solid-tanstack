// ============================================================================
// Orders management — list all orders with status filter, detail view, and
// transition actions.
// ============================================================================

import { createSignal, For, Show, Suspense } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'
import type { Order, OrderStatus } from '~/types.ts'

export const Route = {
  component: OrdersPage,
}

const STATUSES: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'served', 'collected', 'cancelled']

const STATUS_COLORS: Record<string, string> = {
  pending: '#9ca3af',
  confirmed: '#2563eb',
  preparing: '#d97706',
  ready: '#16a34a',
  served: '#6b7280',
  collected: '#6b7280',
  cancelled: '#dc2626',
}

function OrdersPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [filter, setFilter] = createSignal<OrderStatus | 'all'>('confirmed')
  const [expanded, setExpanded] = createSignal<string | null>(null)

  const ordersQuery = createQuery(() => ({
    queryKey: ['orders', filter()],
    queryFn: () => api.get<Order[]>(`/api/orders${filter() !== 'all' ? `?status=${filter()}` : ''}`),
    refetchInterval: 10_000,
  }))

  async function transition(orderId: string, status: OrderStatus) {
    await api.patch(`/api/order/${orderId}`, { status })
    queryClient.invalidateQueries({ queryKey: ['orders'] })
    queryClient.invalidateQueries({ queryKey: ['board'] })
  }

  return (
    <div>
      <h1 class="font-[var(--font-display)] text-2xl font-bold mb-6">{t('admin.orders')}</h1>

      {/* Filter tabs */}
      <div class="flex gap-2 mb-6 overflow-x-auto pb-1">
        <button
          class={`px-3 py-1.5 text-xs rounded-[var(--radius-pill)] border transition-colors ${filter() === 'all' ? 'bg-[var(--color-fulala-red)] text-white border-[var(--color-fulala-red)]' : 'border-[var(--color-border)] hover:border-[var(--color-fulala-red)]'}`}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <For each={STATUSES}>
          {(s: OrderStatus) => (
            <button
              class={`px-3 py-1.5 text-xs rounded-[var(--radius-pill)] border transition-colors ${filter() === s ? 'bg-[var(--color-fulala-red)] text-white border-[var(--color-fulala-red)]' : 'border-[var(--color-border)] hover:border-[var(--color-fulala-red)]'}`}
              onClick={() => setFilter(s)}
            >
              {s}
            </button>
          )}
        </For>
      </div>

      {/* Order list */}
      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <div class="space-y-2">
          <For each={ordersQuery.data}>
            {(order: Order) => (
              <div class="rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
                <button
                  class="w-full p-4 flex items-center gap-4 text-left hover:bg-[var(--color-bg-soft)] transition-colors"
                  onClick={() => setExpanded(expanded() === order.id ? null : order.id)}
                >
                  <span class="font-bold text-sm w-16">#{order.dailyNumber ?? order.id.slice(0, 6)}</span>
                  <span
                    class="px-2 py-0.5 text-xs rounded-[var(--radius-pill)] text-white"
                    style={{ background: STATUS_COLORS[order.status] }}
                  >
                    {order.status}
                  </span>
                  <span class="flex-1 text-sm text-[var(--color-text-muted)] truncate">
                    {order.lines.map((l: { quantity: number; name: string }) => `${l.quantity}× ${l.name}`).join(', ')}
                  </span>
                  <span class="text-sm font-semibold">{order.total} Kč</span>
                  <span class="text-xs text-[var(--color-text-muted)]">
                    {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </button>

                {/* Expanded detail */}
                <Show when={expanded() === order.id}>
                  <div class="px-4 pb-4 border-t border-[var(--color-border)] pt-3">
                    <div class="grid sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <p class="text-[var(--color-text-muted)] text-xs mb-1">Items</p>
                        <For each={order.lines}>
                          {(line: { quantity: number; name: string; unitPrice: number }) => (
                            <p>{line.quantity}× {line.name} — {line.unitPrice * line.quantity} Kč</p>
                          )}
                        </For>
                      </div>
                      <div>
                        <p class="text-[var(--color-text-muted)] text-xs mb-1">Details</p>
                        <p>Channel: {order.channel}</p>
                        <p>Type: {order.orderType}</p>
                        <Show when={order.customerName}><p>Customer: {order.customerName}</p></Show>
                        <Show when={order.note}><p>Note: {order.note}</p></Show>
                      </div>
                    </div>

                    {/* Transition actions */}
                    <div class="flex gap-2 mt-4">
                      <Show when={order.status === 'pending'}>
                        <button class="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--color-info)] text-white"
                          onClick={() => void transition(order.id, 'confirmed')}>Confirm</button>
                      </Show>
                      <Show when={order.status === 'confirmed'}>
                        <button class="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--color-warning)] text-white"
                          onClick={() => void transition(order.id, 'preparing')}>Start Preparing</button>
                      </Show>
                      <Show when={order.status === 'preparing'}>
                        <button class="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white"
                          onClick={() => void transition(order.id, 'ready')}>Mark Ready</button>
                      </Show>
                      <Show when={order.status === 'ready'}>
                        <button class="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--color-info)] text-white"
                          onClick={() => void transition(order.id, 'served')}>Serve</button>
                      </Show>
                      <Show when={!['served', 'collected', 'cancelled'].includes(order.status)}>
                        <button class="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--color-border)] text-[var(--color-danger)]"
                          onClick={() => void transition(order.id, 'cancelled')}>Cancel</button>
                      </Show>
                    </div>
                  </div>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Suspense>
    </div>
  )
}
