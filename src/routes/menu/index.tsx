// ============================================================================
// Menu page — customer-facing menu browser. Fetches menu grouped by category,
// allows searching, and adds items to the cart.
// ============================================================================

import { Link } from '@tanstack/solid-router'
import { createSignal, createResource, For, Show, createMemo, Suspense } from 'solid-js'
import { api } from '~/lib/api.ts'
import { cartStore } from '~/stores/cart.ts'
import { localeStore } from '~/stores/locale.ts'
import type { Category, MenuItem, Locale } from '~/types.ts'

export const Route = {
  component: MenuPage,
}

interface MenuResponse {
  category: Category
  items: MenuItem[]
}

function localizedName(item: MenuItem, locale: Locale): string {
  if (locale === 'zh' && item.nameChinese) return item.nameChinese
  if (locale === 'cs' && item.nameLocal) return item.nameLocal
  if (locale === 'de' && item.nameGerman) return item.nameGerman
  return item.name
}

function MenuPage() {
  const t = localeStore.t
  const locale = localeStore.locale
  const [search, setSearch] = createSignal('')
  const [activeCategory, setActiveCategory] = createSignal<string | null>(null)
  const [showAdded, setShowAdded] = createSignal<string | null>(null)

  // Fetch menu data
  const [menu] = createResource(async (): Promise<MenuResponse[]> => {
    return api.get<MenuResponse[]>('/api/menu')
  })

  const filteredMenu = createMemo(() => {
    const data = menu()
    if (!data) return []
    const term = search().trim().toLowerCase()
    return data
      .map(cat => ({
        category: cat.category,
        items: cat.items.filter(item => {
          if (term) {
            const name = localizedName(item, locale()).toLowerCase()
            const desc = (item.description ?? '').toLowerCase()
            if (!name.includes(term) && !desc.includes(term)) return false
          }
          return true
        }),
      }))
      .filter(cat => cat.items.length > 0)
  })

  function addToCart(item: MenuItem) {
    cartStore.addItem(item)
    setShowAdded(item.id)
    setTimeout(() => setShowAdded(null), 1200)
  }

  const totalItems = cartStore.count

  return (
    <div class="max-w-6xl mx-auto px-4 py-8">
      {/* Search bar */}
      <div class="sticky top-14 z-30 bg-white py-4 -mx-4 px-4 border-b border-[var(--color-border)]">
        <div class="relative max-w-md">
          <input
            type="search"
            placeholder={t('menu.search')}
            value={search()}
            onInput={e => setSearch(e.currentTarget.value)}
            class="w-full pl-10 pr-4 py-2.5 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-white text-sm focus:outline-none focus:border-[var(--color-fulala-red)] transition-colors"
          />
          <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]">🔍</span>
        </div>

        {/* Category pills */}
        <Show when={!search()}>
          <div class="flex gap-2 mt-3 overflow-x-auto pb-1">
            <button
              class={`shrink-0 px-3 py-1.5 text-xs rounded-[var(--radius-pill)] border transition-colors ${!activeCategory() ? 'bg-[var(--color-fulala-red)] text-white border-[var(--color-fulala-red)]' : 'border-[var(--color-border)] hover:border-[var(--color-fulala-red)]'}`}
              onClick={() => setActiveCategory(null)}
            >
              {t('menu.all')}
            </button>
            <For each={menu()}>
              {(cat: MenuResponse) => (
                <button
                  class={`shrink-0 px-3 py-1.5 text-xs rounded-[var(--radius-pill)] border transition-colors ${activeCategory() === cat.category.id ? 'bg-[var(--color-fulala-red)] text-white border-[var(--color-fulala-red)]' : 'border-[var(--color-border)] hover:border-[var(--color-fulala-red)]'}`}
                  onClick={() => setActiveCategory(cat.category.id)}
                >
                  {cat.category.displayName}
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      {/* Menu sections */}
      <Suspense fallback={<div class="py-20 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <For each={filteredMenu()}>
          {(cat: { category: Category; items: MenuItem[] }) => (
            <Show when={!activeCategory() || activeCategory() === cat.category.id}>
              <section class="mt-10">
                <h2 class="font-[var(--font-display)] text-2xl font-bold mb-1">
                  {cat.category.displayName}
                </h2>
                <Show when={cat.category.subtitle}>
                  <p class="text-sm text-[var(--color-text-muted)] mb-6">{cat.category.subtitle}</p>
                </Show>

                <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <For each={cat.items}>
                    {(item: MenuItem) => (
                      <article class="group rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 hover:shadow-[var(--shadow-md)] transition-shadow flex flex-col">
                        <div class="flex items-start justify-between gap-3">
                          <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2">
                              <h3 class="font-medium text-sm">{localizedName(item, locale())}</h3>
                              <Show when={item.signatureEmoji}>
                                <span class="text-base">{item.signatureEmoji}</span>
                              </Show>
                            </div>
                            <Show when={item.description}>
                              <p class="text-xs text-[var(--color-text-muted)] mt-1 line-clamp-2">{item.description}</p>
                            </Show>
                          </div>
                          <Show when={item.imageUrl}>
                            <img
                              src={item.imageUrl}
                              alt={localizedName(item, locale())}
                              class="w-16 h-16 rounded-[var(--radius-sm)] object-cover shrink-0"
                            />
                          </Show>
                        </div>

                        <div class="mt-auto pt-3 flex items-center justify-between">
                          <span class="font-semibold text-sm">{item.price} Kč</span>
                          <button
                            class={`px-3 py-1.5 text-xs rounded-[var(--radius-pill)] font-medium transition-all ${
                              showAdded() === item.id
                                ? 'bg-[var(--color-success)] text-white scale-105'
                                : 'bg-[var(--color-fulala-red)] text-white hover:bg-[var(--color-fulala-red-dark)]'
                            }`}
                            onClick={() => addToCart(item)}
                          >
                            {showAdded() === item.id ? '✓' : t('cta.addToOrder')}
                          </button>
                        </div>
                      </article>
                    )}
                  </For>
                </div>
              </section>
            </Show>
          )}
        </For>
      </Suspense>

      {/* Floating cart button */}
      <Show when={totalItems() > 0}>
        <div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <Link
            to="/order"
            class="flex items-center gap-3 px-6 py-3 bg-[var(--color-fulala-red)] text-white rounded-[var(--radius-pill)] shadow-[var(--shadow-md)] hover:bg-[var(--color-fulala-red-dark)] transition-colors"
          >
            <span class="relative">
              🛒
              <span class="absolute -top-2 -right-2 w-5 h-5 bg-white text-[var(--color-fulala-red)] text-xs rounded-full flex items-center justify-center font-bold">
                {totalItems()}
              </span>
            </span>
            <span class="font-medium text-sm">{t('cart.checkout')}</span>
            <span class="font-bold text-sm">{cartStore.totals().total} Kč</span>
          </Link>
        </div>
      </Show>
    </div>
  )
}
