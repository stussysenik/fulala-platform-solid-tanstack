// ============================================================================
// Admin home / Kitchen Board — the command center. Shows today's summary strip,
// urgency-sorted open orders, and a live event feed. Auto-refreshes.
// ============================================================================

import { createSignal, For, Show, onCleanup } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'
import type { OrderStatus } from '~/types.ts'

export const Route = {
  component: BoardPage,
}

interface BoardOrder {
  id: string
  dailyNumber: number | null
  dayKey: string | null
  channel: string
  orderType: string
  fulfilment: string | null
  dueAt: number
  status: OrderStatus
  urgency: 'later' | 'soon' | 'now' | 'overdue'
  tableToken: string | null
  customerName: string | null
  total: number
  paymentStatus: string
  itemCount: number
  createdAt: number
  lines: { id: string; name: string; quantity: number; note?: string }[]
}

interface BoardSummary {
  open: number
  overdue: number
  dueWithinHour: number
  settledToday: number
  outstandingToday: number
}

interface BoardResponse {
  now: number
  leadMinutes: number
  orders: BoardOrder[]
  summary: BoardSummary
}

const URGENCY_COLORS: Record<string, string> = {
  overdue: '#dc2626',
  now: '#d97706',
  soon: '#2563eb',
  later: '#6b7280',
}

function BoardPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [now, setNow] = createSignal(Date.now())

  // Refresh the "now" ticker every 10s for urgency recalculation display.
  const timer = setInterval(() => setNow(Date.now()), 10_000)
  onCleanup(() => clearInterval(timer))

  const boardQuery = createQuery(() => ({
    queryKey: ['board'],
    queryFn: () => api.get<BoardResponse>('/api/board'),
    refetchInterval: 15_000,
  }))

  function minutesDue(dueAt: number): string {
    const diff = Math.round((dueAt - now()) / 60_000)
    if (diff < 0) return `${Math.abs(diff)}m ago`
    if (diff === 0) return 'now'
    return `${diff}m`
  }

  async function transitionOrder(orderId: string, status: OrderStatus) {
    await api.patch(`/api/order/${orderId}`, { status })
    queryClient.invalidateQueries({ queryKey: ['board'] })
    queryClient.invalidateQueries({ queryKey: ['orders'] })
  }

  return (
    <div>
      <h1 class="font-[var(--font-display)] text-2xl font-bold mb-6">{t('admin.board')}</h1>

      {/* Summary strip */}
      <Show when={boardQuery.data}>
        <div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-8">
          <SummaryCard label="Open" value={boardQuery.data!.summary.open} color="#2563eb" />
          <SummaryCard label="Overdue" value={boardQuery.data!.summary.overdue} color="#dc2626" />
          <SummaryCard label="Due < 1h" value={boardQuery.data!.summary.dueWithinHour} color="#d97706" />
          <SummaryCard label="Settled" value={`${boardQuery.data!.summary.settledToday} Kč`} color="#16a34a" />
          <SummaryCard label="Outstanding" value={`${boardQuery.data!.summary.outstandingToday} Kč`} color="#7c3aed" />
        </div>
      </Show>

      {/* Order cards */}
      <div class="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        <For each={boardQuery.data?.orders}>
          {(order: BoardOrder) => (
            <article
              class="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 hover:shadow-[var(--shadow-sm)] transition-shadow"
              style={{ 'border-left': `4px solid ${URGENCY_COLORS[order.urgency]}` }}
            >
              <div class="flex items-center justify-between mb-3">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-sm">
                    #{order.dailyNumber ?? '—'}
                  </span>
                  <span
                    class="px-2 py-0.5 text-xs rounded-[var(--radius-pill)] text-white"
                    style={{ background: URGENCY_COLORS[order.urgency] }}
                  >
                    {order.urgency}
                  </span>
                </div>
                <span class="text-xs text-[var(--color-text-muted)]">
                  {minutesDue(order.dueAt)}
                </span>
              </div>

              {/* Line items */}
              <div class="space-y-1 mb-3">
                <For each={order.lines}>
                  {(line: { id: string; name: string; quantity: number; note?: string }) => (
                    <div class="flex items-center gap-2 text-sm">
                      <span class="font-medium">{line.quantity}×</span>
                      <span class="truncate">{line.name}</span>
                      <Show when={line.note}>
                        <span class="text-xs text-[var(--color-text-muted)]">({line.note})</span>
                      </Show>
                    </div>
                  )}
                </For>
              </div>

              {/* Actions */}
              <div class="flex gap-2 pt-3 border-t border-[var(--color-border)]">
                <Show when={order.status === 'confirmed'}>
                  <button
                    class="flex-1 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--color-warning)] text-white"
                    onClick={() => void transitionOrder(order.id, 'preparing')}
                  >
                    Start
                  </button>
                </Show>
                <Show when={order.status === 'preparing'}>
                  <button
                    class="flex-1 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white"
                    onClick={() => void transitionOrder(order.id, 'ready')}
                  >
                    Ready
                  </button>
                </Show>
                <Show when={order.status === 'ready'}>
                  <button
                    class="flex-1 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--color-info)] text-white"
                    onClick={() => void transitionOrder(order.id, 'served')}
                  >
                    Serve
                  </button>
                </Show>
                <Show when={order.status !== 'cancelled' && order.status !== 'served' && order.status !== 'collected'}>
                  <button
                    class="px-3 py-2 text-xs rounded-[var(--radius-sm)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-danger)]"
                    onClick={() => void transitionOrder(order.id, 'cancelled')}
                  >
                    ✕
                  </button>
                </Show>
              </div>
            </article>
          )}
        </For>
      </div>

      <Show when={boardQuery.data?.orders.length === 0}>
        <div class="text-center py-20 text-[var(--color-text-muted)]">
          <div class="text-4xl mb-3">🍽️</div>
          <p>No open orders</p>
        </div>
      </Show>
    </div>
  )
}

function SummaryCard(props: { label: string; value: string | number; color: string }) {
  return (
    <div class="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)]">
      <div class="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">{props.label}</div>
      <div class="text-2xl font-bold mt-1" style={{ color: props.color }}>{props.value}</div>
    </div>
  )
}
