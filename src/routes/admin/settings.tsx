// ============================================================================
// Settings — theme/branding configuration.
// ============================================================================

import { createSignal, Show, Suspense } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: SettingsPage,
}

interface ThemeConfig {
  primary?: string
  accent?: string
  logo?: string
  restaurantName?: string
}

function SettingsPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [saving, setSaving] = createSignal(false)
  const [saved, setSaved] = createSignal(false)
  const [primary, setPrimary] = createSignal('#e83636')
  const [restaurantName, setRestaurantName] = createSignal('FULALA')

  const themeQuery = createQuery(() => ({
    queryKey: ['settings', 'theme'],
    queryFn: () => api.get<{ theme: ThemeConfig }>('/api/admin/settings/theme'),
  }))

  // Sync form with loaded data
  if (themeQuery.data && primary() === '#e83636' && restaurantName() === 'FULALA') {
    setPrimary(themeQuery.data.theme.primary ?? '#e83636')
    setRestaurantName(themeQuery.data.theme.restaurantName ?? 'FULALA')
  }

  async function saveTheme() {
    setSaving(true)
    try {
      await api.put('/api/admin/settings/theme', {
        primary: primary(),
        restaurantName: restaurantName(),
      })
      queryClient.invalidateQueries({ queryKey: ['settings'] })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h1 class="font-[var(--font-display)] text-2xl font-bold mb-6">{t('admin.settings')}</h1>

      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <div class="max-w-lg space-y-6">
          {/* Branding */}
          <section class="p-6 rounded-[var(--radius-md)] border border-[var(--color-border)]">
            <h2 class="font-semibold text-sm mb-4">Branding</h2>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium mb-1.5">Restaurant Name</label>
                <input
                  value={restaurantName()}
                  onInput={e => setRestaurantName(e.currentTarget.value)}
                  class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm"
                />
              </div>
              <div>
                <label class="block text-sm font-medium mb-1.5">Primary Color</label>
                <div class="flex items-center gap-3">
                  <input
                    type="color"
                    value={primary()}
                    onInput={e => setPrimary(e.currentTarget.value)}
                    class="w-10 h-10 rounded-[var(--radius-sm)] border border-[var(--color-border)] cursor-pointer"
                  />
                  <input
                    value={primary()}
                    onInput={e => setPrimary(e.currentTarget.value)}
                    class="flex-1 px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Preview */}
          <section class="p-6 rounded-[var(--radius-md)] border border-[var(--color-border)]">
            <h2 class="font-semibold text-sm mb-4">Preview</h2>
            <div class="p-4 rounded-[var(--radius-sm)] text-white text-center" style={{ background: primary() }}>
              <span class="font-[var(--font-display)] text-xl font-bold">{restaurantName()}</span>
            </div>
          </section>

          <div class="flex items-center gap-3">
            <button
              class="px-6 py-2.5 text-sm rounded-[var(--radius-sm)] bg-[var(--color-fulala-red)] text-white disabled:opacity-50"
              disabled={saving()}
              onClick={() => void saveTheme()}
            >
              {saving() ? t('common.loading') : t('common.save')}
            </button>
            <Show when={saved()}>
              <span class="text-sm text-[var(--color-success)]">✓ Saved</span>
            </Show>
          </div>
        </div>
      </Suspense>
    </div>
  )
}
