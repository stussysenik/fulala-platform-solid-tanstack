// ============================================================================
// Menu management — list, create, edit, toggle availability for menu items
// and categories.
// ============================================================================

import { createSignal, For, Show, Suspense } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'
import type { Category, MenuItem } from '~/types.ts'

export const Route = {
  component: MenuAdminPage,
}

interface MenuResponse {
  category: Category
  items: MenuItem[]
}

function MenuAdminPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [newName, setNewName] = createSignal('')
  const [newPrice, setNewPrice] = createSignal('')
  const [newCategoryId, setNewCategoryId] = createSignal('')
  const [showCreate, setShowCreate] = createSignal(false)

  const menuQuery = createQuery(() => ({
    queryKey: ['menu', 'admin'],
    queryFn: () => api.get<MenuResponse[]>('/api/menu?all=1'),
  }))

  const categoriesQuery = createQuery(() => ({
    queryKey: ['categories'],
    queryFn: () => api.get<{ categories: Category[] }>('/api/menu/categories/all'),
  }))

  async function createItem() {
    if (!newName() || !newPrice() || !newCategoryId()) return
    await api.post('/api/menu', {
      name: newName(),
      price: Number(newPrice()),
      categoryId: newCategoryId(),
    })
    setNewName('')
    setNewPrice('')
    setShowCreate(false)
    queryClient.invalidateQueries({ queryKey: ['menu'] })
  }

  async function toggleCategoryActive(cat: Category) {
    await api.patch(`/api/menu/categories/${cat.id}/toggle`, {})
    queryClient.invalidateQueries({ queryKey: ['menu'] })
    queryClient.invalidateQueries({ queryKey: ['categories'] })
  }

  return (
    <div>
      <div class="flex items-center justify-between mb-6">
        <h1 class="font-[var(--font-display)] text-2xl font-bold">{t('admin.menu')}</h1>
        <button
          class="px-4 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--color-fulala-red)] text-white"
          onClick={() => setShowCreate(!showCreate())}
        >
          + New Item
        </button>
      </div>

      {/* Create form */}
      <Show when={showCreate()}>
        <div class="mb-6 p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-soft)]">
          <div class="grid sm:grid-cols-4 gap-3">
            <input
              placeholder="Item name"
              value={newName()}
              onInput={e => setNewName(e.currentTarget.value)}
              class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
            />
            <input
              type="number"
              placeholder="Price (Kč)"
              value={newPrice()}
              onInput={e => setNewPrice(e.currentTarget.value)}
              class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
            />
            <select
              value={newCategoryId()}
              onChange={e => setNewCategoryId(e.currentTarget.value)}
              class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
            >
              <option value="">Select category…</option>
              <For each={categoriesQuery.data?.categories}>
                {(cat: Category) => <option value={cat.id}>{cat.displayName}</option>}
              </For>
            </select>
            <button
              class="px-4 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white"
              onClick={() => void createItem()}
            >
              Add
            </button>
          </div>
        </div>
      </Show>

      {/* Menu grouped by category */}
      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <For each={menuQuery.data}>
          {(cat: MenuResponse) => (
            <section class="mb-8">
              <div class="flex items-center gap-3 mb-3">
                <h2 class="font-[var(--font-display)] text-lg font-bold">{cat.category.displayName}</h2>
                <button
                  class={`px-2 py-0.5 text-xs rounded-[var(--radius-pill)] border ${cat.category.isActive ? 'border-[var(--color-success)] text-[var(--color-success)]' : 'border-[var(--color-danger)] text-[var(--color-danger)]'}`}
                  onClick={() => void toggleCategoryActive(cat.category)}
                >
                  {cat.category.isActive ? 'Active' : 'Hidden'}
                </button>
              </div>

              <div class="space-y-1">
                <For each={cat.items}>
                  {(item: MenuItem) => (
                    <div class="flex items-center gap-3 p-3 rounded-[var(--radius-sm)] border border-[var(--color-border)]">
                      <Show when={item.signatureEmoji}>
                        <span class="text-lg">{item.signatureEmoji}</span>
                      </Show>
                      <div class="flex-1 min-w-0">
                        <p class="text-sm font-medium truncate">{item.name}</p>
                        <Show when={item.description}>
                          <p class="text-xs text-[var(--color-text-muted)] truncate">{item.description}</p>
                        </Show>
                      </div>
                      <span class="text-sm font-semibold">{item.price} Kč</span>
                      <span
                        class={`px-2 py-1 text-xs rounded-[var(--radius-sm)] border ${item.isAvailable ? 'border-[var(--color-success)] text-[var(--color-success)]' : 'border-[var(--color-warning)] text-[var(--color-warning)]'}`}
                      >
                        {item.isAvailable ? 'Available' : 'Unavailable'}
                      </span>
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
