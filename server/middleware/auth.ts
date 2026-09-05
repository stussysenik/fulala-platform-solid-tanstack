// ============================================================================
// Auth middleware — gates /api/admin/** and /api/board by session + role.
// Reads token from Bearer header or fulala_token cookie, resolves the user,
// and attaches it to c.var.user. Downstream handlers check c.var.user + role.
// ============================================================================

import type { Context, Next } from 'hono'
import { unauthorized, forbidden } from '../lib/handle.ts'
import { hasRole, resolveUser, type User } from '../lib/auth.ts'

// prefix -> minimum role required
const GUARDS: { prefix: string; minRole: Parameters<typeof hasRole>[1] }[] = [
  { prefix: '/api/admin', minRole: 'manager' },
  { prefix: '/api/board', minRole: 'waiter' },
  { prefix: '/api/order/', minRole: 'waiter' }, // PATCH /api/order/:id (staff transitions)
]

function parseToken(c: Context): string | null {
  const auth = c.req.header('authorization')
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7)
  const cookie = c.req.header('cookie')
  if (cookie) {
    const match = cookie.match(/(?:^|;\s*)fulala_token=([^;]+)/)
    if (match) return decodeURIComponent(match[1]!)
  }
  return null
}

export interface AuthUser {
  id: string
  email: string
  name: string
  role: Parameters<typeof hasRole>[1]
  isActive: boolean
  createdAt: number
  updatedAt: number
}

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser | null
  }
}

/** Populates c.var.user for every request (null when unauthenticated). */
export async function authContext(c: Context, next: Next) {
  const token = parseToken(c)
  const user = token ? resolveUser(token) : null
  c.set('user', user as AuthUser | null)
  await next()
}

/** Gates the matched route behind a minimum role. Use after authContext. */
export function requireRole(minRole: Parameters<typeof hasRole>[1]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user')
    if (!user) throw unauthorized()
    if (!hasRole(user, minRole)) throw forbidden()
    await next()
  }
}

/** Middleware that applies GUARDS to the current path. */
export async function guardRoutes(c: Context, next: Next) {
  const path = c.req.path
  const guard = GUARDS.find(g => path.startsWith(g.prefix))
  if (!guard) return next()
  const user = c.get('user')
  if (!user) throw unauthorized()
  if (!hasRole(user, guard.minRole)) throw forbidden()
  await next()
}
