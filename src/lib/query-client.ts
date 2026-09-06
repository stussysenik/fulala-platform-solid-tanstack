// ============================================================================
// TanStack Query client — factory + Solid provider. The client is created
// once and handed to <QueryClientProvider>. staleTime keeps the menu/board
// fresh without refetching on every route change.
// ============================================================================

import { QueryClient, QueryClientProvider as SolidQueryClientProvider } from '@tanstack/solid-query'
import type { JSX } from 'solid-js'

export { QueryClient }

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export interface ProviderProps {
  client: QueryClient
  children: JSX.Element
}

export function QueryClientProvider(props: ProviderProps) {
  return SolidQueryClientProvider({ client: props.client, children: props.children })
}
