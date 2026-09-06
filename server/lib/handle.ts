// ============================================================================
// Hono error helpers — port of the Nuxt handle() wrapper. Maps domain errors
// (ValidationError, auth) to HTTP responses with the right status code.
// ============================================================================

import type { Context, Next } from 'hono'
import { ValidationError } from './validate.ts'

export class HttpError extends Error {
  readonly statusCode: number
  readonly code?: string
  constructor(statusCode: number, message: string, code?: string) {
    super(message)
    this.name = 'HttpError'
    this.statusCode = statusCode
    this.code = code
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg)
export const unauthorized = (msg = 'authentication required') => new HttpError(401, msg)
export const forbidden = (msg = 'insufficient role') => new HttpError(403, msg)
export const notFound = (msg = 'not found') => new HttpError(404, msg)
export const conflict = (msg: string, code?: string) => new HttpError(409, msg, code)
export const unprocessable = (msg: string) => new HttpError(422, msg)

/** Wrap a handler so thrown errors become JSON error responses. */
export function handle(
  fn: (c: Context) => Promise<unknown> | unknown,
): (c: Context, next: Next) => Promise<Response> {
  return async (c: Context, _next: Next) => {
    try {
      const result = await fn(c)
      if (result instanceof Response) return result
      return c.json(result)
    } catch (err) {
      if (err instanceof ValidationError) {
        return c.json({ error: err.message, code: 'validation' }, 422)
      }
      if (err instanceof HttpError) {
        return c.json({ error: err.message, code: err.code }, err.statusCode as Parameters<typeof c.json>[1])
      }
      // Unexpected — log and 500.
      console.error('[server] unhandled error:', err)
      const message = err instanceof Error ? err.message : 'internal error'
      return c.json({ error: message, code: 'internal' }, 500)
    }
  }
}
