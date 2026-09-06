// ============================================================================
// QR scan landing — when a customer scans a table QR code, they land here.
// Opens the table session and redirects to the menu page for that table.
// ============================================================================

import { useNavigate, useParams } from '@tanstack/solid-router'
import { createSignal, onMount, Show } from 'solid-js'
import { api, ApiError } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: QrLandingPage,
}

function QrLandingPage() {
  const params = useParams({ from: '/t/$token' })
  const navigate = useNavigate()
  const t = localeStore.t
  const [error, setError] = createSignal<string | null>(null)
  const [loading, setLoading] = createSignal(true)

  onMount(async () => {
    const token = (params() as { token: string }).token
    if (!token) {
      setError('Invalid QR code')
      setLoading(false)
      return
    }
    try {
      await api.post('/api/qr/scan', { token })
      // Redirect to menu with table token in query
      navigate({ to: '/menu', search: { table: token } })
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'This QR code is not active'
      setError(msg)
      setLoading(false)
    }
  })

  return (
    <div class="min-h-[calc(100vh-12rem)] flex items-center justify-center px-4">
      <div class="text-center">
        <Show when={loading()}>
          <div class="text-4xl mb-4 animate-bounce">🥟</div>
          <p class="text-[var(--color-text-muted)]">{t('common.loading')}</p>
        </Show>
        <Show when={error()}>
          <div class="text-4xl mb-4">⚠️</div>
          <p class="text-[var(--color-danger)] font-medium">{error()}</p>
          <button
            class="mt-6 px-5 py-2.5 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] text-sm font-medium"
            onClick={() => navigate({ to: '/menu' })}
          >
            {t('nav.menu')}
          </button>
        </Show>
      </div>
    </div>
  )
}
