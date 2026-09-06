// ============================================================================
// Auth store — session user + token. Token lives in localStorage (set by the
// login response) and is mirrored in a signal so components react to logins.
// ============================================================================

import { createMemo, createSignal } from 'solid-js'
import { api } from '../lib/api.ts'
import { getToken, setToken } from '../lib/token.ts'
import type { Role, SessionUser } from '../types.ts'

const ROLE_RANK: Record<Role, number> = { waiter: 1, kitchen: 2, manager: 3, owner: 4 }

const [user, setUser] = createSignal<SessionUser | null>(null)
const [ready, setReady] = createSignal(false)

const isAuthenticated = createMemo(() => !!user())

function hasRole(min: Role): boolean {
  const u = user()
  return u ? ROLE_RANK[u.role] >= ROLE_RANK[min] : false
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  email: string
  name: string
  password: string
  role?: Role
}

interface AuthResponse {
  user: SessionUser
  token: string
}

async function login(input: LoginInput): Promise<SessionUser> {
  const res = await api.post<AuthResponse>('/api/auth/login', input, { anonymous: true })
  applyAuth(res)
  return res.user
}

async function register(input: RegisterInput): Promise<SessionUser> {
  const res = await api.post<AuthResponse>('/api/auth/register', input, { anonymous: true })
  applyAuth(res)
  return res.user
}

async function logout(): Promise<void> {
  try {
    await api.post('/api/auth/logout')
  } catch {
    // best-effort; clear local state regardless
  }
  clearAuth()
}

async function refresh(): Promise<void> {
  if (!getToken()) {
    setReady(true)
    return
  }
  try {
    const res = await api.get<{ user: SessionUser }>('/api/auth/me')
    setUser(res.user)
  } catch {
    clearAuth()
  } finally {
    setReady(true)
  }
}

function applyAuth(res: AuthResponse): void {
  setToken(res.token)
  setUser(res.user)
}

function clearAuth(): void {
  setToken(null)
  setUser(null)
}

export const authStore = {
  user,
  ready,
  isAuthenticated,
  hasRole,
  login,
  register,
  logout,
  refresh,
}
