// ============================================================================
// Events management — view event packages, catering menus, school meals.
// ============================================================================

import { createSignal, createMemo, For, Show, Suspense } from 'solid-js'
import { createQuery } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: EventsAdminPage,
}

interface EventsData {
  packages: Record<string, unknown>[]
  catering: Record<string, unknown>[]
  schoolMeals: Record<string, unknown>[]
}

function EventsAdminPage() {
  const t = localeStore.t
  const tabs = [
    { key: 'packages' as const, label: 'Event Packages' },
    { key: 'catering' as const, label: 'Catering Menus' },
    { key: 'schoolMeals' as const, label: 'School Meals' },
  ]

  const [tab, setTab] = createSignal<keyof EventsData>('packages')

  const eventsQuery = createQuery(() => ({
    queryKey: ['events'],
    queryFn: () => api.get<EventsData>('/api/admin/events'),
  }))

  const hasItems = createMemo(() => {
    const data = eventsQuery.data
    if (!data) return false
    const key = tab()
    return (data[key] as Record<string, unknown>[]).length > 0
  })

  const currentItems = createMemo(() => {
    const data = eventsQuery.data
    if (!data) return [] as Record<string, unknown>[]
    const key = tab()
    return data[key] as Record<string, unknown>[]
  })

  return (
    <div>
      <h1 class="font-[var(--font-display)] text-2xl font-bold mb-6">{t('admin.events')}</h1>

      <div class="flex gap-2 mb-6">
        <For each={tabs}>
          {(item) => (
            <button
              class={`px-4 py-2 text-sm rounded-[var(--radius-sm)] border transition-colors ${tab() === item.key ? 'bg-[var(--color-fulala-red)] text-white border-[var(--color-fulala-red)]' : 'border-[var(--color-border)] hover:border-[var(--color-fulala-red)]'}`}
              onClick={() => setTab(item.key as keyof EventsData)}
            >
              {item.label}
            </button>
          )}
        </For>
      </div>

      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <Show when={eventsQuery.data}>
          <div class="rounded-[var(--radius-md)] border border-[var(--color-border)] overflow-hidden">
            <Show
              when={hasItems}
              fallback={
                <div class="p-8 text-center text-[var(--color-text-muted)] text-sm">
                  No items yet
                </div>
              }
            >
              <div class="divide-y divide-[var(--color-border)]">
                <For each={currentItems()}>
                  {(item: Record<string, unknown>) => (
                    <div class="px-4 py-3 flex items-center gap-4">
                      <span class="flex-1 text-sm font-medium">{(item as { name: string }).name ?? 'Unnamed'}</span>
                      <span class="text-xs text-[var(--color-text-muted)]">
                        {new Date((item as { createdAt: number }).createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </Show>
      </Suspense>
    </div>
  )
}
