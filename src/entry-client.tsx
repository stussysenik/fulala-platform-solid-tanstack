// ============================================================================
// Client entry — mounts the Solid app into #app. Sets up the Query client,
// kicks off auth refresh, and renders the router.
// ============================================================================

import { render } from 'solid-js/web'
import { Router, RouterProvider } from '@tanstack/solid-router'
import { createQueryClient, QueryClientProvider } from './lib/query-client'
import { authStore } from './stores/auth'
import { routeTree } from './routeTree.gen'

// Create the singleton query client for the app lifecycle.
const queryClient = createQueryClient()

// Build the router with the generated route tree.
const router = new Router({ routeTree })

// TypeScript declaration so `router` knows about our route types.
declare module '@tanstack/solid-router' {
  interface Register {
    router: typeof router
  }
}

// Kick off auth refresh (hits /api/auth/me if a token exists).
void authStore.refresh()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

const root = document.getElementById('app')
if (root) {
  render(() => <App />, root)
}
