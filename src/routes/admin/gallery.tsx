// ============================================================================
// Gallery management — list and add images.
// ============================================================================

import { createSignal, For, Suspense } from 'solid-js'
import { createQuery, useQueryClient } from '@tanstack/solid-query'
import { api } from '~/lib/api.ts'
import { localeStore } from '~/stores/locale.ts'

export const Route = {
  component: GalleryAdminPage,
}

interface GalleryImage {
  id: string
  title: string | null
  category: string
  url: string
  sortOrder: number
}

function GalleryAdminPage() {
  const t = localeStore.t
  const queryClient = useQueryClient()
  const [newUrl, setNewUrl] = createSignal('')
  const [newTitle, setNewTitle] = createSignal('')
  const [newCategory, setNewCategory] = createSignal('food')

  const galleryQuery = createQuery(() => ({
    queryKey: ['gallery'],
    queryFn: () => api.get<{ images: GalleryImage[]; categories: string[] }>('/api/gallery'),
  }))

  async function addImage() {
    if (!newUrl()) return
    await api.post('/api/admin/gallery/index', {
      url: newUrl(),
      title: newTitle() || undefined,
      category: newCategory(),
    })
    setNewUrl('')
    setNewTitle('')
    queryClient.invalidateQueries({ queryKey: ['gallery'] })
  }

  async function deleteImage(id: string) {
    await api.del(`/api/admin/gallery/${id}`)
    queryClient.invalidateQueries({ queryKey: ['gallery'] })
  }

  return (
    <div>
      <h1 class="font-[var(--font-display)] text-2xl font-bold mb-6">{t('admin.gallery')}</h1>

      {/* Add form */}
      <div class="mb-6 p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg-soft)]">
        <div class="grid sm:grid-cols-4 gap-3">
          <input
            placeholder="Image URL"
            value={newUrl()}
            onInput={e => setNewUrl(e.currentTarget.value)}
            class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
          />
          <input
            placeholder="Title (optional)"
            value={newTitle()}
            onInput={e => setNewTitle(e.currentTarget.value)}
            class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
          />
          <select
            value={newCategory()}
            onChange={e => setNewCategory(e.currentTarget.value)}
            class="px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--color-border)]"
          >
            <option value="food">Food</option>
            <option value="interior">Interior</option>
            <option value="events">Events</option>
          </select>
          <button
            class="px-4 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--color-fulala-red)] text-white"
            onClick={() => void addImage()}
          >
            Add Image
          </button>
        </div>
      </div>

      {/* Image grid */}
      <Suspense fallback={<div class="py-12 text-center text-[var(--color-text-muted)]">{t('common.loading')}</div>}>
        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <For each={galleryQuery.data?.images}>
            {(img: GalleryImage) => (
              <div class="group relative rounded-[var(--radius-md)] overflow-hidden border border-[var(--color-border)]">
                <img src={img.url} alt={img.title ?? ''} class="w-full aspect-square object-cover" />
                <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                  <div class="flex-1 min-w-0">
                    <p class="text-white text-xs font-medium truncate">{img.title ?? 'Untitled'}</p>
                    <p class="text-white/70 text-xs">{img.category}</p>
                  </div>
                  <button
                    class="text-white/80 hover:text-white text-sm"
                    onClick={() => void deleteImage(img.id)}
                  >
                    🗑
                  </button>
                </div>
              </div>
            )}
          </For>
        </div>
      </Suspense>
    </div>
  )
}
