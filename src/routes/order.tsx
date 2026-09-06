// ============================================================================
// Order review + checkout page. Shows cart lines, quantities, totals, and a
// submit button that POSTs to /api/order.
// ============================================================================

import { Link } from '@tanstack/solid-router'
import { createSignal, Show, For } from 'solid-js'
import { api, ApiError } from '~/lib/api.ts'
import { cartStore } from '~/stores/cart.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: OrderPage,
}

function OrderPage() {
  const t = localeStore.t
  const [submitting, setSubmitting] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [orderId, setOrderId] = createSignal<string | null>(null)
  const lines = cartStore.lines
  const totals = cartStore.totals
  const isEmpty = cartStore.isEmpty

  async function submitOrder() {
    setSubmitting(true)
    setError(null)
    try {
      const res = await api.post<{ orderId: string; total: number; xp: number; status: string }>('/api/order', {
        orderType: 'dine_in',
        fulfilment: 'eat_in',
        channel: 'walkin',
        lines: cartStore.toOrderLines(),
      })
      setOrderId(res.orderId)
      cartStore.clear()
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Failed to place order'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div class="max-w-2xl mx-auto px-4 py-8">
      <Show when={orderId()}>
        <div class="text-center py-16">
          <div class="text-6xl mb-4">🎉</div>
          <h1 class="font-[var(--font-display)] text-3xl font-bold">{t('order.placed')}</h1>
          <p class="mt-3 text-[var(--color-text-muted)]">
            {t('order.number')}{orderId()?.slice(0, 8)}
          </p>
          <Link
            to="/menu"
            class="inline-block mt-8 px-6 py-3 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] font-medium"
          >
            ← {t('nav.menu')}
          </Link>
        </div>
      </Show>

      <Show when={!orderId()}>
        <h1 class="font-[var(--font-display)] text-3xl font-bold mb-6">{t('cart.title')}</h1>

        <Show when={isEmpty()}>
          <div class="text-center py-16 text-[var(--color-text-muted)]">
            <div class="text-4xl mb-3">🛒</div>
            <p>{t('cart.empty')}</p>
            <Link
              to="/menu"
              class="inline-block mt-6 px-5 py-2.5 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] text-sm font-medium"
            >
              {t('nav.menu')}
            </Link>
          </div>
        </Show>

        <Show when={!isEmpty()}>
          <div class="space-y-3">
            <For each={lines()}>
              {(line) => (
                <div class="flex items-center gap-4 p-4 rounded-[var(--radius-md)] border border-[var(--color-border)]">
                  <div class="flex-1 min-w-0">
                    <p class="font-medium text-sm">{line.name}</p>
                    <Show when={line.note}>
                      <p class="text-xs text-[var(--color-text-muted)] mt-0.5">{line.note}</p>
                    </Show>
                    <p class="text-xs text-[var(--color-text-muted)] mt-0.5">{line.unitPrice} Kč each</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      class="w-8 h-8 rounded-full border border-[var(--color-border)] flex items-center justify-center text-sm hover:border-[var(--color-fulala-red)]"
                      onClick={() => cartStore.setQuantity(line.id, line.quantity - 1)}
                    >
                      −
                    </button>
                    <span class="w-6 text-center text-sm font-medium">{line.quantity}</span>
                    <button
                      class="w-8 h-8 rounded-full border border-[var(--color-border)] flex items-center justify-center text-sm hover:border-[var(--color-fulala-red)]"
                      onClick={() => cartStore.setQuantity(line.id, line.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                  <span class="w-20 text-right text-sm font-semibold">
                    {line.unitPrice * line.quantity} Kč
                  </span>
                  <button
                    class="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] text-sm"
                    onClick={() => cartStore.remove(line.id)}
                  >
                    ✕
                  </button>
                </div>
              )}
            </For>
          </div>

          {/* Totals */}
          <div class="mt-6 p-4 rounded-[var(--radius-md)] bg-[var(--color-bg-soft)] space-y-2">
            <div class="flex justify-between text-sm">
              <span class="text-[var(--color-text-muted)]">{t('cart.subtotal')}</span>
              <span>{totals().subtotal} Kč</span>
            </div>
            <div class="flex justify-between text-sm">
              <span class="text-[var(--color-text-muted)]">{t('cart.tax')}</span>
              <span>{totals().tax} Kč</span>
            </div>
            <div class="flex justify-between font-bold pt-2 border-t border-[var(--color-border)]">
              <span>{t('cart.total')}</span>
              <span>{totals().total} Kč</span>
            </div>
          </div>

          <Show when={error()}>
            <div class="mt-4 p-3 rounded-[var(--radius-sm)] bg-red-50 text-[var(--color-danger)] text-sm">
              {error()}
            </div>
          </Show>

          <button
            class="w-full mt-6 py-3.5 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] font-medium text-sm hover:bg-[var(--color-fulala-red-dark)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            disabled={submitting()}
            onClick={() => void submitOrder()}
          >
            {submitting() ? t('common.loading') : `${t('cart.checkout')} — ${totals().total} Kč`}
          </button>
        </Show>
      </Show>
    </div>
  )
}
