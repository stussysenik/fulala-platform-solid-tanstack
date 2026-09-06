// ============================================================================
// TV display screen — shows menu sections for a digital signage screen.
// Auto-refreshes to pick up canvas/section changes from admin.
// ============================================================================

import { createSignal, For, Show, onCleanup } from 'solid-js'
import { createQuery } from '@tanstack/solid-query'
import { useParams } from '@tanstack/solid-router'
import { api } from '~/lib/api.ts'
import type { Locale } from '~/types.ts'

export const Route = {
  component: TvScreenPage,
}

interface TvScreen {
  slug: string
  title: string
  subtitle: string | null
  defaultCategory: string | null
}

interface TvSection {
  id: string
  sortOrder: number
  config: { type?: string; category?: string }
  items: { id: string; name: string; nameChinese?: string; price: number; description?: string; signatureEmoji?: string }[]
}

interface TvResponse {
  screen: TvScreen
  sections: TvSection[]
  displayActive: boolean
}

function localizedName(item: { name: string; nameChinese?: string }, _locale: Locale): string {
  return item.name
}

function TvScreenPage() {
  const params = useParams({ from: '/tv/$slug' })
  const [now, setNow] = createSignal(new Date())

  const timer = setInterval(() => setNow(new Date()), 60_000)
  onCleanup(() => clearInterval(timer))

  const tvQuery = createQuery(() => ({
    queryKey: ['tv', (params() as { slug: string }).slug],
    queryFn: () => api.get<TvResponse>(`/api/tv/${(params() as { slug: string }).slug}`),
    refetchInterval: 30_000,
  }))

  return (
    <div class="min-h-screen bg-[#1a1a1a] text-white p-8 flex flex-col">
      <Show when={tvQuery.data}>
        <header class="flex items-center justify-between mb-8">
          <div>
            <h1 class="font-[var(--font-display)] text-4xl font-bold">{tvQuery.data!.screen.title}</h1>
            <Show when={tvQuery.data!.screen.subtitle}>
              <p class="text-white/60 text-lg mt-1">{tvQuery.data!.screen.subtitle}</p>
            </Show>
          </div>
          <div class="text-white/40 text-sm font-mono">
            {now().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </header>

        <div class="flex-1 grid grid-cols-2 gap-8">
          <For each={tvQuery.data!.sections}>
            {(section: TvSection) => (
              <section>
                <Show when={section.config.category}>
                  <h2 class="font-[var(--font-display)] text-2xl font-semibold mb-4 text-[#e83636]">
                    {section.config.category}
                  </h2>
                </Show>
                <div class="space-y-3">
                  <For each={section.items}>
                    {(item: { name: string; nameChinese?: string; price: number; signatureEmoji?: string }) => (
                      <div class="flex items-baseline gap-3">
                        <span class="flex-1">
                          <span>{localizedName(item, 'en')}</span>
                          <Show when={item.signatureEmoji}>
                            <span class="ml-2">{item.signatureEmoji}</span>
                          </Show>
                        </span>
                        <span class="text-[#e83636] font-semibold">{item.price} Kč</span>
                      </div>
                    )}
                  </For>
                </div>
              </section>
            )}
          </For>
        </div>
      </Show>
    </div>
  )
}
