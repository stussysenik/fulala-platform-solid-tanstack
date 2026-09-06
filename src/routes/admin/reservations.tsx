// ============================================================================
// Reservations management — list reservations by date, update status.
// ============================================================================

import { createSignal, For, Show, Suspense } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: ReservationsAdminPage,
}

interface Reservation {
  id: string
  guestName: string
  phone: string
  partySize: number
  date: string
  timeSlot: string
  status: string
  tableId: string | null
  specialRequests: string | null
  createdAt: number
}

function ReservationsAdminPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [date, setDate] = createSignal(new Date().toISOString().slice(0, 10))

  const reservationsQuery = createQuery(() => ({
    queryKey: ['reservations', date()],
    queryFn: () => api.get<{ reservations: Reservation[] }>(`/api/reservations?date=${date()}`),
  }))

  async function updateStatus(id: string, status: string) {
    await api.patch(`/api/reservations/${id}`, { status })
    queryClient.invalidateQueries({ queryKey: ['reservations'] })
  }

  return (
    <div>
      <div class="flex items-center justify-between mb-6">
        <h1 class="font-[var(--font-display)] text-2xl font-bold">{t('admin.reservations')}</h1>
        <input
          type="date"
          value={date()}
          onInput={e => setDate(e.currentTarget.value)}
          class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
        />
      </div>

      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <Show when={reservationsQuery.data?.reservations.length === 0}>
          <div class="text-center py-16 text-[var(--color-text-muted)]">
            <div class="text-4xl mb-3">📅</div>
            <p>No reservations for this date</p>
          </div>
        </Show>

        <div class="space-y-2">
          <For each={reservationsQuery.data?.reservations}>
            {(r: Reservation) => (
              <div class="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] flex items-center gap-4">
                <div class="text-center w-16 shrink-0">
                  <div class="text-lg font-bold">{r.timeSlot}</div>
                  <div class="text-xs text-[var(--color-text-muted)]">{r.partySize}p</div>
                </div>
                <div class="flex-1 min-w-0">
                  <p class="font-medium text-sm">{r.guestName}</p>
                  <p class="text-xs text-[var(--color-text-muted)]">{r.phone}</p>
                  <Show when={r.specialRequests}>
                    <p class="text-xs text-[var(--color-text-muted)] mt-1 italic">{r.specialRequests}</p>
                  </Show>
                </div>
                <span class={`px-2 py-1 text-xs rounded-[var(--radius-pill)] ${
                  r.status === 'held' ? 'bg-blue-100 text-blue-700' :
                  r.status === 'seated' ? 'bg-green-100 text-green-700' :
                  r.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                  'bg-gray-100 text-gray-700'
                }`}>
                  {r.status}
                </span>
                <div class="flex gap-1">
                  <Show when={r.status === 'held'}>
                    <button class="px-2 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white"
                      onClick={() => void updateStatus(r.id, 'seated')}>Seat</button>
                  </Show>
                  <Show when={r.status !== 'cancelled'}>
                    <button class="px-2 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--color-border)] text-[var(--color-danger)]"
                      onClick={() => void updateStatus(r.id, 'cancelled')}>Cancel</button>
                  </Show>
                </div>
              </div>
            )}
          </For>
        </div>
      </Suspense>
    </div>
  )
}
