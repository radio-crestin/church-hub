import type { Context } from 'hono'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/**
 * 429 rate_limited once `key` (a device, or an address for streams) is past
 * LIVE_RATE_LIMITER's limit. Without the binding nothing is limited.
 */
export async function refuseOverLiveLimit(
  c: Context<{ Bindings: Bindings }>,
  key: string
): Promise<void> {
  const limiter = c.env.LIVE_RATE_LIMITER
  if (!limiter || (await limiter.limit({ key })).success) return
  c.header('Retry-After', '60')
  throw new SyncError(429, 'rate_limited', 'Too many requests')
}
