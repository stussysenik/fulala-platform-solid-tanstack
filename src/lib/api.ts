// ============================================================================
// API wrapper — thin fetch wrapper that attaches the Bearer token and maps
// non-2xx responses to ApiError so call sites can branch on status/code.
// ============================================================================

import { getToken } from './token.ts'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface ApiOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  /** Skip Bearer attachment (e.g. login before a token exists). */
  anonymous?: boolean
}

export async function apiRequest<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const { body, anonymous, headers, ...rest } = opts

  const merged = new Headers(headers)
  merged.set('accept', 'application/json')
  if (!anonymous) {
    const token = getToken()
    if (token) merged.set('authorization', `Bearer ${token}`)
  }
  if (body !== undefined) {
    merged.set('content-type', 'application/json')
  }

  const res = await fetch(path, {
    ...rest,
    headers: merged,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const text = await res.text()
  const data = text ? JSON.parse(text) : null

  if (!res.ok) {
    const message = data?.error ?? res.statusText
    throw new ApiError(res.status, data?.code, message)
  }

  return data as T
}

/** Convenience verbs ------------------------------------------------------ */

export const api = {
  get: <T>(path: string, opts?: ApiOptions) => apiRequest<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts?: ApiOptions) =>
    apiRequest<T>(path, { ...opts, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, opts?: ApiOptions) =>
    apiRequest<T>(path, { ...opts, method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown, opts?: ApiOptions) =>
    apiRequest<T>(path, { ...opts, method: 'PUT', body }),
  del: <T>(path: string, opts?: ApiOptions) => apiRequest<T>(path, { ...opts, method: 'DELETE' }),
}
