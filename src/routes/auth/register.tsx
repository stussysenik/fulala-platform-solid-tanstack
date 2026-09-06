// ============================================================================
// Register page — email, name, password form. On success, redirects to /menu.
// ============================================================================

import { Link, useNavigate } from '@tanstack/solid-router'
import { createSignal, Show } from 'solid-js'
import { authStore } from '~/stores/auth.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: RegisterPage,
}

function RegisterPage() {
  const t = localeStore.t
  const navigate = useNavigate()
  const [email, setEmail] = createSignal('')
  const [name, setName] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [error, setError] = createSignal<string | null>(null)
  const [loading, setLoading] = createSignal(false)

  async function handleSubmit(e: Event) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await authStore.register({ email: email(), name: name(), password: password() })
      navigate({ to: '/menu' })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div class="min-h-[calc(100vh-12rem)] flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        class="w-full max-w-sm p-8 rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-sm)]"
      >
        <h1 class="font-[var(--font-display)] text-2xl font-bold text-center mb-6">
          {t('auth.signUp')}
        </h1>

        <Show when={error()}>
          <div class="mb-4 p-3 rounded-[var(--radius-sm)] bg-red-50 text-[var(--color-danger)] text-sm">
            {error()}
          </div>
        </Show>

        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium mb-1.5">{t('auth.name')}</label>
            <input
              type="text"
              required
              value={name()}
              onInput={e => setName(e.currentTarget.value)}
              class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-fulala-red)]"
            />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1.5">{t('auth.email')}</label>
            <input
              type="email"
              required
              value={email()}
              onInput={e => setEmail(e.currentTarget.value)}
              class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-fulala-red)]"
            />
          </div>
          <div>
            <label class="block text-sm font-medium mb-1.5">{t('auth.password')}</label>
            <input
              type="password"
              required
              minLength={6}
              value={password()}
              onInput={e => setPassword(e.currentTarget.value)}
              class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm focus:outline-none focus:border-[var(--color-fulala-red)]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading()}
          class="w-full mt-6 py-3 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] font-medium text-sm hover:bg-[var(--color-fulala-red-dark)] disabled:opacity-50 transition-colors"
        >
          {loading() ? t('common.loading') : t('auth.signUp')}
        </button>

        <p class="mt-4 text-center text-sm text-[var(--color-text-muted)]">
          <Link to="/auth/login" class="text-[var(--color-fulala-red)] hover:underline">
            {t('auth.haveAccount')}
          </Link>
        </p>
      </form>
    </div>
  )
}
