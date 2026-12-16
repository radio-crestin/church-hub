import type { Context } from 'hono'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/** 429 rate_limited once `key` is past `limiter`'s limit. Without the binding nothing is limited. */
export async function refuseOverChatLimit(
  c: Context<{ Bindings: Bindings }>,
  limiter: RateLimit | undefined,
  key: string
): Promise<void> {
  if (!limiter || (await limiter.limit({ key })).success) return
  c.header('Retry-After', '60')
  throw new SyncError(429, 'rate_limited', 'Too many requests')
}
