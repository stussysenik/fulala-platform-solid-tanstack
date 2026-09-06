// ============================================================================
// Token storage — a tiny reactive-agnostic layer so both Solid stores and
// non-reactive call sites (queryFn, interceptors) can read the token.
// ============================================================================

const KEY = 'fulala_token'

export function getToken(): string | null {
  return localStorage.getItem(KEY)
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(KEY, token)
  else localStorage.removeItem(KEY)
}
