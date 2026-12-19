import type { Context } from 'hono'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/**
 * 429 rate_limited once `key` is past `limiter`'s limit, logged with
 * `what` was over it. Without the binding nothing is limited.
 */
export async function refuseOverChatLimit(
  c: Context<{ Bindings: Bindings }>,
  limiter: RateLimit | undefined,
  key: string,
  what: string
): Promise<void> {
  if (!limiter || (await limiter.limit({ key })).success) return
  console.warn(`[chat] ${what} over its limit: refused (429)`)
  c.header('Retry-After', '60')
  throw new SyncError(429, 'rate_limited', 'Too many requests')
}
