// ============================================================================
// Auth core — password hashing (scrypt, no deps) + session tokens.
// Server-only: never import into client code.
// ============================================================================

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { Role } from './types.js'
import {
  createSession,
  createUser,
  deleteSession,
  getSessionByToken,
  getUserByEmail,
  getUserById,
  purgeExpiredSessions,
  type Session,
  type User,
} from './db.js'

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days

// --- password hashing (scrypt, salt per user) ----------------------------

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':')
  if (!salt || !key) return false
  const derived = scryptSync(password, salt, 64)
  const keyBuf = Buffer.from(key, 'hex')
  if (keyBuf.length !== derived.length) return false
  return timingSafeEqual(keyBuf, derived)
}

// --- session tokens -------------------------------------------------------

export function generateToken(): string {
  return randomBytes(32).toString('hex')
}

export function signToken(token: string): string {
  const secret = process.env.AUTH_SECRET ?? 'fulala-dev-secret-change-me'
  return createHmac('sha256', secret).update(token).digest('hex')
}

// --- auth operations ------------------------------------------------------

export interface AuthResult {
  user: Omit<User, 'passwordHash'>
  sessionToken: string
}

export function register(input: {
  email: string
  name: string
  password: string
  role?: Role
}): AuthResult {
  const existing = getUserByEmail(input.email)
  if (existing) throw new Error('email already registered')
  const now = Date.now()
  const user: User = {
    id: crypto.randomUUID(),
    email: input.email,
    name: input.name,
    passwordHash: hashPassword(input.password),
    role: input.role ?? 'waiter',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }
  createUser(user)
  return createSessionForUser(user)
}

export function login(email: string, password: string): AuthResult {
  const user = getUserByEmail(email)
  // constant-time failure path: still run a hash to reduce timing leaks
  if (!user?.isActive) {
    hashPassword(password)
    throw httpError(401, 'invalid credentials')
  }
  if (!verifyPassword(password, user.passwordHash)) throw httpError(401, 'invalid credentials')
  return createSessionForUser(user)
}

function httpError(statusCode: number, message: string): Error {
  const e = new Error(message)
  ;(e as { statusCode?: number }).statusCode = statusCode
  return e
}

function createSessionForUser(user: User): AuthResult {
  const raw = generateToken()
  const session: Session = {
    id: crypto.randomUUID(),
    userId: user.id,
    token: raw,
    expiresAt: Date.now() + SESSION_TTL_MS,
    createdAt: Date.now(),
  }
  createSession(session)
  const { passwordHash: _, ...safe } = user
  return { user: safe, sessionToken: raw }
}

export function logout(token: string): void {
  purgeExpiredSessions()
  deleteSession(token)
}

export function resolveUser(token: string): Omit<User, 'passwordHash'> | null {
  if (!token) return null
  purgeExpiredSessions()
  const session = getSessionByToken(token)
  if (!session || session.expiresAt < Date.now()) return null
  const user = getUserById(session.userId)
  if (!user?.isActive) return null
  const { passwordHash: _, ...safe } = user
  return safe
}

// --- role helpers ---------------------------------------------------------

export const ROLE_RANK: Record<Role, number> = { waiter: 1, kitchen: 2, manager: 3, owner: 4 }

export function hasRole(user: Omit<User, 'passwordHash'>, min: Role): boolean {
  return ROLE_RANK[user.role] >= ROLE_RANK[min]
}
