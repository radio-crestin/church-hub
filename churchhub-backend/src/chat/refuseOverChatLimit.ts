import type { Context } from 'hono'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'

/** 429 rate_limited once the device is past CHAT_RATE_LIMITER's limit. Without the binding nothing is limited. */
export async function refuseOverChatLimit(
  c: Context<{ Bindings: Bindings }>,
  deviceId: string
): Promise<void> {
  const limiter = c.env.CHAT_RATE_LIMITER
  if (!limiter || (await limiter.limit({ key: `chat:${deviceId}` })).success) return
  c.header('Retry-After', '60')
  throw new SyncError(429, 'rate_limited', 'Too many requests')
}
