// ============================================================================
// Locale store — active locale + translator. Persisted to localStorage so a
// returning visitor keeps their choice. Falls back to the browser's language
// when nothing has been saved yet.
// ============================================================================

import { createEffect, createMemo, createSignal } from 'solid-js'
import { LOCALES } from '../types.ts'
import { DEFAULT_LOCALE, MESSAGES, type Messages } from '../i18n/messages.ts'
import type { Locale } from '../types.ts'

const STORAGE_KEY = 'fulala_locale'

function initialLocale(): Locale {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved && (LOCALES as readonly string[]).includes(saved)) return saved as Locale
  const nav = navigator.language?.slice(0, 2)
  if (nav && (LOCALES as readonly string[]).includes(nav)) return nav as Locale
  return DEFAULT_LOCALE
}

const [locale, setLocaleSignal] = createSignal<Locale>(initialLocale())

// Reflect the active locale onto <html lang> and persist the choice.
createEffect(() => {
  const l = locale()
  document.documentElement.lang = l
  localStorage.setItem(STORAGE_KEY, l)
})

const messages = createMemo(() => MESSAGES[locale()])

function t(key: keyof Messages): string {
  return messages()[key] ?? MESSAGES.en[key] ?? key
}

export const localeStore = {
  locale,
  setLocale: setLocaleSignal,
  t,
  messages,
}
