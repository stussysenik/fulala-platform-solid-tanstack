// ============================================================================
// Reservations page — customer-facing booking form. Picks date, time, party
// size, and submits a reservation.
// ============================================================================

import { createSignal, Show, For } from 'solid-js'
import { api, ApiError } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: ReservationsPage,
}

const TIME_SLOTS = ['11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30']

function ReservationsPage() {
  const t = localeStore.t
  const [date, setDate] = createSignal('')
  const [timeSlot, setTimeSlot] = createSignal('')
  const [partySize, setPartySize] = createSignal(2)
  const [guestName, setGuestName] = createSignal('')
  const [phone, setPhone] = createSignal('')
  const [notes, setNotes] = createSignal('')
  const [submitting, setSubmitting] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const [success, setSuccess] = createSignal(false)

  // Default date = tomorrow
  if (!date()) {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    setDate(tomorrow.toISOString().slice(0, 10))
  }

  async function submitReservation(e: Event) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await api.post('/api/reservations', {
        date: date(),
        timeSlot: timeSlot(),
        partySize: partySize(),
        guestName: guestName(),
        phone: phone(),
        notes: notes(),
      })
      setSuccess(true)
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Failed to create reservation'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div class="max-w-2xl mx-auto px-4 py-8">
      <h1 class="font-[var(--font-display)] text-3xl font-bold mb-2">{t('nav.reservations')}</h1>
      <p class="text-[var(--color-text-muted)] mb-8">Book your table at FULALA</p>

      <Show when={success()}>
        <div class="p-8 rounded-[var(--radius-lg)] border border-[var(--color-success)]/30 bg-green-50 text-center">
          <div class="text-4xl mb-3">🎉</div>
          <h2 class="font-[var(--font-display)] text-xl font-bold text-[var(--color-success)]">Reservation Confirmed!</h2>
          <p class="mt-2 text-sm text-[var(--color-text-muted)]">
            We'll see you on {date()} at {timeSlot()}
          </p>
          <button
            class="mt-6 px-5 py-2.5 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] text-sm font-medium"
            onClick={() => {
              setSuccess(false)
              setGuestName('')
              setPhone('')
              setNotes('')
            }}
          >
            Make Another Reservation
          </button>
        </div>
      </Show>

      <Show when={!success()}>
        <form onSubmit={submitReservation} class="space-y-6">
          <Show when={error()}>
            <div class="p-3 rounded-[var(--radius-sm)] bg-red-50 text-[var(--color-danger)] text-sm">
              {error()}
            </div>
          </Show>

          {/* Date */}
          <div>
            <label class="block text-sm font-medium mb-1.5">Date</label>
            <input
              type="date"
              required
              value={date()}
              onInput={e => setDate(e.currentTarget.value)}
              class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm"
            />
          </div>

          {/* Time slot */}
          <div>
            <label class="block text-sm font-medium mb-1.5">Time</label>
            <div class="grid grid-cols-4 sm:grid-cols-6 gap-2">
              <For each={TIME_SLOTS}>
                {(slot: string) => (
                  <button
                    type="button"
                    class={`py-2 text-xs rounded-[var(--radius-sm)] border transition-colors ${timeSlot() === slot ? 'bg-[var(--color-fulala-red)] text-white border-[var(--color-fulala-red)]' : 'border-[var(--color-border)] hover:border-[var(--color-fulala-red)]'}`}
                    onClick={() => setTimeSlot(slot)}
                  >
                    {slot}
                  </button>
                )}
              </For>
            </div>
          </div>

          {/* Party size */}
          <div>
            <label class="block text-sm font-medium mb-1.5">Party Size ({partySize()})</label>
            <input
              type="range"
              min={1}
              max={12}
              value={partySize()}
              onInput={e => setPartySize(Number(e.currentTarget.value))}
              class="w-full"
            />
            <div class="flex justify-between text-xs text-[var(--color-text-muted)] mt-1">
              <span>1</span><span>12</span>
            </div>
          </div>

          {/* Guest info */}
          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium mb-1.5">Name</label>
              <input
                type="text"
                required
                value={guestName()}
                onInput={e => setGuestName(e.currentTarget.value)}
                class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium mb-1.5">Phone</label>
              <input
                type="tel"
                required
                value={phone()}
                onInput={e => setPhone(e.currentTarget.value)}
                class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label class="block text-sm font-medium mb-1.5">Special Requests (optional)</label>
            <textarea
              value={notes()}
              onInput={e => setNotes(e.currentTarget.value)}
              rows={3}
              class="w-full px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] text-sm resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting() || !timeSlot()}
            class="w-full py-3.5 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] font-medium text-sm hover:bg-[var(--color-fulala-red-dark)] disabled:opacity-50 transition-colors"
          >
            {submitting() ? t('common.loading') : t('cta.reserve')}
          </button>
        </form>
      </Show>
    </div>
  )
}
