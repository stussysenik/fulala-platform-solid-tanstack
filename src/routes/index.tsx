// ============================================================================
// Home / landing page — hero, story snippet, CTA to menu or reservations.
// ============================================================================

import { Link } from '@tanstack/solid-router'
import { createSignal, onMount } from 'solid-js'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'
import type { TvScreen } from '~/types.ts'

export const Route = {
  component: HomePage,
}

interface AccentResponse {
  accent: string
  screen: TvScreen | null
}

function HomePage() {
  const t = localeStore.t
  const [accent, setAccent] = createSignal('#e83636')

  onMount(() => {
    api.get<AccentResponse>('/api/tv/accent')
      .then((res: AccentResponse) => setAccent(res.accent))
      .catch(() => { /* fallback accent already set */ })
  })

  return (
    <div>
      {/* Hero */}
      <section
        class="relative overflow-hidden"
        style={{ 'background-color': accent() }}
      >
        <div class="max-w-6xl mx-auto px-4 py-24 md:py-36 text-white">
          <h1 class="font-[var(--font-display)] text-5xl md:text-7xl font-bold leading-tight tracking-tight">
            Old School<br />New Soul
          </h1>
          <p class="mt-6 text-lg md:text-xl opacity-90 max-w-lg">
            Comfort Chinese dishes in Prague. Handmade dumplings with love.
          </p>
          <div class="mt-10 flex flex-wrap gap-4">
            <Link
              to="/menu"
              class="inline-flex items-center px-6 py-3 bg-white text-[var(--color-text)] rounded-[var(--radius-pill)] font-medium hover:scale-105 transition-transform"
            >
              {t('cta.order')} →
            </Link>
            <Link
              to="/reservations"
              class="inline-flex items-center px-6 py-3 border-2 border-white text-white rounded-[var(--radius-pill)] font-medium hover:bg-white/10 transition-colors"
            >
              {t('cta.reserve')}
            </Link>
          </div>
        </div>
        {/* Decorative circle */}
        <div class="absolute -right-20 -bottom-32 w-80 h-80 rounded-full bg-white/10" />
        <div class="absolute right-20 top-10 w-40 h-40 rounded-full bg-white/5" />
      </section>

      {/* Quick info strip */}
      <section class="max-w-6xl mx-auto px-4 py-16 grid md:grid-cols-3 gap-8">
        <div class="text-center">
          <div class="text-4xl mb-3">🥟</div>
          <h3 class="font-[var(--font-display)] font-semibold text-lg">Handmade Dumplings</h3>
          <p class="text-[var(--color-text-muted)] mt-2 text-sm">
            Made fresh daily with traditional recipes
          </p>
        </div>
        <div class="text-center">
          <div class="text-4xl mb-3">📍</div>
          <h3 class="font-[var(--font-display)] font-semibold text-lg">Prague</h3>
          <p class="text-[var(--color-text-muted)] mt-2 text-sm">
            Kostečná 121/3, Czech Republic
          </p>
        </div>
        <div class="text-center">
          <div class="text-4xl mb-3">🕐</div>
          <h3 class="font-[var(--font-display)] font-semibold text-lg">Open Daily</h3>
          <p class="text-[var(--color-text-muted)] mt-2 text-sm">
            11:00 – 22:00
          </p>
        </div>
      </section>
    </div>
  )
}
