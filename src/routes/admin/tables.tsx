// ============================================================================
// Tables & QR management — view floors, tables, generate/rotate QR codes.
// ============================================================================

import { createSignal, For, Show, Suspense } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: TablesAdminPage,
}

interface FloorSummary {
  id: string
  name: string
  level: string | null
  tables: {
    id: string
    label: string
    seats: number
    status: string
    token: string | null
    url: string | null
  }[]
  activeOrders: number
  stats: { tableCount: number; seats: number; revenueToday: number }
}

function TablesAdminPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [generating, setGenerating] = createSignal<string | null>(null)

  const dashboardQuery = createQuery(() => ({
    queryKey: ['qr-dashboard'],
    queryFn: () => api.get<FloorSummary[]>('/api/admin/qr/dashboard'),
    refetchInterval: 30_000,
  }))

  async function generateQr(tableId: string) {
    setGenerating(tableId)
    try {
      await api.post('/api/admin/qr/index', { tableId })
      queryClient.invalidateQueries({ queryKey: ['qr-dashboard'] })
    } finally {
      setGenerating(null)
    }
  }

  async function rotateQr(tableId: string) {
    await api.patch(`/api/admin/qr/${tableId}`, {})
    queryClient.invalidateQueries({ queryKey: ['qr-dashboard'] })
  }

  return (
    <div>
      <div class="flex items-center justify-between mb-6">
        <h1 class="font-[var(--font-display)] text-2xl font-bold">{t('admin.tables')}</h1>
        <button
          class="px-4 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--color-fulala-red)] text-white"
          onClick={() => {
            api.post('/api/admin/seating/seed', {}).then(() => queryClient.invalidateQueries({ queryKey: ['qr-dashboard'] }))
          }}
        >
          Seed Default Layout
        </button>
      </div>

      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <For each={dashboardQuery.data}>
          {(floor: FloorSummary) => (
            <section class="mb-8">
              <div class="flex items-center gap-3 mb-3">
                <h2 class="font-[var(--font-display)] text-lg font-bold">{floor.name}</h2>
                <span class="text-xs text-[var(--color-text-muted)]">
                  {floor.stats.tableCount} tables · {floor.stats.seats} seats
                </span>
              </div>

              <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                <For each={floor.tables}>
                  {(table: { id: string; label: string; seats: number; token: string | null }) => (
                    <div class={`p-3 rounded-[var(--radius-md)] border ${table.token ? 'border-[var(--color-border)]' : 'border-dashed border-gray-300'}`}>
                      <div class="flex items-center justify-between mb-2">
                        <span class="font-medium text-sm">{table.label}</span>
                        <span class="text-xs text-[var(--color-text-muted)]">{table.seats} seats</span>
                      </div>

                      <Show when={table.token}>
                        <div class="text-xs text-[var(--color-text-muted)] mb-2 truncate">
                          Token: {table.token?.slice(0, 12)}…
                        </div>
                      </Show>

                      <div class="flex gap-1">
                        <Show
                          when={table.token}
                          fallback={
                            <button
                              class="flex-1 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--color-fulala-red)] text-white disabled:opacity-50"
                              disabled={generating() === table.id}
                              onClick={() => void generateQr(table.id)}
                            >
                              {generating() === table.id ? '...' : 'Generate QR'}
                            </button>
                          }
                        >
                          <button
                            class="flex-1 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--color-border)] hover:border-[var(--color-fulala-red)]"
                            onClick={() => void rotateQr(table.id)}
                          >
                            Rotate
                          </button>
                          <button
                            class="px-2 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--color-border)] text-[var(--color-danger)]"
                            onClick={() => {
                              api.patch(`/api/admin/qr/${table.id}/deactivate`, {})
                                .then(() => queryClient.invalidateQueries({ queryKey: ['qr-dashboard'] }))
                            }}
                          >
                            ✕
                          </button>
                        </Show>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </section>
          )}
        </For>
      </Suspense>
    </div>
  )
}
